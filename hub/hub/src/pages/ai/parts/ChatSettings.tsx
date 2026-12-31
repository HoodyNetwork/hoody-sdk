// ChatSettings: Details → Session, the open chat's own automatic-review and parallel-helpers settings, under the kit's SessionTab.
// One read of the chat's state (agent.chatStateOf) shows both: what holds now, which layer decided it, and the chat's own layer.
// Each section has its own Save, which changes only the members the person changed and keeps everything else the chat set.
//   - Save reads the chat's state again first and sends nothing until that read is back and the press still holds (shown, same
//     chat, same requests, the change still allowed, nothing held). When the chat's own layer, or whether this computer allows
//     review, is not what the section showed, it sends nothing: it shows the fresh settings and says they changed elsewhere, so
//     the person checks them and saves again. The PUT takes no revision, so a change made between that read and the PUT can
//     still be replaced; this narrows the window, it does not close it.
//   - The change is filed in the tab-wide record of its kind (reviewAttempts.ts), the same record the menu's Automatic review
//     dialog files its switch in: either surface's change locks both until it settles, a lost answer is "may have gone through"
//     with Check again (a read that shows exactly the layer sent) and the warned Stop tracking, and nothing is ever resent.
//   - The cost and time caps are shown, never changed here; the reviewer and checker models are neither shown nor changed here (a
//     model is named only through the catalogue's display names, which this tab does not read). They come from the agent.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { agent, type Target } from '@core';
import { Band, Button, Facts, Outcome, Select, SubSection, Switch, TextButton, useStrings, type Capability, type ConversationSource, type Option } from '@kit';
import { liveTarget } from '../liveTarget';
import { attemptKey } from './closeAttempts';
import {
  autoReviewAttempts as reviewStore, checkAutoReview, checkHelpers, helpersAttempts as helpersStore, readTicket, reviewRefusalKey, sendAutoReview, sendHelpers,
  type AutoReviewAttempt, type AutoReviewAttempts, type HelpersAttempt, type HelpersAttempts,
} from './reviewAttempts';
import { useComputerName } from '../useComputerName';
import menuStrings from './ConvMenu.strings.en.json';
import strings from './ChatSettings.strings.en.json';

export interface ChatSettingsProps {
  target: Target;
  /** The chat's session id and realm (the wire value). */
  session: string;
  realm: string;
  /** The open chat's source: its capability table (setAutoReview, setHelpers) and its computer handle. */
  source: ConversationSource;
  /** Tests: the requests and the records (default: the tab-wide ones). */
  reviewApi?: agent.AutoReviewApi;
  helpersApi?: agent.ParallelHelpersApi;
  reviewAttempts?: AutoReviewAttempts;
  helpersAttempts?: HelpersAttempts;
}

type Read = { k: 'reading' } | { k: 'ok'; s: agent.ChatSettingsState & { live: true; helpers: agent.HelpersSettings; review: agent.AutoReviewSettings } } | { k: 'asleep' } | { k: 'failed' };
type Shown = agent.ChatSettingsState & { live: true; helpers: agent.HelpersSettings; review: agent.AutoReviewSettings };

/** The review members a person changes here ('' = not set for this chat). */
interface ReviewDraft { enabled?: boolean; rounds?: string; severity?: string; verify?: string }
interface HelpersDraft { mode?: string; max?: string }
interface ReviewBase { own: agent.AutoReviewLayer | null; allowed: boolean }
interface HelpersBase { own: agent.HelpersLayer | null }

/** What was changed here and not saved yet, by chat (attemptKey), with what it is compared with: the panel's other tabs and
 *  closing it take this section away, and coming back finds it. It lives as long as the record of the chats' changes. */
interface Drafts { rd: ReviewDraft; hd: HelpersDraft; rBase: ReviewBase | null; hBase: HelpersBase | null }
const draftsOf = new WeakMap<AutoReviewAttempts, Map<string, Drafts>>();
const draftsBeside = (record: AutoReviewAttempts): Map<string, Drafts> => {
  const all = draftsOf.get(record) ?? new Map<string, Drafts>();
  draftsOf.set(record, all);
  return all;
};

const ROUNDS = ['1', '2', '3', '4', '5'];
const COUNTS = Array.from({ length: agent.MAX_PARALLEL_HELPERS + 1 }, (_, i) => String(i));

/** One section state per chat: another chat (computer, realm or session) mounts a fresh one, so a draft, the base it was
 *  compared with and the last read never carry over to the next chat's Save. */
