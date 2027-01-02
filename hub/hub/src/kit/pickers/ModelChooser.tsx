// ModelChooser: the way to a provider, as the window behind the one model list (kit/pick ModelPick) shows it: all providers or the
// one that was pressed, the inline setup step (ProviderSetup) and its attempt, a plan's sign-in, and the trip to the AI page
// (core/handoff) with the caller's draft. The list of models itself is ModelPick's.
//
// Contract:
//   - The caller owns the read (`catalogue`) and the rules, so its final action judges against the evidence shown here.
//     `onChoose` gets inherit, ready, or unknown with consent; never needs setup, gone or ineligible.
//   - A model that was pressed opens the setup step for its provider, the model remembered (intent
//     choose); Set up in the Directory opens it with intent browse. The step's sends go only while the step
//     is the open one and the context it opened in holds (its env.alive()).
//   - Each time the credential step settles (key saved, sign-in done; again after "still needs setup") the chooser opens
//     a new attempt on the catalogue, ending the one before; the step then shows the attempt's result (the
//     settlement table) and stays until the person moves. The attempt is owned by an effect, so StrictMode's replay reopens it.
//     Only `chosen` calls onChoose, and only once the rules accept it against the evidence that settled it ("can't be
//     used here" otherwise). Back (ours or the browser's), a search, another pick, a scope change or unmount ends the
//     attempt: an ended attempt has no effect.
//   - Leaving for the AI page ("Your own endpoint", "Claude Code", "Open the AI page", "Set up on the AI page") is
//     disabled while the caller saves (`leave.blocked`), an open ask's Leave included. It asks first when sections outside the draft are dirty, and
//     again when the trip cannot be stored ("Leaving loses what you typed."). It stores the trip, replaces the current
//     history entry with the origin, shows the target computer in the shell when it is another, then goes.
//   - On the AI page itself (`away`) the same buttons stay in the page: the step ends and `away` gets the destination; no
//     trip is stored and nothing asks.
//   - The Claude plan (`hasClaudePlan`: the caller's reading that the computer's agent lists Claude Code, claudePlan.ts):
//     Anthropic's setup step then offers "Use your Claude plan" beside the key, and its words everywhere say "Claude plan
//     or API key". The plan is set up on the AI page (the connect drawer at Anthropic's plan step), reached like "Set up
//     on the AI page": the trip with its Go back, or `away`. What the way says is decided by the caller's own rules:
//     where they take Claude Code's models (rules.eligible of the Claude Code spec on the evidence shown) the step opens
//     on the plan and leads to its setup; where they do not (a Bot's model, the default model, Explain) it opens on the
//     key, the way that works in that list, and the plan way says where a Claude plan works. Three modes (ProviderSetup
//     PlanWay.use): 'here' (the rules take Claude Code's models); 'helpers' for purpose 'bot' (a Bot's own model takes a
//     key, its helpers can run in Claude Code: the Bot's settings, Helpers); 'elsewhere' for every other purpose (the
//     plan works for chats that Claude Code runs). A caller with no way to the
//     AI page (no `leave`, no `away`) gets the place in words, never a button that cannot go.
//   - `restore` (a trip the page read on load) is consumed once: the trip is removed; a New Bot draft's consent is kept
//     only for an equal scope (gen and boot included) and only when the rules accept it on a read started after the
//     return (that read failing drops it); a trip that set up a
//     provider opens its drill-in and settles a browse attempt there; focus goes to the origin's control, else to the
//     view's heading.
import { agent, alive, capture, chooseComputer, handoff, plan, providers, useCore, type ComputerRow, type Ctx, type Handoff, type HandoffDest, type Target } from '@core';
import { type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, cx } from '../controls/Button';
import { useGo } from '../nav';
import { useDrawer } from '../overlays/Drawer.shared';
import { allowNextNavigation } from '../overlays/shared';
import { useStrings } from '../strings';
import { howOf, midSentence, modelLabel, planEntry, providerLabel, startSentence } from './modelViews';
import { useBackKey, usePickerFocus } from './pickerFocus.web';
import { memberOf, offered, useDevice, type Member, type Memberships } from './Memberships';
import { useClaudePlan } from './claudePlan';
import { PlanSignIn, startPlan, usePlanJob, usePlanView, type PlanScreen } from './PlanSignIn';
import { planSaw, usePlanSeen } from './usePlanSeen';
import { usePlanStep } from './usePlanStep';
import { planFirst, planLacks, planName } from './planName';
import { ProviderDirectory } from './ProviderDirectory';
import { providerFigure, providerTitleMark } from './providerFigure';
import { ProviderHelp, useProviderHead } from './ProviderHead';
import { ProviderSetup, type PlanWay } from './ProviderSetup';
import { Row } from '../layouts/Stack';
import { useWindowHead } from '../overlays/windowHead';
import { Spinner } from '../states/States';
import { scopeKey, type Attempt, type AttemptResult, type ModelCatalogue } from './useModelCatalogue';
import strings from './ModelChooser.strings.en.json';
import s from './ModelChooser.module.css';

type Choice = providers.Choice;
type Api = providers.ProvidersApi;
type OtherWayOrAi = providers.OtherWay | 'ai';

/** A setup that was asked for: the provider, the model it is for (intent choose), or browse. */
interface SetupRequest {
  provider: string;
  spec?: string;
  intent: 'choose' | 'browse';
}

export interface ChooserLeave {
  origin: Handoff['origin'];
  /** The caller's allowlisted draft (never secrets), or null when there is none. */
  draft: () => Handoff['draft'] | null;
  /** Set while the caller's save or create is running or pending: leaving is disabled. */
  blocked?: string | null;
  /** The names of dirty sections the draft does not carry ("Voice", "Helpers"): asked about first. */
  unsaved?: () => string[];
  /** The AI page's href for a trip (pages/ai/links.ts `links.handoff`): the kit knows no page paths. */
  to: (id: string, dest: HandoffDest, provider?: string) => string;
}

