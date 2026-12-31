// Changing loops (change outcomes). In a loop's detail header (useLoopActions): Pause / Resume / Start
// again (a stopped loop: with the limits it has, counted from zero) as the primary, Run now beside it, and Change end time,
// Change timing or prompt (delete, then a new one in its chat) and Delete under ⋯, each as offered for the loop's state
// (edit.ts actionsFor). The New loop form, which the list's head and its empty state open: what to repeat, in which chat, how
// often and how many times; what it may spend stands in sight, an end time and a running-time limit are folded.
//   - A confirm (and the Replace drawer) is bound to the loop it was opened on (confirm.ts): its open reads the chat's
//     loops, the send reads them again and sends nothing if the loop is gone or no longer offers it, and a selection
//     or state change discards it in an effect, so it never comes back.
//   - One change at a time per loop; a change whose answer was lost is "This may have gone through": Check again reads the
//     chat's loops (never sends it again) and settles a pause, resume, start again or delete only when the loop reads in
//     that state (told as what the list shows); a lost run now or end time is never settled, Check again shows the loop
//     as it is now. Stop tracking lets it go.
//   - A lost new loop is never started again or claimed: Check again lists the chat's loops with the same prompt and timing
//     made since it was sent, and the person says which one is theirs, or dismisses.
//   - The stores of a change still out or unknown are kept by the context they were made in (account, realm generation,
//     computer ids) and the loop, so leaving and coming back shows the same outcome; every request carries that context.
//   - The lines stay short; each links to its answer in the tab's questions (faq.ts): the confirms through the kit Dialog
//     faq, the form through a Why, an outcome through a FaqLink beside it.
import { useActionLink } from '../actionLink';
import {
  chatListReads, chatListRealm, chatPlace, coreSource, defineRoute, hostEnv, markPinned, onPinned, pinnedRev, providers, useCurrentComputer, useRealms, versionRoute,
  type ChatListIn, type ChatSessionPage,
} from '@core';
import {
  ActionBar, Band, Button, Facts, Checkbox, ConfirmDialog, Drawer, FaqLink, ItemList, LinkButton, NumberTextField, Outcome, ReasonButton, Row, RowNote, Stack, StatusLine, TextButton, TextField, Why,
  byLocale, formatDateTime, useStrings, type ActionSpec, type Fact, type MenuList, type Translate,
} from '@kit';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Lead, SetRow, SetRows, Pair } from '../../../../kit/calm';
import calmStrings from '../../calm.strings.en.json';
import { Choose as Select } from '../../place/Choose';
import { OpenedBody as DetailBody, OpenedHead as DetailHeader, Part } from '../../place/Place';
import { pageFaq } from '../../faq';
import { links } from '../../links';
import aiStrings from '../../strings.en.json';
import { useBoundConfirm } from '../confirm';
import { useHeld, useKept, useView } from '../kept';
import { membershipOf } from '../../logic';
import { botsOwn, titleOf } from '../../parts/chats.logic';
import { useRealmName } from '../../parts/Pane.pure';
import {
  ENDS, EMPTY_DRAFT, LOOP_PRECOND_CAP, actionsFor, bodyOf, boundsOf, createChangeStore, draftOf, limitsOf, loopsApi, newLoopKey, startsLoop, type Action, type ChangeStore, type ChangeView, type Draft, type DraftProblem, type End, type Unit,
} from './edit';
import { everyOf, type LoopRow } from './logic';
import strings from './Edit.strings.en.json';
import listStrings from './List.strings.en.json';
import s from './Edit.module.css';

type T = Translate<typeof strings>;

/** The loops list read again (each change's done): the `all` listing and a realm-pinned agent's plain one (data.ts). */
function refreshLoops() {
  void listSource.invalidate(['auto.loops', 'auto.loopsHere']);
}

const listSource = coreSource('ai', {
  reads: {
    'chats.sessions': chatListReads['chats.sessions'],
    'chats.sessionsHere': chatListReads['chats.sessionsHere'],
    // The agent's capabilities: with LOOP_PRECOND_CAP each change names the loop as read (edit.ts guardOf).
    'auto.agentVersion': { route: versionRoute },
    container: {
      route: defineRoute({ method: 'GET', path: '/computers/:cid', scope: 'base' }),
      input: (p: { cid: string }) => ({ params: { cid: p.cid } }),
      // As sent: membershipOf judges them.
      select: (raw: unknown) => { const r = raw as { data?: unknown } | null, d = (r?.data ?? r ?? {}) as Record<string, unknown>; return { id: d.id, realm_ids: d.realm_ids }; },
    },
  },
});

const NOWHERE = { project: { id: '' }, container: { id: '' } };

/** The chats a loop can be added to, by core's own rule for the chat lists: the realm shown, every realm under All realms, and the plain
 *  listing where the agent is pinned to one realm. */