export function ChatSettings({ target, session, realm, source, reviewApi, helpersApi, reviewAttempts, helpersAttempts }: ChatSettingsProps) {
  return (
    <ChatSettingsOf
      key={[target.project.id, target.container.id, realm, session].join('\u0000')}
      target={target} session={session} realm={realm} source={source} reviewApi={reviewApi} helpersApi={helpersApi} reviewAttempts={reviewAttempts} helpersAttempts={helpersAttempts}
    />
  );
}

function ChatSettingsOf({ target, session, realm, source, reviewApi, helpersApi, reviewAttempts = reviewStore, helpersAttempts = helpersStore }: ChatSettingsProps) {
  const t = useStrings(strings);
  const tm = useStrings(menuStrings);
  const computerName = useComputerName(target.container.id);
  useSyncExternalStore(reviewAttempts.subscribe, reviewAttempts.version, reviewAttempts.version);
  useSyncExternalStore(helpersAttempts.subscribe, helpersAttempts.version, helpersAttempts.version);
  useSyncExternalStore(source.subscribe, source.snapshot, source.snapshot);
  // One set of calls per computer (its ids): core rebuilds the Target when the computer moves to another routing node, and the
  // live target reads the node at each call, so a Save whose fresh read is out is not dropped as a change of computer.
  const pid = target.project.id, cid = target.container.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one set of calls per computer (the target object may be rebuilt)
  const rcalls = useMemo(() => reviewApi ?? agent.autoReviewApi(liveTarget(target)), [reviewApi, pid, cid]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one set of calls per computer (the target object may be rebuilt)
  const hcalls = useMemo(() => helpersApi ?? agent.parallelHelpersApi(liveTarget(target)), [helpersApi, pid, cid]);
  const computer = source.ref && 'sid' in source.ref ? source.ref.computer : '';
  const chat = useMemo(() => ({ computer, realm, sid: session, target: target.container.id }), [computer, realm, session, target.container.id]);
  const key = attemptKey(chat);

  const [read, setRead] = useState<Read>({ k: 'reading' });
  const [tries, setTries] = useState(0);
  const drafts = draftsBeside(reviewAttempts);
  const [kept] = useState(() => drafts.get(key));
  const [rd, setRd] = useState<ReviewDraft>(kept?.rd ?? {});
  const [hd, setHd] = useState<HelpersDraft>(kept?.hd ?? {});
  const [rShown, setRShown] = useState<AutoReviewAttempt | null>(null);
  const [hShown, setHShown] = useState<HelpersAttempt | null>(null);
  const [rChanged, setRChanged] = useState(false);
  const [hChanged, setHChanged] = useState(false);
  // What each section showed when its change began: its Save compares the fresh read with this, never with a read another
  // section's Save brought in meanwhile (which would make a change made elsewhere look like the one the person saw).
  const [rBase, setRBase] = useState<ReviewBase | null>(kept?.rBase ?? null);
  const [hBase, setHBase] = useState<HelpersBase | null>(kept?.hBase ?? null);
  useEffect(() => {
    if (Object.keys(rd).length === 0 && Object.keys(hd).length === 0) drafts.delete(key);
    else drafts.set(key, { rd, hd, rBase, hBase });
  }, [drafts, key, rd, hd, rBase, hBase]);
  const [prep, setPrep] = useState<'review' | 'helpers' | null>(null);
  const preparing = useRef(false);
  // The ticket (readTicket, taken when a read starts) of the read shown now. A read that answers after a later-started one is not
  // shown; a settled change is compared only with a read that started after its settle (the settle's own read is the latest word
  // on it until one does), whichever surface settled it.
  const shownTicket = useRef(0);
  const [shownAt, setShownAt] = useState(0);
  /** Shows a whole read that started at `ticket`, unless a later-started one is shown already. */
  // The whole read shown now, for code that runs after an await (Save's fresh read checks it).
  const latest = useRef<Read>({ k: 'reading' });
  const showRead = (ticket: number, next: Read): boolean => {
    if (ticket <= shownTicket.current) return false;
    shownTicket.current = ticket;
    latest.current = next;
    setShownAt(ticket);
    setRead(next);
    return true;
  };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const live = useRef({ key, rcalls, hcalls, source });
  live.current = { key, rcalls, hcalls, source };

  // The chat's state: on opening, on Try again, and once a change of this chat (from here or the menu) settles.
  useEffect(() => {
    let stale = false;
    setRead((r) => (r.k === 'ok' ? r : { k: 'reading' }));
    const ticket = readTicket();
    void hcalls.state(session, realm).then((r) => {
      if (stale) return;
      const s = agent.chatStateOf(r, session);
      showRead(ticket, !s ? { k: 'failed' } : !s.live || !s.helpers || !s.review ? { k: 'asleep' } : { k: 'ok', s: s as Shown });
    });
    return () => { stale = true; };
  }, [hcalls, session, realm, key, tries]);
  const rHeld = reviewAttempts.get(key);
  const hHeld = helpersAttempts.get(key);
  const held = useRef({ r: rHeld, h: hHeld });
  useEffect(() => {
    const was = held.current;
    held.current = { r: rHeld, h: hHeld };
    // A change of this chat ended (saved, refused, or let go): what is shown predates it, so read again; a saved one clears the draft.
    if ((was.r && !rHeld) || (was.h && !hHeld)) {
      if (was.r && !rHeld && was.r.phase === 'done') { setRd({}); setRBase(null); }
      if (was.h && !hHeld && was.h.phase === 'done') { setHd({}); setHBase(null); }
      setTries((n) => n + 1);
    }
  }, [rHeld, hHeld]);

  const s = read.k === 'ok' ? read.s : null;
  const rCap = source.can('setAutoReview');
  const hCap = source.can('setHelpers');

  // ── Automatic review ──
  const rv = s?.review ?? null;
  const own = rv?.session ?? null;
  const baseOn = rv ? (rv.allowed ? rv.enabled : own?.enabled === true) : false;
  const on = rd.enabled ?? baseOn;
  const rounds = rd.rounds ?? (own?.max_rounds !== undefined ? String(own.max_rounds) : '');
  const severity = rd.severity ?? own?.min_severity ?? '';
  const verify = rd.verify ?? (own?.verify === undefined ? '' : own.verify ? 'on' : 'off');
  /** The chat's own layer with the person's changes on `base` (each member changed here set, or removed for "not set"). */
  const reviewLayer = (base: agent.AutoReviewLayer | null): agent.AutoReviewLayer => {
    const out: Record<string, unknown> = { ...(base ?? {}) };
    if (rd.enabled !== undefined) out.enabled = rd.enabled;
    const put = (k: string, v: string | undefined, of: (x: string) => unknown) => { if (v === undefined) return; if (v === '') delete out[k]; else out[k] = of(v); };
    put('max_rounds', rd.rounds, Number);
    put('min_severity', rd.severity, (x) => x);
    put('verify', rd.verify, (x) => x === 'on');
    return out as agent.AutoReviewLayer;
  };
  const rDirty = !!rv && !agent.sameAutoReviewLayer(reviewLayer(own), own ?? {}) && !(!rv.allowed && on);
  const rBusy = prep === 'review' || rHeld !== undefined;
  const rLocked = !rv || !rCap.ok || rBusy;

  // ── Helpers ──
  const hp = s?.helpers ?? null;
  const hOwn = hp?.session ?? null;
  const mode = hd.mode ?? hOwn?.parallel_helpers ?? '';
  const max = hd.max ?? (hOwn?.max_parallel_helpers !== undefined ? String(hOwn.max_parallel_helpers) : '');
  const helpersLayer = (base: agent.HelpersLayer | null): agent.HelpersLayer => agent.withHelpers(base, {
    ...(hd.mode !== undefined ? { parallel_helpers: hd.mode === '' ? null : (hd.mode as agent.HelpersMode) } : {}),
    ...(hd.max !== undefined ? { max_parallel_helpers: hd.max === '' ? null : Number(hd.max) } : {}),
  });
  const hDirty = !!hp && !agent.sameHelpers(helpersLayer(hOwn), hOwn);
  const hBusy = prep === 'helpers' || hHeld !== undefined;
  const hLocked = !hp || !hCap.ok || hBusy;

  // A draft found on coming back that says only what the chat holds now (its Save went through meanwhile) is none any more.
  const found = useRef(kept !== undefined);
  useEffect(() => {
    if (!found.current || !rv || !hp || rHeld || hHeld) return;
    found.current = false;
    if (!rDirty) { setRd({}); setRBase(null); }
    if (!hDirty) { setHd({}); setHBase(null); }
  }, [rv, hp, rHeld, hHeld, rDirty, hDirty]);

  /** A change in a section: its first one records what the section shows now (the base its Save compares with). */
  const editR = (patch: ReviewDraft) => {
    if (!rBase && rv) setRBase({ own, allowed: rv.allowed });
    if (rShown && rShown.phase !== 'sending' && rShown.phase !== 'unknown') setRShown(null);
    setRChanged(false);
    setRd((d) => ({ ...d, ...patch }));
  };
  const editH = (patch: HelpersDraft) => {
    if (!hBase && hp) setHBase({ own: hOwn });
    if (hShown && hShown.phase !== 'sending' && hShown.phase !== 'unknown') setHShown(null);
    setHChanged(false);
    setHd((d) => ({ ...d, ...patch }));
  };

  /** Save's fresh read, then whether the press still holds; null when it does not (nothing is sent). */
  const freshRead = async (which: 'review' | 'helpers'): Promise<Shown | null> => {
    const k0 = key, c0 = which === 'review' ? rcalls : hcalls;
    preparing.current = true;
    setPrep(which);
    const ticket = readTicket();
    const r = await hcalls.state(session, realm);
    preparing.current = false;
    if (!mounted.current) return null;
    setPrep(null);
    const f = live.current;
    const store = which === 'review' ? reviewAttempts : helpersAttempts;
    if (f.key !== k0 || (which === 'review' ? f.rcalls : f.hcalls) !== c0 || !f.source.can(which === 'review' ? 'setAutoReview' : 'setHelpers').ok || store.get(k0)) return null;
    const got = agent.chatStateOf(r, session);
    if (!got) { showRead(ticket, { k: 'failed' }); return null; }
    if (!got.live || !got.helpers || !got.review) { showRead(ticket, { k: 'asleep' }); return null; }
    // A read that started later is shown already: Save compares and builds on that one (the latest word on the settings and its
    // revision), never on this older answer, which could restore what another client changed meanwhile.
    if (!showRead(ticket, { k: 'ok', s: got as Shown })) {
      const l = latest.current;
      return l.k === 'ok' ? l.s : null;
    }
    return got as Shown;
  };

  const saveReview = async () => {
    if (preparing.current || !rv || !rCap.ok || reviewAttempts.get(key) || !rDirty) return;
    const shownOwn = rBase ? rBase.own : own, shownAllowed = rBase ? rBase.allowed : rv.allowed;
    setRChanged(false);
    const now = await freshRead('review');
    if (!now) return;
    // Read, compare, save: a layer that is not the one shown changed elsewhere; nothing is sent, the person checks and saves again.
    if (!agent.sameAutoReviewLayer(now.review.session, shownOwn) || now.review.allowed !== shownAllowed) {
      // Shown fresh; the person's change is kept, now over what holds, and the next Save compares with that.
      setRBase({ own: now.review.session, allowed: now.review.allowed });
      setRChanged(true);
      return;
    }
    const layer = reviewLayer(now.review.session);
    if (agent.sameAutoReviewLayer(layer, now.review.session ?? {}) || (!now.review.allowed && layer.enabled === true)) return;
    const a: AutoReviewAttempt = { key, chat, sid: session, realm, calls: rcalls, layer, revision: now.review.revision, phase: 'sending' };
    reviewAttempts.set(a);
    setRShown(a);
    sendAutoReview(reviewAttempts, a);
  };
  const saveHelpers = async () => {
    if (preparing.current || !hp || !hCap.ok || helpersAttempts.get(key) || !hDirty) return;
    const shownOwn = hBase ? hBase.own : hOwn;
    setHChanged(false);
    const now = await freshRead('helpers');
    if (!now) return;
    if (!agent.sameHelpers(now.helpers.session, shownOwn)) { setHBase({ own: now.helpers.session }); setHChanged(true); return; }
    const layer = helpersLayer(now.helpers.session);
    if (agent.sameHelpers(layer, now.helpers.session)) return;
    const a: HelpersAttempt = { key, chat, sid: session, realm, calls: hcalls, layer, revision: now.helpers.revision, phase: 'sending' };
    helpersAttempts.set(a);
    setHShown(a);
    sendHelpers(helpersAttempts, a);
  };

  // The outcome a section shows: the change held for this chat (from here or the menu), else the last one made here.
  const outcomeOf = (heldA: AutoReviewAttempt | HelpersAttempt | undefined, shownA: AutoReviewAttempt | HelpersAttempt | null, which: 'review' | 'helpers') => {
    const a = heldA ?? (shownA && shownA.key === key ? shownA : null);
    if (!a || a.phase === 'sending' || a.phase === 'dropped') return null;
    if (a.phase === 'done' && a.unconfirmed) {
      // "Applies now" only while the latest read still holds exactly the change; a read that shows another layer says so.
      const newer = a.settledAt !== undefined && shownAt > a.settledAt;
      const holds = !newer || (which === 'review' ? agent.sameAutoReviewLayer(own, (a as AutoReviewAttempt).layer) : agent.sameHelpers(hOwn, (a as HelpersAttempt).layer));
      return holds
        ? <Band tone="neutral" size="table" /* noDetails: a read showed the change; no rejection exists */>{tm('review.appliesUnconfirmed')}</Band>
        : <Band tone="warn" size="table" /* noDetails: a read shows other settings; no rejection exists */>{t('cs.changed')}</Band>;
    }
    if (a.phase === 'done') return <Outcome outcome={{ kind: 'done' }} doneText={t('cs.saved')} />;
    if (a.phase === 'unknown') {
      // Settled here, it stays this section's outcome: a section mounted again after the change was sent has no record of its own.
      const check = which === 'review'
        ? async () => { const ok = await checkAutoReview(reviewAttempts, a as AutoReviewAttempt); if (ok) setRShown(a as AutoReviewAttempt); return ok; }
        : async () => { const ok = await checkHelpers(helpersAttempts, a as HelpersAttempt); if (ok) setHShown(a as HelpersAttempt); return ok; };
      const stop = () => { if (which === 'review') reviewAttempts.drop(a as AutoReviewAttempt); else helpersAttempts.drop(a as HelpersAttempt); };
      return (
        <Outcome
          /* noDetails: a lost answer has no rejection to show; the record keeps only what was sent */
          outcome={{ kind: 'pending' }}
          variant="block"
          onCheck={check}
          detail={t('cs.dismissWarn')}
          onStop={stop}
        />
      );
    }
    const words = a.failure === 'gone' ? tm('review.err.gone')
      : which === 'helpers' && a.code === 'parallel_helpers_invalid' ? t('helpers.err.invalid') : tm(reviewRefusalKey(a.code));
    return <Outcome /* noDetails: the shared change record keeps the refusal's code only (the menu's dialog and this tab both read it), and its words are this page's */ outcome={{ kind: 'failed', ...(a.code ? { code: a.code } : {}) }} variant="block" detail={words} />;
  };

  if (read.k !== 'ok' || !s || !rv || !hp) {
    return (
      <>
        {read.k === 'reading' ? <Band tone="neutral" size="table" /* noDetails: a read in progress */>{t('cs.reading')}</Band> : null}
        {read.k === 'failed' ? (
          <Band tone="warn" size="table" /* noDetails: a read the person can try again; nothing was sent */ actions={<TextButton onPress={() => setTries((n) => n + 1)}>{t('cs.retry')}</TextButton>}>
            {t('cs.readFailed')}
          </Band>
        ) : read.k === 'asleep' ? <Band tone="neutral" size="table" /* noDetails: a chat asleep on the computer reports no settings */>{t('cs.asleep')}</Band> : null}
        {/* A change still unsettled keeps its outcome (may have gone through, Check again, Stop tracking) whatever the read says:
            its Check again reads the chat on its own. */}
        {rHeld?.phase === 'unknown' ? <SubSection title={t('review.title')}>{outcomeOf(rHeld, rShown, 'review')}</SubSection> : null}
        {hHeld?.phase === 'unknown' ? <SubSection title={t('helpers.title')}>{outcomeOf(hHeld, hShown, 'helpers')}</SubSection> : null}
      </>
    );
  }

  // The line under each title: a chat asleep on the computer says so (its settings change only while it is awake), else what
  // decides the setting, a refusal the agent already reports first. Written as literal keys so the explanation stays measured.
  const asleep = (c: Capability) => !c.ok && c.reason === 'asleep';
  const refusalLine = rv.refusal === 'auto_review_refused_freehand' ? tm('review.err.freehand')
    : rv.refusal === 'auto_review_refused_tool_ceiling' ? tm('review.err.ceiling')
      : rv.refusal === 'auto_review_refused_no_model' ? tm('review.err.noModel')
        : rv.refusal === 'auto_review_refused_lead' ? tm('review.err.lead')
          : rv.refusal === 'auto_review_refused_reviewer' ? tm('review.err.reviewer') : tm('review.err.other');
  const srcLine = rv.source === 'settings' ? tm(own?.enabled === true ? 'autoReview.src.settings.chatOn' : 'autoReview.src.settings', { computer: computerName })
    : rv.source === 'session' ? tm(rv.enabled ? 'autoReview.src.session.on' : 'autoReview.src.session.off')
      : rv.source === 'agent' ? tm(rv.enabled ? 'autoReview.src.agent.on' : 'autoReview.src.agent.off') : tm('autoReview.src.default');
  const unsetNow = (value: string) => ({ value: '', label: t('cs.unsetNow', { value }) });
  const roundOptions: Option<string>[] = [unsetNow(String(rv.maxRounds)), ...ROUNDS.map((r) => ({ value: r, label: r }))];
  const sevLabel = (v: agent.ReviewSeverity) => t(`review.sev.${v}` as 'review.sev.low');
  const sevOptions: Option<string>[] = [unsetNow(sevLabel(rv.minSeverity)), ...agent.REVIEW_SEVERITIES.map((v) => ({ value: v, label: sevLabel(v) }))];
  const verifyOptions: Option<string>[] = [unsetNow(t(rv.verify ? 'review.verify.on' : 'review.verify.off')), { value: 'on', label: t('review.verify.on') }, { value: 'off', label: t('review.verify.off') }];
  const modeOptions: Option<string>[] = [unsetNow(t(hp.mode === 'off' ? 'helpers.mode.off' : 'helpers.mode.auto')), { value: 'auto', label: t('helpers.mode.auto') }, { value: 'off', label: t('helpers.mode.off') }];
  const countLabel = (n: number) => (n === 0 ? t('helpers.max.none') : String(n));
  const maxOptions: Option<string>[] = [unsetNow(countLabel(hp.max)), ...COUNTS.map((c) => ({ value: c, label: countLabel(Number(c)) }))];
  const helpersNow = hp.mode === 'off' ? t('helpers.now.off') : hp.atOnce === 0 ? t('helpers.now.none') : t('helpers.now.limit', { n: String(hp.atOnce) });
  const capCost = (n: number) => (n === 0 ? t('review.cost.none') : t('review.cost.value', { amount: String(n) }));

  return (
    <>
      <SubSection title={t('review.title')} description={asleep(rCap) ? t('cs.asleep') : rv.refusal ? refusalLine : srcLine}>
        <Switch
          label={tm('autoReview.switch')}
          isSelected={on}
          onChange={(v) => editR({ enabled: v })}
          isDisabled={rLocked || (!rv.allowed && !baseOn)}
        />
        <Facts layout="spec" columns={1} items={[
          { label: t('review.cost'), value: capCost(rv.maxCostUsd) },
          { label: t('review.time'), value: t('review.time.value', { n: String(Math.round(rv.maxWallMs / 60000)) }) },
        ]} />
        <Select<string> label={t('review.rounds')} options={roundOptions} value={rounds} onChange={(v) => editR({ rounds: v })} isDisabled={rLocked} />
        <Select<string> label={t('review.severity')} options={sevOptions} value={severity} onChange={(v) => editR({ severity: v })} isDisabled={rLocked} />
        <Select<string> label={t('review.verify')} options={verifyOptions} value={verify} onChange={(v) => editR({ verify: v })} isDisabled={rLocked} />
        {rChanged ? <Band tone="warn" size="table" /* noDetails: nothing was sent; the fresh settings are shown */>{t('cs.changed')}</Band> : null}
        <Button size="sm" variant="secondary" busy={prep === 'review'} isDisabled={rLocked || !rDirty} onPress={() => void saveReview()}>{t('cs.save')}</Button>
        {outcomeOf(rHeld, rShown, 'review')}
      </SubSection>
      <SubSection title={t('helpers.title')} description={asleep(hCap) ? t('cs.asleep') : t('helpers.desc', { now: helpersNow, source: t(`helpers.src.${hp.source}` as 'helpers.src.default') })}>
        <Select<string> label={t('helpers.mode')} options={modeOptions} value={mode} onChange={(v) => editH({ mode: v })} isDisabled={hLocked} />
        <Select<string> label={t('helpers.max')} options={maxOptions} value={max} onChange={(v) => editH({ max: v })} isDisabled={hLocked} />
        {hChanged ? <Band tone="warn" size="table" /* noDetails: nothing was sent; the fresh settings are shown */>{t('cs.changed')}</Band> : null}
        <Button size="sm" variant="secondary" busy={prep === 'helpers'} isDisabled={hLocked || !hDirty} onPress={() => void saveHelpers()}>{t('cs.save')}</Button>
        {outcomeOf(hHeld, hShown, 'helpers')}
      </SubSection>
    </>
  );
}