export interface ModelChooserProps {
  /** Sign-in options for accounts on this computer. */
  accounts?: Memberships;
  /** The Bot chooser's existing scoped read can distinguish a signed-out account from a missing setup. */
  accountRealm?: string | null;
  /** A plan's model (Claude's) picked while its plan is not signed in: the sign-in stands in the list's place, with a way
   *  back, and the model is chosen once it is ready. `realm`: where the Bot or chat lives; `screen`: draws its terminal.
   *  Absent: the press leads to the plan's setup on the AI page, as before. `use`: 'bot' for a Bot's model (PlanSignIn `use`). */
  planSignIn?: { realm: string; screen?: PlanScreen; tooOld?: boolean; needs?: string; use?: plan.PlanUse };
  /** Without `planSignIn` and `accountRealm`: the realm `catalogue` reads the plans in, so that a sign-in that was just done there
   *  is not asked for again while the read lags behind it (usePlanSeen). */
  planRealm?: string | null;
  /** Terminal only: Escape on a control that does not take it itself, where the chooser is a step of a drawer. On the web the
   *  key bubbles to the caller's own box. */
  onBackKey?: () => void;
  /** Id prefix for every control. */
  id?: string;
  /** Label that identifies this control. */
  label: string;
  /** From useModelCatalogue; null = no computer ("Choose a computer first"). */
  catalogue: ModelCatalogue | null;
  /** The computer the reads go to: its name for words, its row for the shell and the trip. */
  computer: { id: string; name: string; row: ComputerRow } | null;
  /** The held spec; '' = inherit (only with rules.inherit). */
  value: string;
  /** Commit a model choice. */
  onChoose: (c: Choice) => void;
  /** Constraints on which models the caller can use. */
  rules: providers.JudgeRules;
  /** How the caller plans to use the selected model. */
  purpose: providers.Purpose;
  /** Additional ways to connect a model. */
  offer?: { endpoint?: boolean; claude?: boolean };
  /** The computer's agent lists Claude Code, by the caller's own read of it (claudePlan.ts: `planOffered`, or the
   *  `useClaudePlan` read): Anthropic's setup offers "Use your Claude plan" beside the API key. Absent or false: the key alone. */
  hasClaudePlan?: boolean;
  /** Prepare to leave the current selection. */
  leave?: ChooserLeave | null;
  /** On the AI page itself: "Set up on the AI page" and the Other ways stay in the page (no trip, no draft). Used
   *  instead of `leave` when given; the step ends first. */
  away?: (dest: HandoffDest, provider?: string) => void;
  /** Restore a saved model selection. */
  restore?: Handoff | null;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Where it begins: at `provider` ('claude' | 'google': its plan first), for `spec` where a model was pressed (its plan is known by the
   *  model itself); without a provider all of them stand there. `ask`: nobody pressed for it, so the
   *  plan's step waits for its button. `unread`: the host could not read the plan's state, so the step stays until it can. `onReady`: the
   *  plan was signed in to here, so the host reads its state again too. `onEnd`: connected, or gone back. */
  connect: { provider?: string | undefined; spec?: string | undefined; ask?: boolean | undefined; unread?: boolean | undefined; onReady?: () => void; onEnd: () => void };
  /** Test and gallery seams: the provider calls of the setup step, and navigation. */
  api?: (target: Target, ctx: Ctx) => Api;
  /** Navigate to the requested view. */
  go?: (to: string, o?: { replace?: boolean }) => void;
}

/** The open setup step: one per press; `n` is its identity (Back, another pick or a scope change ends it). */
interface Step {
  n: number;
  provider: string;
  spec: string | null;
  intent: 'choose' | 'browse';
  /** The scope it opened in, and the context its sends are bound to. */
  key: string;
  ctx: Ctx;
  /** Credential saves settled so far; each opens its own attempt (0 = the form is still the first one). */
  round: number;
  /** The live attempt of the newest round, once its effect opened it. */
  attempt: Attempt | null;
}

type Ask = { kind: 'unsaved'; sections: string[]; dest: HandoffDest; provider?: string } | { kind: 'lose'; dest: HandoffDest; provider?: string };

const targetOf = (row: ComputerRow): Target => ({ project: { id: String(row.project_id ?? '') }, container: row.server_name !== undefined ? { id: row.id, server_name: row.server_name } : { id: row.id } });