function useChatsToLoop() {
  const target = useCurrentComputer();
  const shown = useRealms().selected;
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const place = target ? chatPlace(target, shown) : '';
  const { realm, here } = chatListRealm(place, shown);
  const read = listSource.useQuery<ChatSessionPage, ChatListIn>(here ? 'chats.sessionsHere' : 'chats.sessions', { target: target ?? NOWHERE, realm, page: 1 }, { enabled: target !== null });
  const refused = !here && shown === 'all' && read.error?.code === 'realm_scope_unsupported';
  useEffect(() => { if (refused && place) markPinned(place); }, [refused, place]);
  // One realm the agent can't read refuses the whole list of all realms. Then each of the computer's realms is read by itself, so the
  // others' chats can still be picked. A 403 is a realm this agent's login doesn't serve: the list of all realms leaves it out too.
  // The refusal stands while the whole list is asked again, by this form or another reader: what is being filled in stays.
  const last = useRef<{ place: string; error: typeof read.error } | null>(null);
  useEffect(() => {
    if (read.error) last.current = { place, error: read.error };
    else if (read.isSuccess) last.current = null;
  }, [place, read.error, read.isSuccess]);
  const refusal = read.error ?? (read.isPending && last.current?.place === place ? last.current.error : null);
  const apart = !here && shown === 'all' && !refused && !!refusal?.status;
  const cid = target?.container.id ?? '';
  const record = listSource.useQuery<{ id: unknown; realm_ids: unknown }, { cid: string }>('container', { cid }, { enabled: apart && target !== null });
  const ids = apart && record.data ? membershipOf(record.data, cid) : null;
  const realms = ids ? [...ids, 'global'] : [];
  const parts = listSource.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', realms.map((r) => ({ target: target ?? NOWHERE, realm: r, page: 1 })), { enabled: apart });
  const retry = () => { void read.refetch(); if (apart) { void record.refetch(); for (const p of parts) if (p.isError) void p.refetch(); } };
  if (!apart) return { sessions: read.data?.sessions ?? [], isPending: read.isPending, error: read.error, cause: null, missing: [] as string[], retry };
  const some = parts.some((p) => p.isSuccess);
  const waits = record.isPending || parts.some((p) => p.isPending);
  const missing = realms.filter((_, i) => parts[i]?.isError && parts[i]?.error?.status !== 403);
  return {
    sessions: parts.flatMap((p) => p.data?.sessions ?? []), isPending: waits, error: some || waits ? null : refusal,
    // Why chats are missing, and the realms that said so themselves. None once every realm answered.
    cause: missing.length > 0 ? refusal : null, missing, retry,
  };
}

/** The agent reports LOOP_PRECOND_CAP (false while its version read is loading or failed: then nothing extra is sent). */
function useLoopPrecond(): boolean {
  const q = listSource.useQuery<unknown>('auto.agentVersion');
  // Only a read that succeeded: a failed refetch keeps its old data, and a capability not read now sends unguarded.
  return q.status === 'success' && providers.cap(providers.parseVersion(q.data), LOOP_PRECOND_CAP);
}

// ---- outcome words ----

function outcomeOf(t: T, v: ChangeView, computer: string): { kind: 'done' | 'pending' | 'failed'; title: string; detail?: string } | null {
  const a = v.action;
  if (v.phase === 'done') {
    if (a === 'replace') return { kind: 'done', title: t(v.hadOld ? 'o.done.replace' : 'o.done.create') };
    return a ? { kind: 'done', title: t(`${v.fromRead ? 'o.seen' : 'o.done'}.${a}` as 'o.done.pause') } : null;
  }
  if (v.phase === 'refused') {
    if (v.notSent) return { kind: 'failed', title: t(v.notSent === 'changed' ? 'o.notSent.changed' : 'o.notSent.read') };
    // A 404 never says the loop or chat is gone: the agent answers it for another owner's or realm's too. Only a
    // complete listing can show that.
    const notFound = v.refusal?.status === 404;
    if (v.refusal?.code === 'loop_changed') return { kind: 'failed', title: t('o.refused.changed') };
    if (v.step === 'create') return { kind: 'failed', title: notFound ? t('o.refused.chatNotFound', { computer }) : t(v.hadOld ? 'o.refused.replaceCreate' : 'o.refused.create', { computer }) };
    return { kind: 'failed', title: notFound ? t('o.refused.notFound') : t('o.refused') };
  }
  if (v.phase === 'unsure') {
    const detail = v.observed === 'failed' ? t('o.readFailed') : v.observed === 'same' && v.step !== 'create' ? t('o.same') : undefined;
    if (v.step === 'create') return { kind: 'pending', title: t('o.unsure'), detail: detail ?? t('o.unsure.create') };
    if (a === 'replace') return { kind: 'pending', title: t('o.unsure'), detail: detail ?? t('o.unsure.replaceDelete') };
    const never = a === 'runNow' || a === 'extend';
    const now = never && v.now ? t('o.now', { runs: v.now.runCount, ends: v.now.expiresAt ? t('o.now.ends', { when: formatDateTime(Date.parse(v.now.expiresAt)) }) : t('o.now.noEnd') }) : null;
    const said = detail ?? t(never ? 'o.unsure.noProof' : 'o.unsure.detail');
    return { kind: 'pending', title: t('o.unsure'), detail: now ? `${said} ${now}` : said };
  }
  return null;
}

