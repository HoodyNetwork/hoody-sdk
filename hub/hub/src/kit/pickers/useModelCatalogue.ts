// The model chooser's reads and its setup attempts: one hook per caller, so the
// caller's final action judges against the same evidence the chooser shows.
//
// Contract:
//   - Each read takes the next seq when it starts, together with capture(target). Its answer is accepted only when
//     its seq is newer than the last accepted one, alive(ctx) still holds, the scope is still today's and the hook is
//     still mounted. Anything else is dropped.
//   - Triggers: mount, a scope change, retry, a setup attempt, and return to the tab (at most one read
//     per 10 s). At most one read runs per visit; a trigger during one sets a single "again" flag.
//   - A held list opens the visit at seq 0 with its original age. Only the visit's read advances settledSeq.
//     Mount can reuse the pair. Tab return checks it again. Try again, freshRead and setup require lists requested after the trigger.
//   - A failed read keeps the last accepted evidence (`failedAt` says when it failed; the evidence keeps its own
//     age). With no evidence yet, the failure is the evidence: a settled failed part, never "loading".
//   - The first read of a visit that offers the plans shows them as soon as they are in: alongside the held list, or with a
//     `loading` catalogue. It settles nothing: `settledSeq` and an attempt
//     wait for the whole read.
//   - A computer that does not answer (it is restarting) is asked again by itself (ASK_AGAIN_MS), about three minutes long. The
//     first good read ends it, and so does a refusal: that is an answer. A press or a return to the tab begins anew; a hidden
//     tab sends nothing. A read whose /providers hangs is given up after HANGS_MS.
//   - Background evidence never acts. Its only effect beyond new rows is settling the live setup attempt, and only
//     with a read that started after the attempt opened (seq >= minSeq).
//   - Each visit of a scope (from the commit that shows it to the commit that shows another, or unmount) has a
//     generation, and a read belongs to the visit that started it: once that visit ends its answer is dropped, even
//     when the scope comes back to the same value. A new visit (account, realm, generation, computer, or the Claude
//     offer) drops the evidence and ends the attempt at its commit, before passive effects. StrictMode's replay of
//     the same visit keeps its one read.
//   - An attempt ended (Back, another pick, a view change, a scope change, unmount) has no effect at all: its
//     alive() is false, its onSettle is never called and the hook's `setup` no longer shows it.
//   - The Claude Code part is read only when the caller offers it.
import { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { agent, alive, capture, edgeSays, hostEnv, providers, useCore, type Ctx, type Target } from '@core';
import { useRows, useWanted } from './useModelDetails';
import { useReloadOnReturn } from '../media';

type Evidence = providers.Evidence;
type Scope = providers.Scope;
type Snapshot = providers.Snapshot;
type Part<T> = providers.Part<T>;

/** The reads one hook makes for one computer. Tests pass their own. */
export interface CatalogueReads {
  catalogue: providers.CatalogueReader;
  /** GET the Claude Code report (agentApi().acp). Read only when the caller offers Claude Code. */
  acp?: () => ReturnType<agent.AgentApi['acp']>;
}

export interface CatalogueOptions {
  /** The caller offers Claude Code rows: read the Claude part. */
  claude?: boolean;
  /** The realm the Claude part is read in ('global' or a realm id: where the Bot or chat lives). Absent: the context's, which
   *  that read refuses unsent while All realms is selected. */
  realm?: string;
  /** The models are for a Bot: Claude Code too old for one is not ready (core agent.claudeForBot), and the plan's sign-in updates it. */
  bot?: boolean;
  /** Current, default and remembered specs, including ones outside the ready list. */
  wanted?: readonly string[];
  /** The reads for a computer, bound to the read's captured context (default: providersApi + agentApi). */
  reads?: (target: Target, ctx: Ctx) => CatalogueReads;
  /** At most one return-to-tab read per gap (10 s). */
  gapMs?: number;
  now?: () => number;
}

export type AttemptIntent = 'choose' | 'browse';

/**
 * How a setup attempt settled. The words are the chooser's.
 *   checking: nothing has settled it yet ("Key saved. Checking {provider}…").
 *   read_failed: its own read failed and nothing newer settled it (Check again).
 *   still_needs: the provider still needs setup (the step stays open).
 *   unconfirmed: no trusted ready list: the ready read failed or an older agent (Check again, Choose a model).
 *   chosen: intent choose and the remembered spec is ready: `choice` is what the chooser hands onChoose.
 *   not_yet: the provider has ready models, but not the remembered spec (Choose a model, Check again).
 *   ready_now: intent browse and a model of the provider is ready (Choose a model).
 *   none_ready: the trusted list holds no model of the provider (Check again).
 */
export type AttemptResult =
  | { kind: 'checking' }
  | { kind: 'read_failed' }
  | { kind: 'still_needs' }
  | { kind: 'unconfirmed' }
  | { kind: 'chosen'; choice: Extract<providers.Choice, { kind: 'model' }> }
  | { kind: 'not_yet' }
  | { kind: 'ready_now' }
  | { kind: 'none_ready' };

export interface AttemptInput {
  /** The provider id set up. */
  provider: string;
  /** The account was verified even if the sign-in job's answer was lost. */
  signedIn?: boolean;
  /** The model the person picked before setting up (intent choose). */
  spec?: string;
  intent: AttemptIntent;
  /** Called with each result that settles the attempt while it is live; never after it ended. */
  onSettle?: (r: AttemptResult) => void;
}

export interface AttemptView {
  id: number;
  provider: string;
  spec: string | null;
  intent: AttemptIntent;
  /** The seq of the read the attempt started itself: only evidence at least this new settles it. */
  minSeq: number;
  result: AttemptResult;
}

export interface Attempt {
  id: number;
  minSeq: number;
  /** False once the attempt ended or its scope ended: a late step sends nothing. */
  alive(): boolean;
  /** End it (Back, another pick, a view change): no note, no navigation, no choice. */
  end(): void;
}

export interface ModelCatalogue {
  /** The newest accepted evidence for today's scope; null with no computer or before the first answer. */
  evidence: Evidence | null;
  /** Today's scope; null = no computer ("Choose a computer first"). */
  scope: Scope | null;
  /** A read is running. */
  reading: boolean;
  /** When the newest read failed while older evidence is kept ("Checked {age} ago. Couldn't check again."); else null. */
  failedAt: number | null;
  /** A new read nobody is waiting on (a return to the tab, a setup check): shows nothing. */
  retry(): void;
  /** Try again, pressed: a new read, or one more after the running one. Returns the seq that read takes (every read that
   *  starts after the press takes it or a later one), so a caller can wait for an answer read after the press; nothing
   *  (void) when no read can start (no computer). A caller-made catalogue may return nothing. */
  pressRetry(): number | void;
  /** The read a press asked for has not answered yet: the button's pending state. */
  retrying: boolean;
  /** Open a setup attempt once a credential step settled (key saved, sign-in done). Ends any earlier one. */
  attempt(a: AttemptInput): Attempt;
  /** The live attempt, if any. */
  setup: AttemptView | null;
  /** Starts or queues a read after this call and returns its first possible seq. Evidence (or
   *  `settledSeq`) at or above it was read after the call's moment. Optional: a caller-made catalogue may leave it out, and a
   *  judgement that needs a fresh read then makes none. */
  freshRead?(): number;
  /** The seq of the newest read this visit accepted, its answer kept or failed (a failed read with older evidence kept leaves
   *  `evidence` as it was, so only this says it settled). 0 before any. */
  settledSeq?: number;
  /** The computer did not answer and is being asked again by itself: what is known of it. Undefined once it is given up. */
  waking?: Waking;
}

/** How long until the computer is asked again, after each read in a row that it did not answer: about three minutes together. */
export const ASK_AGAIN_MS: readonly number[] = [
  2_000, 5_000, 10_000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000,
];
/** How long the small first list (/providers) may stay out, by the reads in a row that failed before. It grows, so that a slow line
 *  gets there; after that the call's own limit counts. */
export const HANGS_MS: readonly number[] = [8_000, 8_000, 16_000];
/** The computer, or its agent, did not answer at all. A refusal or an error of the agent itself is an answer. */
const NO_ANSWER: readonly number[] = [0, 502, 503, 504];
/** A call the Hub never sent (All realms, a token without the right), or one of an ended session, has status 0 too: that is no silence. */
const silent = (err: providers.Outcome | undefined): err is providers.Outcome =>
  err !== undefined && err.kind !== 'not_sent' && err.kind !== 'stale' && NO_ANSWER.includes(err.status);
const silenceOf = (cat: Part<Snapshot>, plans: Part<unknown> | null): providers.Outcome | null =>
  [cat.state === 'failed' ? cat.err : cat.state === 'ok' && cat.value.ready === 'failed' ? cat.value.readyErr : undefined, plans?.state === 'failed' ? plans.err : undefined].find(silent) ?? null;

/** What is known of a computer that does not answer: the proxy in front of it says that it is starting or off; nothing came back at
 *  all (the person's own connection may be down); else only that the service is away. */
export type Waking = 'starting' | 'stopped' | 'unreachable' | 'service';
function wakingOf(err: providers.Outcome): Waking {
  const says = edgeSays(err.code.toUpperCase());
  if (says === 'starting' || says === 'settingUp') return 'starting';
  if (says === 'stopped') return 'stopped';
  return err.status === 0 ? 'unreachable' : 'service';
}

/** The scope's identity, for comparisons that need a string. */
export const scopeKey = (s: Scope | null): string => (s ? `${s.account}|${s.realm}|${s.computer}|${s.gen}|${s.boot}` : '');

/** How an attempt settles against one accepted evidence. Pure. */
export function settleAttempt(ev: Evidence, a: { provider: string; spec?: string | null; intent: AttemptIntent }): AttemptResult {
  if (ev.catalogue.state === 'loading') return { kind: 'checking' };
  if (ev.catalogue.state === 'failed') return { kind: 'read_failed' };
  const snap: Snapshot = ev.catalogue.value;
  const cat = snap.cat;
  const p = cat.byId[a.provider];
  if (p && providers.providerState(cat, p).state === 'needs_key') return { kind: 'still_needs' };
  if (snap.ready !== 'ok' || !providers.readyTrusted(cat)) return { kind: 'unconfirmed' };
  const spec = a.spec ?? null;
  if (a.intent === 'choose' && spec && providers.readinessOf(ev, spec) === 'ready') {
    return { kind: 'chosen', choice: { kind: 'model', spec, readiness: 'ready', consent: false, scope: ev.scope, seq: ev.seq } };
  }
  // The whole trusted ready list, not only the models read: a ready spec the models read lacks still counts.
  const anyReady = !!p && Object.keys(cat.readySpecs ?? {}).some((s) => cat.byPrefix[providers.prefixOf(s)]?.id === p.id && providers.readinessOf(ev, s) === 'ready');
  if (!anyReady) return { kind: 'none_ready' };
  return a.intent === 'choose' && spec ? { kind: 'not_yet' } : { kind: 'ready_now' };
}

const defaultReads = (target: Target, ctx: Ctx, realm?: string): CatalogueReads => {
  const a = agent.agentApi(target, realm);
  return { catalogue: providers.providersApi(target, { ctx }), acp: () => a.acp() };
};

/** A read that threw or was given up. */
const NOTHING: providers.Outcome = { kind: 'failed', code: '', status: 0, retryAfter: null, details: {} };

/** The Claude Code part: a 404 is an agent without Claude Code (absent); any other failure is a failed part. */
async function readClaudePart(acp: NonNullable<CatalogueReads['acp']>, bot: boolean): Promise<Part<agent.ClaudeSet>> {
  const r = await acp();
  if (!r.ok && r.err.status !== 404) return { state: 'failed', err: r.err };
  // Google's plan stands in the same answer: read with it, only where the agent names it. A 404 that does not say "no such agent"
  // (a realm its login does not serve) tells nothing of either plan.
  const google: agent.GoogleSet | null = r.ok ? agent.googleSetOf(r.body) : agent.noClaudeCode(r.err) ? null : { state: 'unknown', models: [] };
  const set = agent.claudeSetOf(r);
  return { state: 'ok', value: { ...(bot ? agent.claudeForBot(set) : set), ...(google && (google.state !== 'absent' || google.missing) ? { google } : {}) } };
}

/** One visit of a scope: from the commit that shows it to the commit that shows another (or unmount). */
interface Visit {
  gen: number;
  /** The scope key plus the Claude offer; '' = no computer. */
  key: string;
}

interface Live {
  id: number;
  view: AttemptView;
  /** The visit that opened it: the attempt ends with it. */
  gen: number;
  vkey: string;
  ctx: Ctx;
  onSettle?: (r: AttemptResult) => void;
}

const where = (t: Target | null): string => (t ? JSON.stringify([t.project.id, t.container.id, t.container.server_name]) : '');

/** Read the available models and expose refresh state. */
export function useModelCatalogue(target: Target | null, o: CatalogueOptions = {}): ModelCatalogue {
  const claude = o.claude === true;
  const snap = useCore();
  const at = where(target);
  // Today's scope follows the core store (account, realm, generation) and the computer.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` is the target's identity; snap moves with the store
  const scope = useMemo<Scope | null>(() => (target ? providers.scopeOf(capture(target)) : null), [at, snap.account, snap.realm, snap.gen]);
  const vkey = scope ? JSON.stringify([scope.account, scope.realm, scope.gen, at, claude]) : '';

  const custom = !!o.reads;
  const held = useMemo<Evidence | null>(() => {
    if (!scope || !target || custom) return null;
    const value = providers.heldCatalogue(capture(target));
    return value && value.at !== undefined
      ? { seq: 0, scope, at: value.at, catalogue: { state: 'ok', value }, claude: claude ? { state: 'loading' } : null }
      : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scope includes the computer's identity
  }, [scope, claude, custom]);
  const [shownKey, setShownKey] = useState(vkey);
  const [evidence, setEvidence] = useState<Evidence | null>(held);
  const [failedAt, setFailedAt] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [settledSeq, setSettledSeq] = useState(0);
  // A press asks for the next read to start; that read's seq ends the pending state.
  const pressNext = useRef(false);
  const pressSeq = useRef(0);
  const [setupOf, setSetupOf] = useState<{ view: AttemptView; vkey: string } | null>(null);

  const opts = useRef(o);
  const mounted = useRef(false);
  const seq = useRef(0);
  const accepted = useRef(0);
  const visit = useRef<Visit>({ gen: 0, key: '' });
  // The visit key, computer and scope of the last commit, with the caller's options, the Claude offer and the read
  // they make: all set in one insertion effect (below `read`), which runs in the commit before every layout effect
  // (a child's included) and never for a render React throws away. A check made anywhere in the commit that shows
  // another scope already refuses the previous visit's attempt, and an abandoned render moves none of them (reads and
  // answers keep using the committed computer, scope, options and Claude offer).
  const committedVisit = useRef('');
  const nowTarget = useRef(target);
  const scopeRef = useRef(scope);
  const claudeRef = useRef(claude);
  /** The read in flight, and the visit that owns it. */
  const running = useRef<{ seq: number; gen: number } | null>(null);
  const again = useRef(false);
  const live = useRef<Live | null>(null);
  const shown = useRef<Evidence | null>(null);
  const attemptIds = useRef(0);
  const requested = useRef(0);
  /** Reads in a row that the computer did not answer; `anew`: a person's press or return begins the count again. */
  const [missed, setMissed] = useState(0);
  const [silence, setSilence] = useState<Waking>('service');
  const missedNow = useRef(0);
  const anew = useRef(false);

  const clock = () => (opts.current.now ?? Date.now)();

  const liveAttempt = (id: number): Live | null => {
    const a = live.current;
    return a && a.id === id && mounted.current && a.gen === visit.current.gen && a.vkey === committedVisit.current && alive(a.ctx) ? a : null;
  };

  /** End the attempt `id` (or any): it stops settling, and its view goes (a chosen result's view included). */
  const endAttempt = (id?: number) => {
    if (live.current && (id === undefined || live.current.id === id)) live.current = null;
    if (mounted.current) setSetupOf((v) => (v && (id === undefined || v.view.id === id) ? null : v));
  };

  /** Settle the live attempt with an accepted answer that started at `s`. */
  const settle = (s: number, ev: Evidence) => {
    const a = live.current;
    if (!a || s < a.view.minSeq || !liveAttempt(a.id)) return;
    const prev = a.view.result;
    const r = settleAttempt(ev, { provider: a.view.provider, spec: a.view.spec, intent: a.view.intent });
    // A failed read settles only an attempt nothing has settled yet (its own read failed, nothing newer settled it).
    if (r.kind === 'read_failed' && prev.kind !== 'checking' && prev.kind !== 'read_failed') return;
    a.view = { ...a.view, result: r };
    setSetupOf({ view: a.view, vkey: a.vkey });
    // A chosen model settles once: the attempt stops settling, its view stays until the chooser moves on.
    if (r.kind === 'chosen') live.current = null;
    a.onSettle?.(r);
  };

  const read = (fresh = false) => {
    const t = nowTarget.current;
    const v = visit.current;
    if (!t || !v.key || !mounted.current) return;
    if (fresh) requested.current = providers.modelReadFloor();
    // One read per visit at a time: a trigger during one reads once more after it.
    if (running.current && running.current.gen === v.gen) {
      again.current = true;
      return;
    }
    const floor = requested.current;
    requested.current = 0;
    const ctx = capture(t);
    const s = ++seq.current;
    const from = clock();
    const sc = providers.scopeOf(ctx);
    running.current = { seq: s, gen: v.gen };
    again.current = false;
    setReading(true);
    if (pressNext.current) {
      // A press queued behind a pressed read: that read's settle cleared the pending state, this read shows it again.
      pressNext.current = false;
      pressSeq.current = s;
      setRetrying(true);
    }
    if (anew.current) missedNow.current = 0;
    anew.current = false;
    const made = (opts.current.reads ?? ((tg: Target, c: Ctx) => defaultReads(tg, c, opts.current.realm)))(t, ctx);
    let answered = false;
    const r: CatalogueReads = { ...made, catalogue: { ...made.catalogue, providers: () => made.catalogue.providers().finally(() => { answered = true; }) } };
    let hanging: ReturnType<typeof setTimeout> | undefined;
    const hangs = HANGS_MS[missedNow.current];
    // Only the waiting ends: other readers may share the request, so it is not cancelled.
    const givenUp = new Promise<null>((resolve) => {
      if (hangs !== undefined) hanging = setTimeout(() => { if (!answered && !made.catalogue.answered?.()) resolve(null); }, hangs);
    });
    const offerClaude = claudeRef.current && !!r.acp;
    // Owned by the visit that started it: once that visit ended, the answer is dropped, even when the scope
    // later comes back to the same value.
    const owns = () => mounted.current && visit.current.gen === v.gen && s > accepted.current && alive(ctx) && providers.sameScope(sc, scopeRef.current);
    // The plans that answered stay when the rest is given up.
    let plans: Part<agent.ClaudeSet> | null = null;
    const claudeRead = offerClaude
      ? readClaudePart(r.acp!, opts.current.bot === true).then((cl) => {
        plans = cl;
        // The first look at this computer: the plans are known, the list of the other models is still out.
        if (owns() && shown.current?.claude?.state === 'loading') {
          shown.current = { ...shown.current, claude: cl, from };
          setEvidence(shown.current);
        } else if (cl.state === 'ok' && shown.current === null && owns()) {
          setEvidence({ seq: s, scope: sc, at: clock(), from, catalogue: { state: 'loading' }, claude: cl });
        }
        return cl;
      })
      : Promise.resolve(null);
    void Promise.race([Promise.all([providers.readCatalogue(r.catalogue, opts.current.wanted ?? [], floor), claudeRead]), givenUp])
      .then(
        (all) => (all ? { cat: all[0], cl: all[1] } : null),
        () => null,
      )
      .then((got) => {
        clearTimeout(hanging);
        const mine = running.current?.seq === s;
        if (mine) running.current = null;
        if (owns()) {
          accepted.current = s;
          setSettledSeq(s);
          const cat: Part<Snapshot> = got ? got.cat : { state: 'failed', err: NOTHING };
          const prev = shown.current;
          const cl = got ? got.cl : plans ?? (offerClaude ? { state: 'failed' as const, err: NOTHING } : null);
          const quiet = silenceOf(cat, cl);
          missedNow.current = quiet ? missedNow.current + 1 : 0;
          setMissed(missedNow.current);
          if (quiet) setSilence(wakingOf(quiet));
          if (prev?.catalogue.state === 'ok' && (cat.state === 'failed' || (cat.state === 'ok' && cat.value.ready === 'failed' && prev.catalogue.value.ready === 'ok'))) {
            // A failed background read keeps the evidence, with its age.
            setFailedAt(clock());
            // A kept list whose plans have not arrived by the end of the read: they did not come.
            if (prev.claude?.state === 'loading' && cl) {
              shown.current = { ...prev, claude: cl };
              setEvidence(shown.current);
            }
            settle(s, { ...prev, catalogue: cat, seq: s });
          } else if (prev?.claude?.state === 'ok' && cat.state === 'failed' && cl?.state === 'failed' && silent(cl.err)) {
            // Nothing answered any more: the plans' rows that stood there stay, with the age of the read they are from.
            const kept: Evidence = { ...prev, seq: s, catalogue: cat };
            shown.current = kept;
            setEvidence(kept);
            settle(s, { ...kept, claude: cl });
          } else {
            const ev: Evidence = { seq: s, scope: sc, at: cat.state === 'ok' ? cat.value.at ?? clock() : clock(), from, catalogue: cat, claude: cl };
            shown.current = ev;
            setEvidence(ev);
            setFailedAt(null);
            settle(s, ev);
          }
        }
        if (!mine) return;
        // Cleared even while the effects are disconnected (a hidden Activity): a reconnect reads again.
        setReading(false);
        if (pressSeq.current === s) {
          pressSeq.current = 0;
          setRetrying(false);
        }
        if (mounted.current && again.current && visit.current.gen === v.gen) read();
      });
  };
  const readRef = useRef(read);
  useInsertionEffect(() => {
    committedVisit.current = vkey;
    nowTarget.current = target;
    scopeRef.current = scope;
    opts.current = o;
    claudeRef.current = claude;
    readRef.current = read;
  });

  // Connected from a commit until unmount or until the effects disconnect (StrictMode's replay, a hidden Activity or
  // Suspense boundary). A disconnect ends the attempt and its view; answers that arrive meanwhile are dropped.
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      live.current = null;
      setSetupOf(null);
    };
  }, []);

  // A new visit starts at the commit that shows another scope (or Claude offer), synchronously: the previous
  // visit's attempt ends and its reads stop counting before any passive effect runs. Effects reconnecting on the
  // same visit keep it: StrictMode's immediate replay finds the visit's read still running and starts none; a
  // reveal after a read was dropped while disconnected reads again, once.
  useLayoutEffect(() => {
    if (visit.current.gen !== 0 && visit.current.key === vkey) {
      if (!(running.current && running.current.gen === visit.current.gen)) readRef.current();
      return;
    }
    visit.current = { gen: visit.current.gen + 1, key: vkey };
    live.current = null;
    shown.current = held;
    requested.current = 0;
    again.current = false;
    pressNext.current = false;
    pressSeq.current = 0;
    setRetrying(false);
    setSetupOf(null);
    setShownKey(vkey);
    setEvidence(held);
    setSettledSeq(0);
    setFailedAt(null);
    setReading(false);
    missedNow.current = 0;
    setMissed(0);
    readRef.current();
  }, [vkey, held]);

  const retry = useCallback(() => {
    anew.current = true;
    readRef.current(true);
  }, []);
  const pressRetry = useCallback((): number | void => {
    if (!nowTarget.current || !visit.current.key || !mounted.current) return;
    // The read this press asks for: started now, or queued behind the running one; either way it takes this seq or later.
    const floor = seq.current + 1;
    pressNext.current = true;
    setRetrying(true);
    anew.current = true;
    readRef.current(true);
    return floor;
  }, []);
  useReloadOnReturn(retry, o.gapMs ?? 10_000);
  const pause = missed > 0 && vkey !== '' ? ASK_AGAIN_MS[missed - 1] : undefined;
  useEffect(() => {
    if (pause === undefined || reading) return undefined;
    let id: ReturnType<typeof setTimeout>;
    const wait = () => { id = setTimeout(() => { if (hostEnv().visible()) readRef.current(true); else wait(); }, pause); };
    wait();
    return () => clearTimeout(id);
  }, [missed, pause, reading, vkey]);
  const freshRead = useCallback(() => {
    const floor = seq.current + 1;
    readRef.current(true);
    return floor;
  }, []);

  // Readers of the same computer must drop the previous account together.
  useLayoutEffect(() => {
    const t = nowTarget.current;
    if (!t || custom) return;
    return providers.watchConnections(capture(t), (floor) => {
      requested.current = floor;
      accepted.current = seq.current;
      shown.current = null;
      setEvidence(null);
      setFailedAt(null);
      readRef.current();
    });
  }, [vkey, custom]);

  const attempt = useCallback((a: AttemptInput): Attempt => {
    const id = ++attemptIds.current;
    // The attempt's own read starts after the write: whichever read starts next takes at least this seq.
    const minSeq = seq.current + 1;
    const view: AttemptView = { id, provider: a.provider, spec: a.spec ?? null, intent: a.intent, minSeq, result: { kind: 'checking' } };
    const t = nowTarget.current;
    const v = visit.current;
    if (t && v.key && mounted.current && v.key === committedVisit.current) {
      live.current = { id, view, gen: v.gen, vkey: v.key, ctx: capture(t), onSettle: a.onSettle };
      setSetupOf({ view, vkey: v.key });
      if (opts.current.reads) readRef.current(true);
      else providers.connectedModels(live.current.ctx, a.provider === 'openai' && a.signedIn === true);
    }
    return { id, minSeq, alive: () => liveAttempt(id) !== null, end: () => endAttempt(id) };
  }, []);

  // Evidence and setup are shown only for the visit this render shows.
  const setup = setupOf && setupOf.vkey === vkey ? setupOf.view : null;
  const visible = shownKey === vkey ? evidence : held;
  const rows = useWanted(visible?.catalogue.state === 'ok' ? visible.catalogue.value.cat : null, o.wanted);
  const enriched = useRows(visible, rows);
  return useMemo<ModelCatalogue>(
    () => ({
      evidence: enriched, scope, reading, failedAt: shownKey === vkey ? failedAt : null,
      retry, pressRetry, retrying, attempt, setup, freshRead, settledSeq: shownKey === vkey ? settledSeq : 0,
      waking: shownKey === vkey && pause !== undefined ? silence : undefined,
    }),
    [shownKey, vkey, enriched, scope, reading, failedAt, retry, pressRetry, retrying, attempt, setup, freshRead, settledSeq, pause, silence],
  );
}