/** Coordinate model selection, provider setup and their pending outcomes. */
export function ModelChooser(p: ModelChooserProps) {
  const t = useStrings(strings);
  // Two of these windows may share a page: each gets its own default id.
  const autoId = useId();
  const base = p.id ?? `mc${autoId.replace(/[^A-Za-z0-9_-]/g, '')}`;
  const navigate = useGo();
  const go = p.go ?? navigate;
  const shell = useCore();
  const cat = p.catalogue;
  const ev = cat?.evidence ?? null;
  const scope = cat?.scope ?? null;
  const key = scopeKey(scope);
  const word = t('mc.provider');
  const catv = ev && ev.catalogue.state === 'ok' ? ev.catalogue.value.cat : null;
  const claudePlan = offered(p.accounts?.claude) || p.hasClaudePlan === true;

  const row = p.computer?.row ?? null;
  const rowKey = row ? `${row.project_id ?? ''}|${row.id}|${row.server_name ?? ''}` : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rowKey is the row's identity
  const target = useMemo(() => (row ? targetOf(row) : null), [rowKey]);

  const report = useClaudePlan(p.accounts ? target : null, p.accountRealm ?? null, { accounts: true });

  const [step, setStep] = useState<Step | null>(null);
  const stepRef = useRef<Step | null>(null);
  stepRef.current = step;
  const steps = useRef(0);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [deviceRetry, setDeviceRetry] = useState(0);
  const stepHeading = useRef<HTMLElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Focus by a control's id (pickerFocus.web.ts: the document on the web, the focus scope in the terminal).
  const pf = usePickerFocus(rootRef);
  // While the drawer around it waits for an answer (a key being saved), Escape is the drawer's: it says to wait.
  const drawer = useDrawer();
  useBackKey(drawer?.busy ? undefined : p.onBackKey);
  const resultFocus = useRef<'heading' | 'choose' | null>(null);

  const api = useMemo(() => (target ? (p.api ?? ((tg: Target, ctx: Ctx) => providers.providersApi(tg, { ctx })))(target, capture(target)) : null), [target, key]); // eslint-disable-line react-hooks/exhaustive-deps -- one Api per computer and scope

  const device = useDevice(api, deviceRetry);

  // The key step's send is in flight or its outcome is unknown (ProviderSetup onLock), for step n: its Back waits, and
  // the step keeps the kind of setup it had when that began, whatever the catalogue says meanwhile.
  const [keyHold, setKeyHold] = useState<{ n: number; how: ReturnType<typeof howOf> } | null>(null);
  const holding = !!step && keyHold?.n === step.n;

  /** End the step and its attempt: no note, no navigation, no choice. */
  const endStep = () => {
    stepRef.current?.attempt?.end();
    stepRef.current = null;
    setStep(null);
    setDecision(null);
  };

  // A scope change ends the step and any ask; unmount ends the step.
  const lastKey = useRef(key);
  useLayoutEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    setQuery('');
    stepRef.current?.attempt?.end();
    stepRef.current = null;
    setStep(null);
    setAsk(null);
  }, [key]);
  useEffect(
    () => () => {
      stepRef.current?.attempt?.end();
      stepRef.current = null;
    },
    [],
  );

  /** The row a step was opened from, for the way back; none for an account's card. */
  const cameFrom = useRef<string | null>(null);
  const openStep = (req: SetupRequest) => {
    if (!target || !scope) return;
    stepRef.current?.attempt?.end();
    setAsk(null);
    cameFrom.current = null;
    const next: Step = { n: ++steps.current, provider: req.provider, spec: req.spec ?? null, intent: req.intent, key, ctx: capture(target), round: 0, attempt: null };
    stepRef.current = next;
    setStep(next);
    // The body is replaced (its opener may be gone): focus goes to the step's heading.
    resultFocus.current = 'heading';
  };

  /** The step's sends go only while it is the open step, its scope is today's and its context holds. */
  const stepAlive = (n: number) => {
    const st = stepRef.current;
    return !!st && st.n === n && st.key === lastKey.current && alive(st.ctx);
  };
  const env = useMemo(() => {
    const n = step?.n;
    return providers.browserEnv(() => n !== undefined && stepAlive(n));
  }, [step?.n]);

  /** A chosen result waits for the rules ("chosen" is a readiness answer only): null = not judged yet. */
  const [decision, setDecision] = useState<{ attempt: number; choice: Extract<Choice, { kind: 'model' }>; ok: boolean | null } | null>(null);
  const lastResult = useRef<{ attempt: number; kind: AttemptResult['kind'] } | null>(null);

  /** The credential step settled: a new round, so a new attempt (the first save, or again after "still needs setup"). */
  const connected = (n: number) => {
    const st = stepRef.current;
    if (!cat || !st || !stepAlive(n)) return;
    if (st.round > 0 && !(st.attempt && lastResult.current?.attempt === st.attempt.id && lastResult.current.kind === 'still_needs')) return;
    const next = { ...st, round: st.round + 1, attempt: null };
    stepRef.current = next;
    setStep(next);
    // The credential form leaves the page: focus goes to the step's heading, the result is announced below it.
    resultFocus.current = 'heading';
  };

  // One attempt per round, owned by this effect: ending the round, the step or the component ends it, and StrictMode's
  // replay (or a reconnecting Activity) opens it again. Passive, so the catalogue hook is connected again first.
  const catRef = useRef(cat);
  catRef.current = cat;
  const roundOf = step?.round ?? 0;
  useEffect(() => {
    const st = stepRef.current;
    const c = catRef.current;
    if (!st || !c || st.round === 0 || st.n !== step?.n || st.round !== roundOf) return;
    const n = st.n;
    const a = c.attempt({
      provider: st.provider,
      ...(st.spec ? { spec: st.spec } : {}),
      intent: st.intent,
      onSettle: (r: AttemptResult) => {
        if (stepRef.current?.n !== n || stepRef.current.attempt?.id !== a.id) return;
        lastResult.current = { attempt: a.id, kind: r.kind };
        if (r.kind === 'chosen') setDecision({ attempt: a.id, choice: r.choice, ok: null });
        resultFocus.current = r.kind === 'ready_now' ? 'choose' : null;
      },
    });
    const withA = { ...st, attempt: a };
    stepRef.current = withA;
    setStep(withA);
    return () => a.end();
  }, [step?.n, roundOf]); // one attempt per step round

  // A chosen result goes to onChoose only when the rules accept it against the evidence that settled it.
  useEffect(() => {
    if (!decision || decision.ok !== null || !ev || !scope) return;
    if (stepRef.current?.attempt?.id !== decision.attempt) return setDecision(null);
    if (ev.seq < decision.choice.seq) return;
    const ok = providers.judge(decision.choice, decision.choice.spec, ev, scope, p.rules).ok;
    setDecision({ ...decision, ok });
    if (ok) p.onChoose(decision.choice);
  }, [decision, ev, scope]); // eslint-disable-line react-hooks/exhaustive-deps -- judged once per chosen result

  const result: AttemptResult | null = step?.attempt && cat?.setup && cat.setup.id === step.attempt.id ? cat.setup.result : null;
  useLayoutEffect(() => {
    const f = resultFocus.current;
    if (!f) return;
    resultFocus.current = null;
    if (f === 'heading') pf.toEl(stepHeading.current);
    else pf.toId(`${base}-setup-choose`);
  });

  /** Connected: the list of models is behind this window. */
  const done = useRef(false);
  const toModels = () => {
    done.current = true;
    endStep();
    p.connect.onEnd();
  };

  // ── leaving for the AI page ─────────────────────────────────────────────────────────────────────

  const leave = p.leave ?? null;
  // "Your own endpoint" is made on the AI page: without a way there its button would do nothing, so it is not offered.
  const stays = leave === null && !p.away;
  const offer = useMemo(() => (stays ? { ...p.offer, endpoint: false } : p.offer), [stays, p.offer]);
  const blocked = !!leave?.blocked;
  /** Go: the origin replaces this history entry (browser Back lands on it), the shell shows the target computer. */
  const depart = (dest: HandoffDest, provider: string | undefined, id: string) => {
    if (!leave) return;
    setAsk(null);
    endStep();
    go(leave.origin.href, { replace: true });
    if (row && shell.target?.container.id !== row.id) chooseComputer(row);
    const to = leave.to(id, dest, provider);
    // The trip is a deliberate leave: the draft is stored and the sections it does not carry were asked about
    // (leave.unsaved), so the open drawer's dirty guard does not ask again.
    allowNextNavigation();
    go(to);
  };
  const store = (dest: HandoffDest, provider: string | undefined): { ok: boolean; id: string } => {
    const id = handoff.newHandoffId();
    if (!leave || !scope || !p.computer) return { ok: false, id };
    const draft = leave.draft();
    const rec: Handoff = {
      v: 1,
      id,
      at: Date.now(),
      scope: { account: scope.account, realm: scope.realm, computer: scope.computer, gen: scope.gen, boot: scope.boot },
      origin: leave.origin,
      target: { computer: p.computer.id, name: p.computer.name },
      dest,
      ...(provider ? { provider } : {}),
      ...(draft ? { draft } : {}),
    };
    return { ok: handoff.writeHandoff(rec), id };
  };
  const tryStore = (dest: HandoffDest, provider: string | undefined) => {
    const w = store(dest, provider);
    if (w.ok) depart(dest, provider, w.id);
    else setAsk({ kind: 'lose', dest, ...(provider ? { provider } : {}) });
  };
  const startLeave = (dest: HandoffDest, provider?: string) => {
    if (p.away) {
      if (blocked || p.isDisabled) return;
      endStep();
      setAsk(null);
      return p.away(dest, provider);
    }
    if (!leave || blocked || p.isDisabled) return;
    const dirty = leave.unsaved?.() ?? [];
    if (dirty.length) return setAsk({ kind: 'unsaved', sections: dirty, dest, ...(provider ? { provider } : {}) });
    tryStore(dest, provider);
  };
  const onOtherWay = (way: OtherWayOrAi) => startLeave(way === 'ai' ? 'connect' : way);

  // ── a plan's model whose plan is not signed in ──────────────────────────────────────────────────

  // The spec picked; its sign-in stands in the list's place until it is ready, and then it is chosen by itself.
  const [planStep, setPlanStep] = useState<string | null>(null);
  // Opened by the account's card: its title is the plan's name, for no model was named.
  const [planPlain, setPlanPlain] = useState(false);
  const planJobOf = (spec: string) => (target && p.planSignIn ? plan.planJob({ target, realm: p.planSignIn.realm }, plan.planModelOf(spec)?.member ?? 'claude') : null);
  const openPlan = (spec: string, plain = false) => {
    if (blocked || p.isDisabled) return;
    cameFrom.current = null;
    endStep();
    setAsk(null);
    setPlanStep(spec);
    setPlanPlain(plain);
    resultFocus.current = 'heading';
    // Signed in here a moment ago, and the read does not know of it yet: that stands, and the step says that its models are read.
    if (p.planSignIn?.tooOld !== true && !p.connect?.ask) startPlan(planJobOf(spec), false, ev ? ev.from ?? ev.at : undefined, p.planSignIn?.use);
  };
  const forBot = p.planSignIn?.use === 'bot';
  const seen = usePlanSeen(ev, target, p.planSignIn?.realm ?? p.accountRealm ?? p.planRealm ?? null, { bot: forBot, ...(cat && planStep === null ? { read: cat.retry } : {}) });
  // The sign-in that stands in the list's place: from the code sent until its models are read, said by that part itself.
  const stepMember = planStep !== null && p.planSignIn ? (plan.planModelOf(planStep)?.member ?? 'claude') : null;
  const stepSaw = stepMember !== null ? planSaw(ev, stepMember, forBot) : null;
  const stepView = usePlanView(usePlanJob(stepMember ?? 'claude', stepMember !== null ? target : null, p.planSignIn?.realm ?? ''), stepSaw);
  const stepNow = usePlanStep({ member: stepMember, view: stepView?.old && forBot ? null : stepView, known: stepSaw?.can === true, models: stepSaw?.can !== true, read: () => { cat?.retry(); p.connect?.onReady?.(); } });
  useEffect(() => setPlanStep(null), [key]);
  // Ready on a read of the computer itself. A model the person pressed is theirs; an account's card names none, so its models are
  // shown and the person picks (as after OpenAI's sign-in): a live list would change the model at once, without a word.
  useEffect(() => {
    if (planStep === null || !ev || !scope || p.connect?.unread) return;
    if (providers.readinessOf(ev, planStep) !== 'ready' || !p.rules.eligible(planStep, ev)) return;
    setPlanStep(null);
    // Pressed by its plain name, because no model of it was named: the list is back, with them.
    if (planPlain || plan.planModelOf(planStep)?.model === '') return toModels();
    p.onChoose({ kind: 'model', spec: planStep, readiness: 'ready', consent: false, scope: ev.scope, seq: ev.seq });
  }, [planStep, ev, scope, p.connect?.unread]); // eslint-disable-line react-hooks/exhaustive-deps -- handed over once, on the evidence that says ready

  // ── where it begins (`connect`) ─────────────────────────────────────────────────────────────────

  const [begun, setBegun] = useState(false);
  const pressedOf = p.connect.spec ? plan.planModelOf(p.connect.spec)?.member : undefined;
  // A plan's model names its plan itself: the list may call its provider by the program that runs it.
  const beginAt = pressedOf ? (pressedOf === 'claude' ? 'claude' : 'google') : p.connect.provider;
  useEffect(() => {
    if (begun || beginAt === undefined || !target || !scope || !ev || ev.catalogue.state === 'loading' || blocked || p.isDisabled) return;
    setBegun(true);
    const spec = p.connect.spec;
    const member: Member | null = beginAt === 'claude' ? 'claude' : beginAt === 'google' ? 'antigravity' : null;
    // A plan's own model, or the plan's tile where these rules take the plan: its sign-in. Every other way is the provider's own setup.
    const own = spec !== undefined && plan.planModelOf(spec) !== null;
    if (member !== null && p.planSignIn && !planLacks(ev, member) && (own || (spec === undefined && p.rules.eligible(plan.planSpec(member, ''), ev)))) return openPlan(own ? spec : planFirst(ev, member, ''), !own);
    openStep({ provider: beginAt === 'claude' ? 'anthropic' : beginAt, ...(spec !== undefined && !own ? { spec, intent: 'choose' as const } : { intent: 'browse' as const }) });
  }, [beginAt, target, scope, ev, blocked, p.isDisabled]); // eslint-disable-line react-hooks/exhaustive-deps -- once, as soon as the computer is read
  /** Back from a step it began at closes the window; from one chosen among all providers, back to those. */
  // What is searched among all providers: still there after Back from one of them.
  const [query, setQuery] = useState('');
  const backTo = (end: () => void) => () => {
    if (beginAt !== undefined) done.current = true;
    end();
    if (beginAt !== undefined) return p.connect.onEnd();
    // To the one that was pressed, else the first there is: never to nothing.
    pf.later(() => { if (!pf.toId(cameFrom.current)) pf.toFirst(rootRef.current, 'button:not([disabled])'); });
  };

  // ── restoring a trip ────────────────────────────────────────────────────────────────────────────

  const restored = useRef<string | null>(null);
  const [pendingConsent, setPendingConsent] = useState<{ id: string; spec: string; scope: providers.Scope; floor: number | null } | null>(null);
  // `floor`: the first read seq taken after the trip was consumed (useModelCatalogue freshRead); null when the catalogue cannot say.
  const restore = p.restore ?? null;
  // The scope a trip waited in: a trip that arrives while the open step's key save is held waits for it, then
  // opens in the held step's own scope only (its key, not this render's: a scope change in the same commit has not ended
  // the step yet). A scope change meanwhile ends the step, and the trip stays unconsumed and its handoff kept.
  const waitedIn = useRef<{ id: string; key: string } | null>(null);
  useEffect(() => {
    if (!restore || restored.current === restore.id) return;
    if (holding && step) {
      if (waitedIn.current?.id !== restore.id) waitedIn.current = { id: restore.id, key: step.key };
      return;
    }
    if (!cat || !scope) return;
    if (waitedIn.current?.id === restore.id && waitedIn.current.key !== key) return;
    restored.current = restore.id;
    handoff.removeHandoff(restore.target.computer);
    const d = restore.draft;
    if (d && d.kind === 'newBot' && d.model.consent && d.model.spec && providers.sameScope(restore.scope, scope)) setPendingConsent({ id: restore.id, spec: d.model.spec, scope, floor: cat.freshRead ? cat.freshRead() : null });
    const pid = restore.result?.provider;
    if (pid) {
      // A set-up provider: a browse attempt, opened by the round effect (round 1, its credential already saved).
      const next: Step = { n: ++steps.current, provider: pid, spec: null, intent: 'browse', key, ctx: capture(target ?? undefined), round: 1, attempt: null };
      stepRef.current = next;
      setStep(next);
    }
    // The origin's control, or its nearest survivor: the step's heading.
    const focus = restore.origin.focus;
    pf.later(() => {
      if (!pf.toId(focus) && !pf.toId(`${base}-setup-h`)) pf.toFirst(rootRef.current, 'button:not([disabled])');
    });
  }, [restore?.id, key, holding]); // eslint-disable-line react-hooks/exhaustive-deps -- consumed once per trip, once its scope is known

  // A kept consent (a New Bot draft) is handed over once, on a read of that same scope started after the trip came back, and
  // only when the rules accept it on that read. Evidence kept from before the trip never
  // judges it; that read failing drops it.
  const consentSettled = cat?.settledSeq ?? 0;
  useEffect(() => {
    if (!pendingConsent || !ev || !scope) return;
    if (!providers.sameScope(pendingConsent.scope, scope) || !providers.sameScope(ev.scope, scope)) return setPendingConsent(null);
    const floor = pendingConsent.floor;
    if (floor === null) return setPendingConsent(null);
    if (consentSettled < floor) return;
    if (ev.seq < floor) return setPendingConsent(null);
    if (ev.catalogue.state === 'loading') return;
    const spec = pendingConsent.spec;
    const ready = ev.catalogue.state === 'ok' && providers.readinessOf(ev, spec) === 'ready';
    const c: Choice = { kind: 'model', spec, readiness: ready ? 'ready' : 'unknown', consent: true, scope: ev.scope, seq: ev.seq };
    setPendingConsent(null);
    if (providers.judge(c, spec, ev, scope, p.rules).ok) p.onChoose(c);
  }, [pendingConsent, ev, scope, consentSettled]); // eslint-disable-line react-hooks/exhaustive-deps -- hands over once

  // Account setup uses the same handoff and unsaved-changes guard as provider setup.
  // The provider's device flow is independent of support for delegated agents on this computer.
  const stateFor = (id: Member): Memberships[Member] => {
    const given = p.accounts?.[id];
    if (!given || given === 'checking' || given === 'unavailable' || p.accounts?.recheck) return given;
    const says = report[id] === 'signedIn' || report[id] === 'signedOut' ? report[id] : given;
    return seen.done[id] && (says === 'signedOut' || says === 'setup') ? 'signedIn' : says;
  };
  // A plan where the caller passes no account of its own: one card, signed in to right here (or on the AI page, where the caller has
  // only that way). Signed in it leads to its models, as OpenAI's does. All three always have a card: a
  // plan that can't be used here leads to the provider's key; where the rules leave its models out (the AI page's
  // default model) the card leads to Google's own place on that page.
  const away = !p.planSignIn;
  const googleAway = !!ev && !!p.away && !p.rules.eligible(plan.planSpec('antigravity', ''), ev);
  const entryOf = (id: Member) => (p.accounts ? null : away ? 'unavailable' as const
    // An agent too old for a Bot on a plan: the card stays, says so and leads to the key.
    : ev ? planEntry(ev, id, id === 'antigravity' && googleAway ? { ...p.rules, eligible: () => true } : p.rules) ?? 'unavailable' as const : scope ? 'checking' as const : null);
  // Signed in here, and the read lags behind that: never "Sign in" again. A press then says that its models are being read.
  const entryNow = (id: Member) => { const e = entryOf(id); return e !== null && e !== 'unavailable' && seen.lags[id] ? (away ? 'checking' as const : 'signedIn' as const) : e; };
  const entries = { claude: entryNow('claude'), antigravity: entryNow('antigravity') };
  const ownCard = (id: Member) => (entries[id] === null || entries[id] === 'unavailable' ? {} : { [id]: {
    away: away || (id === 'antigravity' && googleAway),
    press: () => {
      if (holding || blocked || p.isDisabled) return;
      if (id === 'antigravity' && googleAway) return startLeave('connect', 'google');
      if (entries[id] === 'signedIn' && !seen.lags[id]) return toModels();
      if (away) return startLeave('claude');
      openPlan(planFirst(ev, id, p.value), true);
    },
  } });
  const ownCards = entries.claude !== null || entries.antigravity !== null;
  // Provider models are taken here too, so OpenAI's card stands beside the plans'.
  const withGpt = p.accounts !== undefined || p.accountRealm !== undefined || ownCards;
  // The agent knows the plan but this place doesn't take it: the card says the key alone, not that the agent is old.
  const keyOnly = (id: Member) => !p.planSignIn?.tooOld && entries[id] === 'unavailable' && !planLacks(ev, id);
  const accounts: Memberships | undefined = withGpt || ownCards ? {
    ...p.accounts,
    // Always a card, also before the computer answers: only a list that takes no provider model at all (inheritOnly), or
    // someone's own endpoint that calls itself openai, has none.
    chatgpt: withGpt && !p.accounts?.inheritOnly && !catv?.byId.openai?.custom ? {
      api: scope ? api : null,
      device: api && scope ? device : 'checking',
      onSignIn: () => openStep({ provider: 'openai', intent: 'browse' }),
      onModels: toModels,
      // Its sign-in can't be read: the card still leads to both ways, the sign-in and the key.
      onManage: () => openStep({ provider: 'openai', intent: 'browse' }),
      refresh: () => cat?.retry(),
      retryDevice: () => setDeviceRetry((n) => n + 1),
    } : undefined,
    // A delegated model list alone establishes readiness, not login. Keep the caller's availability gates.
    claude: entries.claude ?? stateFor('claude'),
    antigravity: entries.antigravity ?? stateFor('antigravity'),
    keyOnly: { claude: keyOnly('claude'), antigravity: keyOnly('antigravity') },
    ...(ownCards ? { own: { ...ownCard('claude'), ...ownCard('antigravity') } } : {}),
    // An agent too old for the account still takes the provider's key, where this list takes provider models.
    onKey: p.accounts?.inheritOnly ? undefined : (id) => openStep({ provider: id === 'claude' ? 'anthropic' : 'google', intent: 'browse' }),
    onChoose: p.accounts?.onChoose && ((id) => {
      if (holding || blocked || p.isDisabled) return;
      endStep();
      setAsk(null);
      p.accounts?.onChoose?.(id);
    }),
    onSetup: p.accounts?.onSetup ?? (leave || p.away ? (id) => id === 'claude' ? startLeave('claude') : startLeave('connect', 'google') : undefined),
  } : undefined;

  // ── the step ────────────────────────────────────────────────────────────────────────────────────

  const pLabel = (pid: string) => (catv ? providerLabel(catv, pid, word) : word);
  const mLabel = (spec: string) => modelLabel(catv, spec, t('mc.anyModel'));

  let setupNode: ReactNode = null;
  if (planStep !== null && target && p.planSignIn && !ask) {
    // The plan of the model just picked: its sign-in, in the list's place. The press started it.
    setupNode = (
      <SetupStep base={base} onBack={backTo(() => setPlanStep(null))} heading={stepHeading} title={planPlain ? null : planName(ev, planStep) || null}
        about={{ id: plan.planModelOf(planStep)?.member === 'antigravity' ? 'google' : 'anthropic', label: '', computer: p.computer?.name || t('mc.computer') }}>
        <PlanSignIn
          member={plan.planModelOf(planStep)?.member ?? 'claude'}
          target={target}
          realm={p.planSignIn.realm}
          computer={p.computer?.name || t('mc.computer')}
          tooOld={p.planSignIn.tooOld}
          needs={p.planSignIn.needs}
          use={p.planSignIn.use}
          {...(p.connect?.ask && stepMember === 'claude' && ev?.claude?.state === 'ok' && ev.claude.value.old === true ? { signedIn: 'old' as const } : {})}
          screen={p.planSignIn.screen}
          step={stepNow}
          onReady={() => { cat?.retry(); p.connect.onReady?.(); }}
        />
        {/* The same provider by its key: its own setup takes this step's place. */}
        <span>
          <Button variant="ghost" size="sm" id={`${base}-setup-key`} isDisabled={blocked || !!p.isDisabled} onPress={() => { setPlanStep(null); openStep({ provider: stepMember === 'antigravity' ? 'google' : 'anthropic', intent: 'browse' }); }}>
            {t('mc.account.keyInstead')}
          </Button>
        </span>
      </SetupStep>
    );
  } else if (ask) {
    const text = ask.kind === 'unsaved' ? t('leave.unsaved', { sections: ask.sections.join(', ') }) : t('leave.lose');
    setupNode = (
      <div className={s.consent} role="group" aria-labelledby={`${base}-ask-t`}>
        <p className={s.consentText} id={`${base}-ask-t`}>
          {text}
        </p>
        <AskButtons
          t={t}
          locked={blocked || !!p.isDisabled}
          onStay={() => setAsk(null)}
          onGo={() => {
            // The caller may have started saving since the ask opened: Leave is then off, and goes nowhere.
            if (blocked || p.isDisabled) return;
            if (ask.kind === 'unsaved') tryStore(ask.dest, ask.provider);
            // Nothing stored: the AI page finds no trip under this id and opens plainly.
            else depart(ask.dest, ask.provider, handoff.newHandoffId());
          }}
        />
      </div>
    );
  } else if (step && target && api) {
    const pid = step.provider;
    const member = memberOf(pid);
    const name = pLabel(pid);
    const held = keyHold?.n === step.n ? keyHold : null;
    const how = held ? held.how : pid === 'openai' && device === true && !catv?.byId.openai?.custom
      ? 'chatgpt'
      : catv ? howOf(catv, pid, claudePlan) : 'ai';
    const n = step.n;
    // The Claude plan beside Anthropic's key. 'here' only where the caller's own rules take Claude Code's models on the
    // evidence shown; its setup is the AI page's connect drawer at this provider (the plan step), or words without a way there.
    const plan: PlanWay | undefined =
      how === 'claude'
        ? { use: ev && p.rules.eligible(agent.CLAUDE, ev) ? 'here' : p.purpose === 'bot' ? 'helpers' : 'elsewhere', go: leave || p.away ? () => startLeave('connect', pid) : null, locked: blocked || !!p.isDisabled }
        : undefined;
    const title = step.spec ? t('setup.for', { provider: name, model: midSentence(t, mLabel(step.spec)) }) : null;
    const showForm = step.round === 0 || result?.kind === 'still_needs';
    // A chosen result shows "chosen" only once the rules accepted it; until then it is still being checked.
    const judged = result?.kind === 'chosen' && decision?.attempt === step.attempt?.id ? decision : null;
    const shown: AttemptResult | null = result?.kind === 'chosen' && judged?.ok !== true ? (judged?.ok === false ? { kind: 'not_yet' } : { kind: 'checking' }) : result;
    // Its maker's account can be used here, too. Not where its sign-in has a card of its own: this step is then the key's alone.
    const membership = member && how !== 'endpoint' && accounts && !accounts.own?.[member] && offered(accounts[member]) ? { member, accounts, locked: blocked || !!p.isDisabled } : undefined;
    setupNode = (
      <SetupStep base={base} onBack={backTo(endStep)} locked={!!held} heading={stepHeading} title={title} about={{ id: pid, label: name, computer: p.computer?.name || t('mc.computer'), keyOnly: !plan && !membership }}>
        {step.round > 0 && (
          <StepResult t={t} base={base} result={shown} notUsable={judged?.ok === false} provider={name} model={step.spec ? mLabel(step.spec) : ''} onCheck={() => cat?.retry()} onChoose={toModels} />
        )}
        {showForm &&
          (how === 'ai' ? (
            <>
              <p className={s.note}>{t('setup.onAi', { provider: name })}</p>
              <span>
                <Button variant="secondary" isDisabled={blocked || !!p.isDisabled || (!leave && !p.away)} onPress={() => startLeave('connect', pid)}>
                  {t('setup.onAiGo')}
                </Button>
              </span>
            </>
          ) : (
            <ProviderSetup
              key={`${step.n}:${step.round}`}
              api={api}
              env={env}
              providerId={pid}
              providerLabel={name}
              computer={p.computer?.name}
              at={{ project: target.project.id, computer: target.container.id }}
              device={device === true}
              retryingSetup={step.round > 0}
              signin={how === 'openrouter' || how === 'grok'}
              endpoint={how === 'endpoint'}
              keyNote={providers.keyNote(catv, pid)}
              plan={plan}
              membership={membership}
              onConnected={() => connected(step.n)}
              onBack={backTo(endStep)}
              onLock={(l) => setKeyHold((h) => (l ? (h?.n === n ? h : { n, how }) : h?.n === n ? null : h))}
            />
          ))}
      </SetupStep>
    );
  }

  return (
    <div ref={rootRef} className={s.chooser} role="group" aria-label={p.label} data-chooser="">
      {setupNode ?? (!target ? <p className={s.note}>{t('dir.unavailable')}</p> : (beginAt !== undefined && (!begun || done.current)) || !seen.ev || seen.ev.catalogue.state === 'loading' ? <Spinner /> : (
        <ProviderDirectory find={{ query: { value: query, onChange: setQuery } }} evidence={seen.ev} purpose={p.purpose} verb="connect" computer={p.computer?.name} {...(accounts ? { accounts: { ...accounts, keys: {} } } : {})}
          offer={offer} hasClaudePlan={claudePlan} locked={blocked || !!p.isDisabled || holding} idBase={`${base}-dir`} onSetup={(provider, from) => { openStep({ provider, intent: 'browse' }); cameFrom.current = from; }} onOtherWay={onOtherWay} />
      ))}
    </div>
  );
}