function runningText(t: T, v: ChangeView): string | null {
  if (v.phase !== 'running') return null;
  if (v.step === 'create') return t(v.hadOld ? 'o.running.replace.create' : 'o.running.create');
  if (v.action === 'replace') return t('o.running.replace.delete');
  return v.action ? t(`o.running.${v.action}` as 'o.running.pause') : null;
}

/** The outcome of a change, with Check again, the look-alikes of a lost new loop, and Dismiss. */
function ChangeOutcome({ store, computer, intervalText }: { store: ChangeStore; computer: string; intervalText: (ms: number) => string }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(useStrings(aiStrings));
  const v = useView(store);
  const running = runningText(t, v);
  const o = outcomeOf(t, v, computer);
  return (
    // No live region of its own: the change in flight is one kit StatusLine
    // that stays mounted and changes only its words; Outcome and Bands beside it carry their own role.
    <div className={s.outcome} data-outcome-place="">
      <StatusLine>{running}</StatusLine>
      {o && (
        <Outcome
          variant="block"
          outcome={o.kind}
          title={o.title}
          detail={o.detail}
          error={v.refusal?.error}
          onCheck={v.phase === 'unsure' ? () => store.check() : undefined}
          checking={v.reading}
          onDismiss={v.phase === 'done' || v.phase === 'refused' ? () => store.clear() : undefined}
        />
      )}
      {/* The kit shows no Dismiss on an unknown outcome: stopping to watch one is its own, worded press. */}
      {v.phase === 'unsure' && (
        <Row gap={2}>
          <TextButton isDisabled={v.reading} onPress={() => store.forget()}>
            {t('o.forget')}
          </TextButton>
          <FaqLink item={byId.autoUnsure}>{t('more.unsure')}</FaqLink>
        </Row>
      )}
      {o && v.phase !== 'unsure' && (
        <Row gap={2}>
          {v.notSent ? (
            <FaqLink item={byId.autoNotSent}>{t('more.notSent')}</FaqLink>
          ) : (
            <FaqLink item={byId.loopChange}>{t('more.change')}</FaqLink>
          )}
        </Row>
      )}
      {v.phase === 'unsure' && v.step === 'create' && v.observed === 'same' && (
        v.candidates.length === 0 ? (
          <Band tone="neutral" size="table" /* noDetails: what the loop list reads; nothing was refused */>{t('cand.none')}</Band>
        ) : (
          <Stack gap={2}>
            <Band tone="neutral" size="table" /* noDetails: what the loop list reads; nothing was refused */>{t('cand.title')}</Band>
            <ItemList
              label={t('cand.title')}
              items={v.candidates.map((c) => {
                const id = String(c.id);
                const at = Date.parse(String(c.created_at ?? ''));
                return {
                  id,
                  title: t('cand.line', { when: Number.isFinite(at) ? formatDateTime(at) : '—', every: intervalText(Number(c.interval_ms) || 0) }),
                  actions: { inline: [{ id: `cand-${id}`, label: t('cand.mine'), onPress: () => store.pick(id) }] as const },
                };
              })}
            />
          </Stack>
        )
      )}
      {v.awaitingCreate && (
        <Band
          tone="warn"
          size="table" /* noDetails: the old loop read gone; nothing was refused */
          actions={
            <>
              <Button size="sm" variant="primary" onPress={() => void store.startNew()}>
                {t('o.startNew')}
              </Button>
              <TextButton onPress={() => store.forget()}>{t('o.noNew')}</TextButton>
            </>
          }
        >
          {t('o.awaiting')} <FaqLink item={byId.loopChange}>{t('more.change')}</FaqLink>
        </Band>
      )}
    </div>
  );
}

// A limit is shown as it is kept, to 6 decimals of a dollar (cents at least: $0.004 stays $0.004) and to the millisecond (90 s stays 90 seconds).
const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6 });
const secs = byLocale((l) => new Intl.NumberFormat(l, { maximumFractionDigits: 3 }));

/** A running-time limit in words: whole hours or minutes when it is one, else seconds (to the millisecond). Every count
 *  is a number in the Hub's language. */
export function wallText(t: T, ms: number): string {
  const e = everyOf(ms);
  return e.unit === 's' ? `${secs().format(ms / 1000)} ${t('u.s')}` : `${secs().format(e.n)} ${t(`u.${e.unit}` as 'u.min')}`;
}

/** The limits a start again keeps, in words. */
function limitsText(t: T, row: LoopRow): string {
  const parts = [
    row.maxCostUsd > 0 ? t('restart.cost', { usd: usd.format(row.maxCostUsd) }) : '',
    row.maxWallMs > 0 ? t('restart.wall', { time: wallText(t, row.maxWallMs) }) : '',
  ].filter(Boolean);
  return parts.length > 0 ? t('restart.limits', { limits: parts.join(t('restart.and')) }) : t('restart.noLimits');
}

/** An interval in words, in its largest whole unit (seconds said as seconds), its count in the Hub's language. */
export function everyText(t: T, ms: number): string {
  const e = everyOf(ms);
  return `${secs().format(e.n)} ${t(`u.${e.unit}` as 'u.min')}`;
}

const useEvery = () => {
  const t = useStrings(strings);
  return (ms: number) => everyText(t, ms);
};

