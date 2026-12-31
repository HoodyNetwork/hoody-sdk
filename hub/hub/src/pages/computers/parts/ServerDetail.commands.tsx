// The server's control commands, inside the server detail: one Section, "Server control", with one row per
// command the API offers this person on this server, its Run inline and its result directly under it. Words come from the
// command's identity (its slug), never from its risk word: the two reboots are said plainly (a graceful one, "Reboot…", and
// a forced one, "Force reboot…"), and anything else keeps its API name and description. A reading runs through
// execute-command; each reboot through its own operation; the three share one lock per server, so one runs at a time.
// A run is sent once: a lost answer is "may have run", held under its row with Check again (re-reads the usage,
// frees nothing, never resends) and a warned Dismiss, the one way out: nothing the page can read proves what became of a
// lost answer. Only the change that sent a hold offers those two; a hold another page sent is named, with no button.
// Anything that is not a plain reading is confirmed first, naming the server and what happens to the computers on it.
// The section is drawn only while there is something to show: the API's commands for this person, or a hold or an outcome.
import { AnatomySection, Band, Button, Checkbox, CodeBlock, ConfirmDialog, ItemList, Notice, OutcomeBanner, Select, Stack, TextField, useStrings, type ActionSpec, type ItemProps } from '@kit';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import pageStrings from '../strings.en.json';
import { countOnServer } from '../data';
import { asUnknown, useRunner } from './runner';
import { useRebootForced, useRebootGraceful, useRunServerCommand, useServerCommands } from './ServerDetail.data';
import { paramsOf, refusalOf, spanParts, waitParts, type CommandList, type Field, type RebootKind, type RefusalKind, type RunResult, type RunVars, type ServerCommand, type Values } from './ServerDetail.commands.logic';
import detailStrings from './ServerDetail.strings.en.json';
import parts from './parts.module.css';

// Held-band words come from the page's table (held.*), the panel's own from the detail table.
const strings = { ...pageStrings, ...detailStrings };

/** Confirmed before it is sent: anything that is not a plain reading, and a reboot whatever the API says of it (its risk
 *  and confirmation are stored settings that may differ from the defaults). */
const asksFirst = (c: ServerCommand): boolean => !c.readOnly || c.reboot !== null;

/** What the last press of this panel came to, under the row of its command (`id`). */
type Shown =
  | { kind: 'result'; id: string; name: string; result: RunResult }
  | { kind: 'started'; id: string; name: string; reboot: RebootKind }
  | { kind: 'refused'; id: string; name: string; why: RefusalKind; code: string; wait: number | null; reboot: RebootKind | null }
  | { kind: 'notSent' | 'stale' | 'inFlight'; id: string; name: string }
  | { kind: 'unproved'; id: ''; name: string };

/** The change each kind of command is sent as (data.ts keys): a hold is told by the one that sent it. */
const CHANGE = { read: 'runCommand', graceful: 'rebootGraceful', forced: 'rebootForced' } as const;

/** `computerCount`: how many of the person's computers are on the server; undefined: not known. `sure`: that count is from a list
 *  that fit one page. One read in several pages can lack a computer, so its count is only a least: a number too small reads as safe. */