/** The frame of a step that stands in the list's place (a provider's setup, a plan's sign-in): Back, its title, the step. */
function SetupStep({ base, onBack, locked = false, heading, title, about, children }: {
  base: string; onBack: () => void; locked?: boolean; /** Where the keyboard goes when it opens. */ heading: RefObject<HTMLElement | null>; /** What it is for, where that is one model: the head's line. */ title: string | null;
  about: { id: string; label: string; computer: string; /** No account of its maker can be used here: nothing is said of one. */ keyOnly?: boolean }; children: ReactNode;
}) {
  const t = useStrings(strings);
  const head = useProviderHead(about.id, about.label);
  const help = about.keyOnly ? null : <ProviderHelp id={about.id} computer={about.computer} />;
  const taken = useWindowHead([about.id, about.computer, head.name, about.keyOnly].join('\n'), {
    title: head.title, why: title ?? head.why, figure: providerFigure(about.id, head.name), mark: providerTitleMark(about.id, head.name), actions: help,
    onBack, backLabel: t('setup.back'), locked,
  });
  // The window's head says it: the step has no second heading, and takes the keyboard itself.
  if (taken) return <section id={`${base}-setup-h`} ref={heading} tabIndex={-1} className={cx(s.step, s.stepTaken)} aria-label={title ?? head.title}>{children}</section>;
  return (
    <section className={s.step} aria-labelledby={`${base}-setup-h`}>
      <Button variant="ghost" size="sm" icon="arrow-left" className={s.back} id={`${base}-setup-back`} isDisabled={locked} onPress={onBack}>
        {t('setup.back')}
      </Button>
      <Row wrap>
        <h4 id={`${base}-setup-h`} ref={heading as RefObject<HTMLHeadingElement | null>} tabIndex={-1} className={s.title}>
          {title ?? head.title}
        </h4>
        {help}
      </Row>
      {children}
    </section>
  );
}