// ---- the form ----

/** `prefilled`: the draft came from a loop (Replace), so what is wrong with it shows at once: the confirm is disabled for it
 *  and nothing else would say why (an old loop's limit too large to write again). `chat`: a new loop's choice of its chat,
 *  right under what it repeats.
 *  How often and when it stops are rows that say their answer, the spending limit in words too ("no spending limit"): nobody
 *  starts one without having seen it. A row with a mistake in it opens by itself. */
function LoopForm({ draft, onChange, computer, chat, prefilled = false, promptRequired = false }: { draft: Draft; onChange: (d: Draft) => void; computer: string; chat?: ReactNode; prefilled?: boolean; promptRequired?: boolean }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(useStrings(aiStrings));
  const b = bodyOf(draft);
  const problem = 'problem' in b ? b.problem : null;
  const [touched, setTouched] = useState(prefilled);
  const shown = touched ? problem : null;
  const set = (p: Partial<Draft>) => {
    setTouched(true);
    onChange({ ...draft, ...p });
  };
  const tc = useStrings(calmStrings);
  const every = `${draft.every.trim() || '?'} ${t(`u.${draft.unit}`)}`;
  // What it may spend stays in sight in the row's own words: nobody starts a loop without having seen it.
  const stops = [
    /^\d+$/.test(draft.maxRuns.trim()) ? tc('loop.runs', { count: Number(draft.maxRuns) }) : '',
    draft.maxCost.trim() === '' ? tc('loop.noLimit') : tc('loop.limit', { usd: `$${draft.maxCost.trim()}` }),
    draft.ends && draft.ends !== 'never' ? tc('loop.end', { end: t(`end.${draft.ends}`).toLowerCase() }) : '',
  ].filter(Boolean).join(', ');
  const wrong = (...of: DraftProblem[]) => shown !== null && of.includes(shown);
  const units = (['min', 'h', 'd'] as const).map((u) => ({ value: u, label: t(`u.${u}`) }));
  return (
    <Stack gap={0}>
      <Lead>
        <TextField label={tc('loop.what')} placeholder={t('f.promptEx')} multiline rows={3} value={draft.prompt} onChange={(v) => set({ prompt: v })} errorMessage={shown === 'prompt' ? t('p.prompt') : undefined}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- a new loop asks one thing first
          autoFocus={promptRequired} />
        {chat}
      </Lead>
      <SetRows label={t('f.schedule')}>
        <SetRow id="every" label={t('f.schedule')} value={tc(draft.fireNow ? 'loop.everyNow' : 'loop.every', { time: every })} problem={wrong('every')}>
          <Pair>
            <NumberTextField label={t('f.every')} minValue={1} value={draft.every} onChange={(v) => set({ every: v })} errorMessage={shown === 'every' ? t('p.every') : undefined} />
            <Select<Unit> label={t('f.unit')} value={draft.unit} onChange={(u) => set({ unit: u })} options={units} />
          </Pair>
          <Checkbox label={t('f.fireNow')} isSelected={draft.fireNow} onChange={(v) => set({ fireNow: v })} />
        </SetRow>
        <SetRow id="stops" label={tc('loop.stops')} value={stops} problem={wrong('maxRuns', 'maxCost', 'maxCostBig', 'endsShort', 'endsPick', 'maxWall', 'maxWallBig')}>
          <Pair>
            <NumberTextField label={t('f.maxRuns')} minValue={1} value={draft.maxRuns} onChange={(v) => set({ maxRuns: v })} errorMessage={shown === 'maxRuns' ? t('p.maxRuns') : undefined} />
            <NumberTextField
              label={t('f.maxCost')}
              placeholder={t('f.noLimit')}
              decimals={2}
              minValue={0.01}
              value={draft.maxCost}
              onChange={(v) => set({ maxCost: v })}
              errorMessage={shown === 'maxCost' ? t('p.maxCost') : shown === 'maxCostBig' ? t('p.tooBig') : undefined}
            />
          </Pair>
          <Select<End>
            label={t('f.ends')}
            value={draft.ends ?? undefined}
            onChange={(e) => set({ ends: e })}
            options={(Object.keys(ENDS) as End[]).map((e) => ({ value: e, label: t(`end.${e}`) }))}
            errorMessage={shown === 'endsShort' ? t('p.endsShort') : shown === 'endsPick' ? t('p.endsPick') : undefined}
          />
          <Pair>
            <NumberTextField
              label={t('f.maxWall')}
              description={t('f.maxWallHelp')}
              placeholder={t('f.noLimit')}
              minValue={1}
              value={draft.maxWall}
              onChange={(v) => set({ maxWall: v })}
              errorMessage={shown === 'maxWall' ? t('p.maxWall') : shown === 'maxWallBig' ? t('p.tooBig') : undefined}
            />
            <Select<Unit> label={t('f.maxWallUnit')} value={draft.wallUnit} onChange={(u) => set({ wallUnit: u })} options={units} />
          </Pair>
          {/* A Replace links the loop-change answer; a new loop the loop basics. */}
          <Why question={t('f.memoryQ')} faq={prefilled ? { item: byId.loopChange, label: t('more.change') } : { item: byId.autoKinds, label: t('more.kinds') }}>{t('f.memory', { computer })}</Why>
        </SetRow>
      </SetRows>
    </Stack>
  );
}