export function ServerControl({ review, serverId, rentalId, serverName, computerCount, sure = false, fold }: {
  review?: string | undefined; serverId: string; rentalId: string; serverName: string; computerCount: number | undefined; sure?: boolean;
  /** Puts the block into a fold of the window; `loud`: something in it must be seen now. */
  fold?: ((block: ReactNode, loud: boolean) => ReactNode) | undefined;
}) {
  const t = useStrings(strings);
  // What the question says of them: the page's number, until a read at Yes found another.
  const [recount, setRecount] = useState<{ count: number | undefined; sure: boolean } | null>(null);
  const on = recount ?? { count: computerCount, sure };
  const onIt = on.count === undefined || (!on.sure && on.count === 0) ? t('sd.cmd.confirm.unknown') : t(on.sure ? 'sd.cmd.confirm.on' : 'sd.cmd.confirm.atLeast', { count: on.count });
  const list = useServerCommands(serverId, true);
  const pick = (i: Record<string, unknown>) => i.serverId === serverId;
  const vars = (i: Record<string, unknown>): RunVars => ({
    serverId: String(i.serverId ?? ''),
    rentalId: String(i.rentalId ?? ''),
    serverName: String(i.serverName ?? ''),
    commandId: '',
    commandName: String(i.commandName ?? ''),
    slug: String(i.slug ?? ''),
    readOnly: i.readOnly === true,
    params: {},
  });
  // Three changes, one lock: every runner sees every hold of the lock, and each knows only whether it sent it.
  const reading = useRunner(useRunServerCommand(), { lock: 'server.command', change: CHANGE.read, pick, vars });
  const graceful = useRunner(useRebootGraceful(), { lock: 'server.command', change: CHANGE.graceful, pick, vars });
  const forced = useRunner(useRebootForced(), { lock: 'server.command', change: CHANGE.forced, pick, vars });
  const runners = [reading, graceful, forced];
  const runnerOf = (c: ServerCommand) => (c.reboot === 'graceful' ? graceful : c.reboot === 'forced' ? forced : reading);
  // The hold's sender among the three; none: another page sent it, and only that page can check or dismiss it.
  const owner = runners.find((r) => r.held && !r.elsewhere);
  const shownHeld = runners.find((r) => r.held);
  const busy = runners.some((r) => r.busy);

  const [values, setValues] = useState<Readonly<Record<string, Values>>>({});
  const [confirm, setConfirm] = useState<{ cmd: ServerCommand; params: RunVars['params']; serverId: string } | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [asked, setAsked] = useState<{ go: () => unknown; command: string; server: string } | null>(null);
  // One send at a time from this panel, decided in the same tick as the press (React state would lag a double press).
  const sending = useRef(false);
  const [checking, setChecking] = useState(false);

  // A failed refresh leaves older commands in the query: they are not offered as if they were current. A server the
  // API says this person may not run commands on offers none.
  const cmds = list.isError ? null : (list.data ?? null);
  const offered = cmds && cmds.available !== false ? cmds.commands : [];
  const held = shownHeld?.held ?? null;
  const heldName = held ? String(held.commandName ?? '') : '';
  const notReady = cmds?.ready === false || cmds?.active === false;
  const blocked = !!held || busy || notReady;
  // A link can only show a question. Never dispatch a command or supply field values from an address.
  const reviewed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!review || reviewed.current === review || !cmds) return;
    reviewed.current = review;
    if (blocked || confirm || asked || cmds.available === false) return;
    const matches = cmds.commands.filter((item) => item.slug === review);
    const cmd = matches.length === 1 ? matches[0] : undefined;
    if (!cmd || !asksFirst(cmd) || cmd.fields.length) return;
    setRecount(null);
    setConfirm({ cmd, params: paramsOf(cmd.fields, {}).params, serverId });
  }, [review, cmds, blocked, confirm, asked, serverId]);

  // The confirm is bound to the server and the row that opened it: once either changes, or something now holds Run
  // (a hold, another send, the server no longer ready), it closes and confirms nothing.
  const stillOffered = (c: { cmd: ServerCommand; serverId: string }): boolean =>
    c.serverId === serverId && !blocked && offered.some((x) => x.id === c.cmd.id && x.slug === c.cmd.slug);
  const confirmGone = confirm !== null && !stillOffered(confirm);
  useEffect(() => {
    if (!confirm || !confirmGone) return;
    setConfirm(null);
    setShown({ kind: 'notSent', id: confirm.cmd.id, name: confirm.cmd.name });
  }, [confirm, confirmGone]);

  // The question open now, as an answer that comes later finds it: null once it closed or the panel was left.
  const [counting, setCounting] = useState(false);
  const openNow = useRef(confirm);
  openNow.current = confirm;
  useEffect(() => () => { openNow.current = null; }, []);

  /** Yes: everything on the server stops, so a question that names a number counts once more. More computers than it
   *  named, or a count that could not be read, keep it open with what is known now; the person presses again. */
  async function yes(c: NonNullable<typeof confirm>) {
    if (on.count !== undefined) {
      setCounting(true);
      const now = await countOnServer(serverId);
      setCounting(false);
      if (openNow.current !== c) return;
      if (!now || now.count > on.count) {
        setRecount(now ?? { count: undefined, sure: false });
        return;
      }
    }
    goNow.current(c);
  }
  function go(c: NonNullable<typeof confirm>) {
    setConfirm(null);
    // Refused when what opened it changed in the same tick (before the effect above closed it).
    if (!stillOffered(c)) setShown({ kind: 'notSent', id: c.cmd.id, name: c.cmd.name });
    else void send(c.cmd, c.params);
  }
  const goNow = useRef(go);
  goNow.current = go;

  async function send(cmd: ServerCommand, params: RunVars['params']) {
    // Nothing is sent while something holds Run (and it is said so, because it is true: no request was made).
    if (sending.current) return;
    if (blocked || !cmds) {
      setShown({ kind: 'notSent', id: cmd.id, name: cmd.name });
      return;
    }
    sending.current = true;
    setShown(null);
    try {
      await run(cmd, params);
    } finally {
      sending.current = false;
    }
  }

  async function run(cmd: ServerCommand, params: RunVars['params']) {
    const r = asUnknown(await runnerOf(cmd).run({ serverId, rentalId, serverName, commandId: cmd.id, commandName: cmd.name, slug: cmd.slug, readOnly: cmd.readOnly, params }));
    if (r.outcome === 'done') {
      if (!r.data) setShown({ kind: 'stale', id: cmd.id, name: cmd.name });
      else if (cmd.reboot) setShown({ kind: 'started', id: cmd.id, name: cmd.name, reboot: cmd.reboot });
      else setShown({ kind: 'result', id: cmd.id, name: cmd.name, result: r.data as RunResult });
    } else if (r.outcome === 'failed') {
      // Core hands a refused send's HTTP status and code (and the wait the API named): nothing was run, so it is shown as
      // such. A reboot's wait is only ever the API's (it follows the previous reboot's kind, not the pressed row).
      const x = r as { status?: number; retryAfter?: number };
      const why = refusalOf(r.code, x.status);
      const named = x.retryAfter ?? null;
      const wait = cmd.reboot ? (why === 'limit' || why === 'cooldown' ? named : null) : why === 'limit' ? named : why === 'cooldown' ? cmd.cooldownS : null;
      setShown({ kind: 'refused', id: cmd.id, name: cmd.name, why, code: r.code ?? '', wait, reboot: cmd.reboot });
    }
    // Core's BUSY (an earlier send of this change is still out), or a press refused because another of the three changes,
    // or another page, holds the lock (HELD_BY_OTHER, READ_BACK_FIRST: being sent, or held): nothing of this press was
    // sent, but an earlier send on this server may apply, so it is "still being sent", never "not sent".
    else if (r.code === 'BUSY' || r.code === 'HELD_BY_OTHER' || r.code === 'READ_BACK_FIRST') setShown({ kind: 'inFlight', id: cmd.id, name: cmd.name });
    else if (r.outcome === 'not_sent') setShown({ kind: 'notSent', id: cmd.id, name: cmd.name });
    else if (r.outcome === 'stale') setShown({ kind: 'stale', id: cmd.id, name: cmd.name });
    // 'pending': core holds this send and the band below says so.
  }

  function press(cmd: ServerCommand) {
    if (blocked) return;
    const { params, missing } = paramsOf(cmd.fields, values[cmd.id] ?? {});
    if (missing.length) return;
    if (asksFirst(cmd)) {
      setRecount(null);
      setConfirm({ cmd, params, serverId });
    } else void send(cmd, params);
  }

  // Check again only re-reads the usage shown above; it frees nothing and sends nothing. Only the warned
  // Dismiss of the hold's own sender ends a hold.
  const checkShown = owner?.check;
  async function check() {
    if (!checkShown) return;
    setChecking(true);
    await checkShown().catch(() => false);
    setChecking(false);
    setShown({ kind: 'unproved', id: '', name: heldName });
  }

  // The sender's Dismiss names its variables and the hold shown (runner.ts), never a no-argument settle.
  const dismissShown = owner?.dismiss;
  async function dismiss() {
    if (dismissShown && (await dismissShown())) setShown(null);
  }

  const heldServer = serverName;
  const elsewherePage = t(shownHeld?.elsewhere?.from?.page === 'computers' ? 'held.from.computers' : 'held.from.other');
  const heldBlock = held ? (
    owner ? (
      <>
        <Band
          tone="warn"
          size="table"
          actions={
            <>
              <Button size="sm" onPress={() => void check()} busy={checking}>
                {t('held.check')}
              </Button>
              <Button size="sm" variant="ghost" onPress={() => setAsked({ go: dismiss, command: heldName, server: heldServer })}>
                {t('sd.cmd.stop')}
              </Button>
            </>
          }
        >
          {t('sd.cmd.held', { command: heldName, server: heldServer })}
        </Band>
        {shown?.kind === 'unproved' && shown.name === heldName ? <Notice>{t('sd.cmd.stillUnknown', { command: shown.name })}</Notice> : null}
      </>
    ) : (
      <Band tone="warn" size="table" /* noDetails: an unknown outcome another page sent; only that page can check it */>
        {t('held.elsewhere', { page: elsewherePage })}
      </Band>
    )
  ) : null;
  const rows = readState(list.isPending, cmds);
  // A hold or outcome shows once in the section's notice area (never wedged between rows), so a run that may have
  // happened stays visible at the top of Server control even if the command list changes or cannot be read.
  const notices: ReactNode[] = [];
  if (rows.kind === 'ready' && notReady && offered.length)
    notices.push(
      <Band key="ready" tone="warn" size="table" /* noDetails: the server's own ready state from a good read, not a rejection */>
        {t('sd.cmd.notReady')}
      </Band>,
    );
  if (held) notices.push(<Fragment key="held">{heldBlock}</Fragment>);
  if (!held && shown && shown.kind !== 'unproved') notices.push(<Outcome key="shown" shown={shown} server={serverName} t={t} /* noDetails: outcome at the section head */ />);

  // Nothing to show: a good read that offers this person nothing on this server, with no hold and no outcome here.
  if (rows.kind === 'ready' && !offered.length && !held && !shown) return null;

  // Why a Run waits, in the order a person can act on: a run that may still be going, then the server, then the form.
  const why = (missing: boolean): string | undefined => (held ? t('sd.cmd.why.held') : notReady ? t('sd.cmd.notReady') : missing ? t('sd.cmd.why.fields') : undefined);
  const hasFields = offered.some((c) => c.fields.length > 0);
  const hasReboot = offered.some((c) => c.reboot !== null);

  function item(c: ServerCommand, missing: boolean): ItemProps {
    const kind = c.reboot;
    const rate = kind ? '' : rateWords(c, t);
    const describe = kind ? t(`sd.cmd.reboot.${kind}.meta`) : c.description;
    // A reboot says what it does in one line; the wait it puts on the next one is in its question, where it is decided.
    const meta = (kind ? [describe] : [describe, rate]).filter((x) => x !== '');
    const reason = why(missing);
    const action: ActionSpec = {
      id: `run-${c.id}`,
      label: kind ? t(`sd.cmd.reboot.${kind}.run`) : t('sd.cmd.run'),
      ...(kind ? {} : { name: t('sd.cmd.runNamed', { name: c.name }) }),
      onPress: () => press(c),
      ...(asksFirst(c) ? { opens: 'dialog' as const } : {}),
      ...(kind === 'forced' ? { tone: 'danger' as const } : {}),
      ...(reason !== undefined ? { disabledReason: reason } : busy ? { busy: true } : {}),
    };
    return {
      id: c.id,
      leading: kind === 'forced' ? 'warn' : kind ? 'reload' : c.slug.includes('uptime') ? 'clock' : 'terminal',
      title: c.name,
      ...(meta.length === 2 ? { meta: [meta[0] as string, meta[1] as string] as const } : meta.length === 1 ? { meta: [meta[0] as string] as const } : {}),
      // "Asks before running" is the row's status; its tip says what the confirm covers (for a forced reboot, the caution).
      ...(!asksFirst(c) ? {} : { status: { tone: 'neutral' as const, label: t('sd.cmd.asks'), tip: kind ? t(`sd.cmd.reboot.${kind}.tip`) : t('sd.cmd.asksTip', { server: serverName }) } }),
      actions: { inline: [action] },
    };
  }

  const confirmKind = confirm?.cmd.reboot ?? null;
  const nextWait = confirm && confirmKind ? rebootRateWords(confirm.cmd, t) : '';
  const block = (
      <AnatomySection
        id="server-control"
        title={t('sd.control')}
        {...(fold ? { headless: true } : { info: t('sd.cmd.help') })}
        {...(rows.kind === 'ready' && hasReboot ? { note: t('sd.cmd.reboot.after') } : {})}
        notices={notices.length ? <>{notices}</> : undefined}
        state={rows.kind === 'failed' ? { kind: 'failed', error: list.error, onRetry: () => void list.refetch(), busy: list.isFetching } : rows}
      >
        {hasFields ? (
          offered.map((c) => {
            const { missing } = paramsOf(c.fields, values[c.id] ?? {});
            return (
              <Stack key={c.id} gap={2}>
                <ItemList label={c.name} items={[item(c, missing.length > 0)]} />
                {c.fields.map((f) => (
                  <FieldInput key={f.name} f={f} value={values[c.id]?.[f.name]} onChange={(v) => setValues((all) => ({ ...all, [c.id]: { ...all[c.id], [f.name]: v } }))} />
                ))}
              </Stack>
            );
          })
        ) : (
          <ItemList
            label={t('sd.control')}
            items={offered.map((c) => item(c, paramsOf(c.fields, values[c.id] ?? {}).missing.length > 0))}
          />
        )}
      </AnatomySection>
  );
  return (
    <>
      {fold ? fold(<>{block}<p className={parts.help}>{t('sd.cmd.help')}</p></>, notices.length > 0) : block}

      <ConfirmDialog sign="server" overlayId="computers-server-command-confirm"
        isOpen={confirm !== null && !confirmGone}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirmKind ? t(`sd.cmd.reboot.${confirmKind}.confirm.title`, { server: serverName }) : t('sd.cmd.confirm.title', { command: confirm?.cmd.name ?? '', server: serverName })}
        body={confirmKind ? t(`sd.cmd.reboot.${confirmKind}.confirm.body`, { server: serverName }) : t('sd.cmd.confirm.body', { command: confirm?.cmd.name ?? '', server: serverName })}
        confirmIcon="reload"
        confirmLabel={confirmKind ? t(`sd.cmd.reboot.${confirmKind}.confirm.go`) : t('sd.cmd.confirm.go', { command: confirm?.cmd.name ?? '' })}
        tone="danger"
        // A reboot: how many computers, which of them come back, and the wait it puts on the next one, a line each.
        consequences={[onIt, ...(confirmKind ? [t('sd.cmd.reboot.after')] : []), ...(nextWait ? [nextWait] : [])]}
        consequenceIcons={['computer', ...(confirmKind ? (['reload'] as const) : []), ...(nextWait ? (['clock'] as const) : [])]}
        busy={counting}
        onConfirm={() => { if (confirm && !counting) void yes(confirm); }}
      />

      <ConfirmDialog sign="server" overlayId="computers-server-command-dismiss"
        isOpen={asked !== null}
        onOpenChange={(o) => !o && setAsked(null)}
        title={t('sd.cmd.dismiss.title', { command: asked?.command ?? '', server: asked?.server ?? '' })}
        body={t('sd.cmd.dismiss.body', { command: asked?.command ?? '', server: asked?.server ?? '' })}
        confirmIcon="x"
        confirmLabel={t('sd.cmd.stopGo')}
        onConfirm={() => {
          const go = asked;
          setAsked(null);
          if (go) void go.go();
        }}
      />
    </>
  );
}