function StepResult({
  t,
  base,
  result,
  notUsable,
  provider,
  model,
  onCheck,
  onChoose,
}: {
  t: ReturnType<typeof useStrings<typeof strings>>;
  base: string;
  result: AttemptResult | null;
  /** Ready, but the rules refuse it here (an Explain caller and no output cap): Choose a model, nothing chosen. */
  notUsable: boolean;
  provider: string;
  model: string;
  onCheck: () => void;
  onChoose: () => void;
}) {
  const k = result?.kind ?? 'checking';
  const text =
    k === 'checking'
      ? t('setup.checking', { provider })
      : k === 'read_failed' || k === 'unconfirmed'
        ? t('setup.unconfirmed')
        : k === 'still_needs'
          ? t('setup.stillNeeds', { provider })
          : k === 'chosen'
            ? t('setup.chosen', { model: startSentence(t, model) })
            : k === 'not_yet'
              ? notUsable
                ? t('setup.notUsable', { model: startSentence(t, model) })
                : t('setup.notYet', { provider, model: midSentence(t, model) })
              : k === 'ready_now'
                ? t('setup.readyNow', { provider })
                : t('setup.noneReady', { provider });
  const check = k === 'read_failed' || k === 'unconfirmed' || (k === 'not_yet' && !notUsable) || k === 'none_ready';
  const choose = k === 'unconfirmed' || k === 'not_yet' || k === 'ready_now';
  return (
    <>
      <p className={s.note} role="status" /* reason: the attempt's result, announced once it settles */>
        {text}
      </p>
      {(check || choose) && (
        <ul className={s.actions}>
          {choose && (
            <li>
              <Button variant={k === 'ready_now' ? 'primary' : 'secondary'} size="sm" id={`${base}-setup-choose`} onPress={onChoose}>
                {t('setup.chooseModel')}
              </Button>
            </li>
          )}
          {check && (
            <li>
              <Button variant="secondary" size="sm" onPress={onCheck}>
                {t('setup.checkAgain')}
              </Button>
            </li>
          )}
        </ul>
      )}
    </>
  );
}

function AskButtons({ t, locked, onStay, onGo }: { t: ReturnType<typeof useStrings<typeof strings>>; locked: boolean; onStay: () => void; onGo: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const pf = usePickerFocus();
  // Focus moves to Stay, the choice that loses nothing.
  useLayoutEffect(() => {
    pf.toFirst(ref.current, 'button');
  }, [pf]);
  return (
    <>
      <span ref={ref}>
        <Button variant="secondary" size="sm" onPress={onStay}>
          {t('leave.stay')}
        </Button>
      </span>
      <Button variant="ghost" size="sm" isDisabled={locked} onPress={onGo}>
        {t('leave.go')}
      </Button>
    </>
  );
}