// ---- a loop's actions ----

export interface LoopActionsProps {
  row: LoopRow;
  computer: string;
}

/** What the person typed (`draft`, over the row's `from`) for a loop that reads as `now`. A limit the loop itself was given
 *  meanwhile stands unless the person's own is lower; an end it was given is asked for. One that only went away there never takes the
 *  person's own with it. So no limit is lost or raised unseen. */
function keptDraft(draft: Draft, from: Draft, now: Draft): Draft {
  const wall = (d: Draft) => (d.maxWall === '' ? '' : `${d.maxWall} ${d.wallUnit}`);
  const minutes = (d: Draft) => Number(d.maxWall) * { min: 1, h: 60, d: 1440 }[d.wallUnit];
  const mine = (typed: string, was: string, is: string, lower = false) => is === was || (typed !== was && (is === '' || (typed !== '' && lower)));
  const end = (d: Draft) => (d.ends === 'never' ? '' : d.ends ?? 'ask');
  return {
    ...draft,
    ...(mine(draft.maxCost, from.maxCost, now.maxCost, Number(draft.maxCost) < Number(now.maxCost)) ? {} : { maxCost: now.maxCost }),
    ...(mine(wall(draft), wall(from), wall(now), minutes(draft) < minutes(now)) ? {} : { maxWall: now.maxWall, wallUnit: now.wallUnit }),
    ...(mine(end(draft), end(from), end(now)) ? {} : { ends: now.ends }),
  };
}

/** A loop's detail with its changes: the header (state pill, and the ActionBar of what the loop offers), then in the body a
 *  paused loop's one-line Verdict, the change's outcome, the confirms and the Replace drawer, then the loop's facts. */