/** The section's state from the read: loading, a list it cannot use (refused, unreadable, or a failed refresh), or ready. */
function readState(pending: boolean, cmds: CommandList | null): { kind: 'loading'; rows: number } | { kind: 'ready' } | { kind: 'failed' } {
  if (pending) return { kind: 'loading', rows: 2 };
  return cmds ? { kind: 'ready' } : { kind: 'failed' };
}
type T = ReturnType<typeof useStrings<typeof strings>>;

/** A span the API states exactly, in words ("1 minute 1 second"); '' when it states none. */
const spanWords = (seconds: number | null, t: T): string => (spanParts(seconds) ?? []).map((p) => t(`sd.cmd.wait.${p.unit}`, { count: p.count })).join(' ');

/** The rate words, exact, from the answer's own fields: the spacing between runs (unrounded) and the daily limit, each only when sent. */
function rateWords(c: ServerCommand, t: T): string {
  const out: string[] = [];
  const span = spanWords(c.cooldownS, t);
  if (span) out.push(t('sd.cmd.rate.cooldown', { wait: span }));
  if (c.perDay !== null) out.push(t('sd.cmd.rate.perDay', { count: c.perDay }));
  return out.join(' ');
}

/** A reboot's rate words, from its row: the wait it puts on the next reboot of either kind. The daily limit is not
 *  shown here; a refusal at the limit names the API's wait. */
function rebootRateWords(c: ServerCommand, t: T): string {
  const span = spanWords(c.cooldownS, t);
  return span ? t('sd.cmd.reboot.rate.next', { wait: span }) : '';
}

function FieldInput({ f, value, onChange }: { f: Field; value: string | boolean | undefined; onChange: (v: string | boolean) => void }) {
  if (f.kind === 'boolean') return <Checkbox label={f.name} isSelected={value === true} onChange={onChange} />;
  if (f.kind === 'choice') return <Select label={f.name} value={typeof value === 'string' && value ? value : undefined} onChange={onChange} options={f.choices.map((c) => ({ value: c, label: c }))} />;
  return <TextField label={f.name} {...(f.hint ? { description: f.hint } : {})} value={typeof value === 'string' ? value : ''} onChange={onChange} isRequired={f.required} />;
}

function Outcome({ shown, server, t }: { shown: Shown | null; server: string; t: T }) {
  if (!shown) return null;
  if (shown.kind === 'result') {
    const r = shown.result;
    if (r.accepted) return <OutcomeBanner kind="done" title={t('sd.cmd.accepted', { command: shown.name, server })} />;
    const ok = r.status === 'completed' && (r.exitCode === null || r.exitCode === 0);
    return (
      <Stack gap={2}>
        <OutcomeBanner kind={ok ? 'done' : 'failed'} title={t(ok ? 'sd.cmd.out.ok' : 'sd.cmd.out.bad', { command: shown.name })} />
        {r.output ? <CodeBlock code={r.output} label={t('sd.cmd.out.label', { command: shown.name })} wrap lang="ansi" /> : null}
      </Stack>
    );
  }
  if (shown.kind === 'started') return <OutcomeBanner kind="done" title={t(`sd.cmd.reboot.${shown.reboot}.started`, { server })} />;
  if (shown.kind === 'refused') {
    const w = shown.why === 'limit' || shown.why === 'cooldown' ? waitParts(shown.wait) : null;
    const wait = w ? t(`sd.cmd.wait.${w.unit}`, { count: w.count }) : '';
    // A reboot's own refusals name the server: a wait (the previous reboot's, or the daily limit's), a reboot it did not start.
    if (shown.reboot) {
      if (shown.why === 'notStarted') return <OutcomeBanner kind="failed" title={t('sd.cmd.reboot.notStarted', { server })} /* noDetails: the API's own refusal, said in full */ />;
      if (shown.why === 'cooldown' || (shown.why === 'limit' && shown.code === 'SERVER_COMMAND_RATE_LIMITED')) {
        // One neutral text for both waits: the API counts runs still in flight too, so it never claims a reboot happened.
        return <OutcomeBanner kind="failed" title={t(w ? 'sd.cmd.reboot.refused.notYetIn' : 'sd.cmd.reboot.refused.notYet', { server, wait })} /* noDetails: the API's own refusal, said in full */ />;
      }
    }
    const why = shown.why === 'notStarted' ? 'generic' : shown.why;
    const key = w ? `sd.cmd.refused.${why}In` : `sd.cmd.refused.${why}`;
    return <OutcomeBanner kind="failed" title={t(key as `sd.cmd.refused.${Exclude<RefusalKind, 'notStarted'>}`, { command: shown.name, wait })} />;
  }
  if (shown.kind === 'inFlight') return <OutcomeBanner kind="pending" title={t('sd.cmd.inFlight', { command: shown.name, server })} />;
  if (shown.kind === 'notSent') return <OutcomeBanner kind="not_sent" title={t('sd.cmd.notSent', { command: shown.name })} />;
  if (shown.kind === 'stale') return <OutcomeBanner kind="stale" title={t('sd.cmd.stale', { command: shown.name })} />;
  return null;
}