export function LoopDetailFrame({ row, computer, status, facts }: LoopActionsProps & { status: ReactNode; facts: readonly Fact[] }) {
  const t = useStrings(strings);
  const tl = useStrings(listStrings);
  const { byId } = pageFaq(useStrings(aiStrings));
  const every = useEvery();
  const store = useKept(`loop\n${row.key}`, (ctx) => createChangeStore({ api: loopsApi(row.sid, row.realm, ctx), loopId: row.id, key: row.key, newKey: newLoopKey(row.realm, row.sid), ctx }));
  const v = useView(store);
  const [end, setEnd] = useState<End>('1d');
  const [draft, setDraft] = useState<Draft>(() => draftOf(row));
  /** The loop (its row key) the draft was last opened for, and the draft as its row gave it then; null once the person closed the
   *  form: what they typed is let go then. */
  const replacing = useRef<{ key: string; from: Draft } | null>(null);
  const busy = v.phase === 'running' || v.phase === 'unsure' || v.awaitingCreate;
  const gone = v.phase === 'done' && (v.action === 'delete' || v.action === 'replace');
  // Also when the read before a send showed another loop than this row: until the row is read again, no form for it can be sent.
  useEffect(() => {
    if (v.phase === 'done' || v.notSent === 'changed') refreshLoops();
  }, [v.phase, v.notSent]);

  const acts = gone ? [] : actionsFor(row.state);
  // What this loop offers now: a confirm whose loop or action it no longer is is discarded, and sends nothing.
  // An expired loop's new end time starts it again: an end-time confirm carries that meaning (its pid), and a change of
  // it is a change of what is offered, so the confirm is discarded and says so.
  // The same for a run now on a loop paused after errors: it turns the loop back on, so it asks first.
  const starts = (a: Action) => (startsLoop(a, row.state) ? 'starts' : '');
  // A start again keeps the limits shown in its confirm: a change of them is a change of what is offered.
  // A Replace also stands for whether the loop has an end time: its form asks for one, or starts at "never".
  const asListed = { max_cost_usd: row.maxCostUsd, max_wall_ms: row.maxWallMs, expires_at: row.expiresAt };
  const pidOf = (a: Action) => (a === 'restart' ? limitsOf(asListed) : a === 'replace' ? boundsOf(asListed) : starts(a));
  const c = useBoundConfirm<Action>({ target: row.key, offered: (a, pid) => acts.includes(a) && pid === pidOf(a), identify: (a, pid) => store.identify(a, pid) });
  // An end the dialog no longer offers (Never, once the loop expired) is reset, never sent.
  useEffect(() => {
    if (row.state === 'expired' && end === 'never') setEnd('1d');
  }, [row.state, end]);
  const ask = c.ask?.action ?? null;
  const guarded = useLoopPrecond();
  const send = (a: Exclude<Action, 'replace'>, i?: Parameters<ChangeStore['run']>[1]) => {
    const b = c.take();
    if (b && b.action === a) void store.run(a, i, b.ident, guarded);
  };
  const dialog = (a: Action) => ({
    isOpen: ask === a,
    onOpenChange: (o: boolean) => void (!o && c.close()),
    confirmDisabled: c.reading || c.unreadable || !c.ask?.ident,
  });
  const readNote = c.unreadable ? t('confirm.unreadable') : c.reading ? t('confirm.reading') : '';
  /** Whether a press sends at once: a resume, and a run now that only runs (not one that turns the loop back on). */
  const atOnce = (a: Action) => a === 'resume' || (a === 'runNow' && starts(a) === '');
  const press = (a: Action) => {
    if (a !== 'replace' && atOnce(a)) return void store.run(a, undefined, null, guarded);
    if (a === 'replace') {
      // The form went without the person closing it (the loop changed under it, or the Replace was not taken): what they typed
      // stands in the next one.
      const now = draftOf(row);
      setDraft(replacing.current?.key === row.key ? keptDraft(draft, replacing.current.from, now) : now);
      replacing.current = { key: row.key, from: now };
    }
    c.open(a, pidOf(a));
  };
  useActionLink('loop-', true, (value) => {
    const action = acts.find((item) => item === value);
    // A link may only ask a question. In particular, Resume and some Run now presses send immediately.
    if (action && !busy && !ask && !atOnce(action)) press(action);
  });
  // Resume or Start again is the primary (an expired loop's is Change end time: it starts it again). Pause takes its place,
  // but plain: the accent never invites to stop what runs. Run now, which asks nothing, stands before it in both states, so a
  // second press in the place of Resume meets Pause, not Run now (at its very edge the words' widths decide). In a narrow
  // window Run now folds into ⋯ and the switch stays. The rest is under ⋯ with Delete last, apart. While a change is out or
  // unknown every action says why it waits.
  const head = acts.find((a) => a === 'pause' || a === 'resume' || a === 'restart') ?? (acts.includes('extend') ? 'extend' : undefined);
  // Pause and Resume are one switch (never offered together) with one id, so the focus goes from the pressed one to the other.
  const spec = (a: Action): ActionSpec => ({
    id: a === 'pause' || a === 'resume' ? 'loop-running' : `loop-${a}`, label: t(`a.${a}` as 'a.pause'), onPress: () => press(a),
    ...(atOnce(a) ? {} : { opens: 'dialog' as const }),
    ...(busy ? { disabledReason: t('a.busy') } : {}),
  });
  const rest = acts.filter((a) => a !== head && a !== 'runNow' && a !== 'delete');
  const item = (a: Action) => ({ id: `loop-${a}`, label: t(`a.${a}` as 'a.pause'), onAction: () => press(a), opens: a !== 'delete', ...(a === 'delete' ? { tone: 'danger' as const } : {}), ...(busy ? { isDisabled: true, disabledReason: t('a.busy') } : {}) });
  const menu: MenuList = [...rest.map(item), ...(acts.includes('delete') ? (rest.length > 0 ? ['-' as const, item('delete')] : [item('delete')]) : [])];
  const runNow = acts.includes('runNow') ? spec('runNow') : undefined;
  const pause: ActionSpec | undefined = head === 'pause' ? { ...spec('pause'), leads: true } : undefined;
  const plain = runNow && pause ? { secondary: [runNow, pause] as const } : runNow ? { secondary: [runNow] as const } : pause ? { secondary: [pause] as const } : {};
  const bar = acts.length === 0 ? null : (
    <ActionBar
      ofName
      label={t('a.label')}
      {...(head && !pause ? { primary: spec(head) } : {})}
      {...plain}
      {...(menu.length > 0 ? { menu } : {})}
    />
  );
  // No stack of its own: with nothing to say it would still take a gap above the facts.
  const body = (
    <>
      {c.changed && !c.ask && (
        <Band tone="warn" size="table" /* noDetails: the confirm closed because the loop moved; nothing was sent */>
          {t('changed')} <FaqLink item={byId.autoNotSent}>{t('more.notSent')}</FaqLink>
        </Band>
      )}
      <ChangeOutcome store={store} computer={computer} intervalText={every} />

      <ConfirmDialog sign="pulse"
        {...dialog('pause')}
        overlayId="ai-loops-pause"
        title={t('pause.title')}
        body={readNote ? `${t('pause.effect')} ${t('pause.note')} ${readNote}` : `${t('pause.effect')} ${t('pause.note')}`}
        confirmLabel={t('a.pause')}
        faq={{ item: byId.loopChange, label: t('more.change') }}
        onConfirm={() => send('pause')}
        // The pressed Pause is drawn anew while its change is out: the focus goes to the switch, which is Resume next.
        returnFocus={() => (hostEnv().browserPage === true ? document.querySelector<HTMLElement>('[data-action-id="loop-running"]') : null)}
      />
      <ConfirmDialog sign="pulse"
        {...dialog('runNow')}
        overlayId="ai-loops-run"
        title={t('run.title')}
        body={readNote ? `${t('run.effect')} ${readNote}` : t('run.effect')}
        confirmLabel={t('a.runNow')}
        faq={{ item: byId.loopChange, label: t('more.change') }}
        onConfirm={() => send('runNow')}
      />
      <ConfirmDialog sign="pulse"
        {...dialog('delete')}
        overlayId="ai-loops-delete"
        title={t('delete.title')}
        tone="danger"
        body={readNote ? `${t('delete.effect')} ${readNote}` : t('delete.effect')}
        confirmLabel={t('a.delete')}
        faq={{ item: byId.loopChange, label: t('more.change') }}
        onConfirm={() => send('delete')}
      />
      <ConfirmDialog sign="pulse"
        {...dialog('restart')}
        overlayId="ai-loops-restart"
        title={t('restart.title')}
        body={[row.stopReason ? t('restart.why', { why: tl(`stop.${row.stopReason}`) }) : '', t('restart.effect'), limitsText(t, row),
          row.stopReason === 'stop_when' ? t('restart.again') : '', t('restart.cap', { computer }), readNote].filter(Boolean).join(' ')}
        confirmLabel={t('restart.confirm')}
        faq={{ item: byId.loopChange, label: t('more.change') }}
        onConfirm={() => send('restart', { k: 'restart', maxCostUsd: row.maxCostUsd, maxWallMs: row.maxWallMs })}
      />
      <ConfirmDialog sign="pulse"
        {...dialog('extend')}
        overlayId="ai-loops-extend"
        title={t('extend.title')}
        body={[row.state === 'expired' ? t('extend.expired') : '', readNote].filter(Boolean).join(' ') || undefined}
        confirmLabel={t('extend.confirm')}
        faq={{ item: byId.loopChange, label: t('more.change') }}
        onConfirm={() => send('extend', { k: 'extend', expiresIn: end === 'never' ? '' : end, ms: ENDS[end] })}
      >
        <Select<End>
          label={t('extend.label')}
          value={end}
          onChange={setEnd}
          // An expired loop is offered only a real end time: it starts again with it.
          options={(Object.keys(ENDS) as End[]).filter((e) => row.state !== 'expired' || e !== 'never').map((e) => ({ value: e, label: t(`end.${e}`) }))}
        />
      </ConfirmDialog>
      <Drawer sign="pulse"
        isOpen={ask === 'replace'}
        onOpenChange={(o) => {
          if (o) return;
          replacing.current = null;
          c.close();
        }}
        title={t('replace.title')}
        why={t('replace.body')}
        size="md" height="fit"
        resizeKey="ai-loop-replace"
        overlayId="ai-loops-replace"
        primary={c.unreadable ? (
          <ReasonButton variant="primary" reason={t('confirm.unreadable')}>{t('replace.confirm')}</ReasonButton>
        ) : (
          <Button
            variant="primary"
            isDisabled={busy || 'problem' in bodyOf(draft) || c.reading || !c.ask?.ident}
            onPress={() => {
              const b = bodyOf(draft);
              if ('problem' in b) return;
              const k = c.take();
              if (k && k.action === 'replace') void store.replace(b.body, b.intervalMs, k.ident);
            }}
          >
            {t('replace.confirm')}
          </Button>
        )}
      >
        <LoopForm draft={draft} onChange={setDraft} computer={computer} prefilled />
      </Drawer>
    </>
  );
  return (
    <>
      <DetailHeader title={row.prompt} status={status} actions={bar} />
      <DetailBody>
        {row.group === 'paused' ? <RowNote>{tl('d.pausedNote')} {tl('d.pausedNext')}</RowNote> : null}
        {body}
        <Part title={tl('d.said')} sign="chat"><p className={s.said}><bdi>{row.promptFull}</bdi></p></Part>
        <Part title={tl('d.runs')} sign="clock"><Facts items={facts} layout="spec" columns={2} featured={0} /></Part>
      </DetailBody>
    </>
  );
}

/** Where a loop's row went away (deleted, or replaced with an answer lost): its change, while one is kept. Nothing when
 *  none is. */
export function HeldLoopChange({ loopKey, computer }: { loopKey: string; computer: string }) {
  const every = useEvery();
  const store = useHeld<ChangeStore>(`loop\n${loopKey}`);
  return store ? <ChangeOutcome store={store} computer={computer} intervalText={every} /> : null;
}

// ---- a new loop ----

/** The New loop form; the page's head and its empty list open it (List.tsx). */
export function NewLoopDrawer({ computer, onClose }: { computer: string; onClose: () => void }) {
  const t = useStrings(strings);
  const every = useEvery();
  const chats = useChatsToLoop();
  const realmName = useRealmName();
  const unclosed = chats.sessions.filter((c) => c.state !== 'closed');
  // A Bot's own chat is not offered: the agent refuses every tool of the Bot in a loop's turn, so the loop would do no work.
  const open = unclosed.filter((c) => !botsOwn(c));
  const askBot = open.length < unclosed.length;
  const [pick, setPick] = useState<string | undefined>(undefined);
  const chat = open.find((c) => `${c.realm}/${c.id}` === pick);
  // The chat a create was sent for: its store stays bound to it until another chat is picked, so a list refresh that no
  // longer shows that chat keeps the create's outcome and its Check again.
  const [sent, setSent] = useState<{ id: string; realm: string } | null>(null);
  const at = sent ?? (chat ? { id: chat.id, realm: chat.realm } : null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  /** The draft the last Start loop sent. */
  const sentDraft = useRef<Draft | null>(null);
  // Keyed by the chat as resolved, never the pick alone: a pick whose chat is not (yet) listed gets no store bound to an
  // empty session, so once the list shows it the store is made for its own id and realm.
  const newKey = at ? newLoopKey(at.realm, at.id) : undefined;
  const store = useKept(newKey ?? 'new\n', (ctx) => createChangeStore({ api: loopsApi(at?.id ?? '', at?.realm ?? '', ctx), loopId: null, ...(newKey === undefined ? {} : { newKey }), ctx }));
  const v = useView(store);
  const busy = v.phase === 'running' || v.phase === 'unsure';
  useEffect(() => {
    if (v.phase === 'done') refreshLoops();
  }, [v.phase]);
  const b = bodyOf(draft);
  // No open chat: nothing to add a loop to, so the drawer offers a new chat instead of the form.
  // With a realm not read, "no open chat" is not known: the chats could not be read.
  // While some realms are still read, the chats already here can be picked.
  const reading = chats.isPending && open.length === 0;
  const failed = chats.error ?? (open.length === 0 && !reading ? chats.cause : null);
  const none = !reading && !failed && open.length === 0;
  // Closing asks first while the form holds words that were not sent, also when the chat picked for them still waits for an earlier
  // start. The words of a loop that was made, or may have been, went with it; those of a refused start did not.
  const went = (v.phase === 'done' || v.phase === 'unsure') && draft === sentDraft.current;
  const unsaved = !went && (draft.prompt.trim() !== '' || (!busy && v.phase !== 'done' && pick !== undefined));
  // Why Start loop is off, said at the button, for the two blockers no field names by itself: no chat picked (a Select
  // has no error of its own here) and an empty prompt (the form marks a field only after one of its fields changed, and
  // picking a chat is not one). Any other problem is marked at its field, so the button stays plainly off for it.
  const why = busy ? null : !chat ? (reading || failed ? null : t('new.needChat')) : 'problem' in b && b.problem === 'prompt' ? t('p.prompt') : null;
  return (
    <Drawer sign="pulse"
      isOpen
      onOpenChange={(o) => !o && onClose()}
      title={t('new.title')}
      why={t('new.subtitle', { computer })}
      size="md" height="fit"
      resizeKey="ai-loop-new"
      overlayId="ai-loops-new"
      busy={v.phase === 'running'}
      {...(v.phase === 'running' ? {} : { guardParams: ['win'] })}
      dirty={v.phase !== 'running' && unsaved}
      // Before the first press the foot says what is missing.
      outcome={v.phase === 'idle' && why !== null ? undefined : <ChangeOutcome store={store} computer={computer} intervalText={every} />}
      reason={v.phase === 'done' || none ? undefined : why ?? undefined}
      primary={
        v.phase === 'done' || none ? undefined : why !== null ? (
          <ReasonButton variant="primary" reason={why}>{t('new.confirm')}</ReasonButton>
        ) : (
          <Button
            variant="primary"
            isDisabled={busy || !chat || 'problem' in b}
            onPress={() => {
              if (!chat || 'problem' in b) return;
              if (sent && (sent.id !== chat.id || sent.realm !== chat.realm)) return;
              setSent({ id: chat.id, realm: chat.realm });
              sentDraft.current = draft;
              void store.replace(b.body, b.intervalMs);
            }}
          >
            {t('new.confirm')}
          </Button>
        )
      }
    >
      {none ? (
        <Band tone="neutral" size="table" actions={<LinkButton size="sm" icon="plus" href={links.newChat} variant="primary">{t('new.newChat')}</LinkButton>} /* noDetails: the chat list reads none open; nothing was refused */>
          {[t('new.noChats'), askBot ? t('new.askBot') : ''].filter(Boolean).join(' ')}
        </Band>
      ) : (
        <LoopForm
          draft={draft}
          onChange={setDraft}
          computer={computer}
          promptRequired
          chat={reading ? (
            <Band tone="neutral" size="table" icon="hourglass" /* noDetails: the chats are being read */>{t('new.chatsLoading')}</Band>
          ) : failed ? (
            <Band tone="warn" size="table" error={failed} actions={<TextButton onPress={chats.retry}>{t('retry')}</TextButton>}>
              {t('new.chatsFailed')}
            </Band>
          ) : (<>
            <Select<string>
              label={t('new.chat')}
              {...(askBot ? { description: t('new.askBot') } : {})}
              placeholder={t('new.chatPick')}
              value={pick}
              isRequired
              isDisabled={busy || v.phase === 'done'}
              onChange={(p) => {
                // Another chat: the earlier create (settled, refused) lets go of its chat.
                setSent(null);
                setPick(p);
              }}
              options={open.map((c) => ({ value: `${c.realm}/${c.id}`, label: titleOf(c) || c.id.slice(0, 8) }))}
            />
            {chats.cause ? (
              <Band tone="warn" size="table" error={chats.cause} actions={<TextButton onPress={chats.retry}>{t('retry')}</TextButton>}>
                {[chats.missing.map(realmName).join(', '), t('new.chatsFailed')].filter(Boolean).join(': ')}
              </Band>
            ) : null}
          </>)}
        />
      )}
    </Drawer>
  );
}
