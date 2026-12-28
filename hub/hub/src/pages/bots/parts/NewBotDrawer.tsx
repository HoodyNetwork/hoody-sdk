// New Bot, read top to bottom: where it runs (a computer, started on the one the top bar shows when it can host a Bot),
// what it is called (a suggestion you can re-roll), what it may do, how you reach it and which model answers.
// The steps run in order (Bot, link, first key); an unknown outcome is read back, never re-sent
// blindly, and the step header says exactly where it stopped.
// What answers is ONE list of models (kit ModelRows): Hoody Free, the models of the person's own plans by their own names
// ("Claude Opus 5.6"), one row each for Claude, Gemini and ChatGPT where they are not connected yet, and "More models", which
// swaps the drawer's body for the one picker on the chosen computer (a sub-flow with Back; a pick returns to the form).
// Pressing a row chooses it, and what it still needs stands right under it: a plan's sign-in (kit PlanSignIn), the ChatGPT
// sign-in or the field for a key (kit RowSetup). Nothing leaves the form, and nothing else is asked. How a plan's model
// reaches the agent (backend, delegated agent, model id) is core's plan.leadOfSpec, never built here.
// It starts on an explicit Hoody Free. Create judges an ordinary model against the newest evidence for that computer first;
// not ok: the list says why (with Use it anyway when only consent is missing), focus goes there, and nothing is created.
// One step, one main button: while a row's own step is open that step has it, and the footer's is quiet and says what it does
// ("Create when signed in": the Bot is created by that same press once the row can answer). No Bot is made that cannot answer:
// who wants it now picks Hoody Free, and changes the model later. The model that writes titles beside a plan's is Hoody Free:
// nobody is asked, and nothing about it holds Create. A computer change voids consent.
// A press while that computer's models are still being read waits for the read (Create shows it is busy, the Model row
// says what it waits on) and goes on by itself once the read settles, with exactly what was pressed. A read that failed
// says so at the Model row, with Try again (which waits the same way) and Use it anyway.
// A trip to the AI page carries the typed draft; its return seeds the fields and reopens the chooser, which takes the trip.
import { capture, computersPage, handoff, hostEnv, onBump, plan, providers, realmLabel, suggestName, useCore } from '@core';
import { FreePlanAvailability, Band, Beside, ComputerPicker, ConfirmDialog, Drawer, FormSection, IconButton, ModelPickPanel, ModelRows, NavGuard, OutcomeBanner, PanelHint, PickerField, PlanSignIn, PropagatingNote, Row, RowNote, RowSetup, SecretField, SettingGroup, SettingSwitch, Spinner, Stack, TextButton, TextField, Track, TrackStep, followPageLink, formRows, levelRefusal, modelLevels, modelName as nameOfModel, planPick, planSettled, startPlan, useComputerChoice, useDrawer, useGo, usePageLink, usePlanJob, usePlanNaming, usePlanSeen, usePlanStep, usePlanView, usePlanWait, useServerStep, useShellData, useStrings, type ThinkingLevel, type TrackState } from '@kit';
import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { links as aiLinks } from '../../ai/links';
import { useNewComputer } from '../../computers/links';
import { PlanScreen } from '../../board/links';
import { createdBotOf, heldAttempt, newBotRealm, useBotEffortCap, useCreateBot, useKeyAccessCap, useLeadCap, type BotRow, type Computer, type LinkOffer, type ModelRow, type NewBotResult, type RealmInfo } from '../data';
import { links } from '../links';
import { DEFAULT_MODEL, botIdFromName, canHostBot, isCombined, leadRefusalKey, nameProblem, previewUrl, startComputer, workersRefusalKey } from '../logic';
import { labelOf, specOf, useBotChooser, useReturnTrip, whyText } from '../model-adapters';
import { OrPickReady } from '../ready/Ways';
import { instructionsProblem } from '../textRules';
import strings from '../strings.en.json';
import { useAnotherName, type RenewOffer } from './anotherName';
import { allowConfirmLines } from './AutoApprove';
import { DrawerFooter } from './Bits';
import { botComputerChoice } from './computerRow';
import { KeyShare, issueKey } from './KeyShare';
import { MadeAccess } from './link/KeyAccess';
import { HelperFollow, HelpersUnset } from './HelperFollow';
import { LinkReady } from './LinkReady';
import { ModelSettings, type PlanPick } from './ModelSettings';
import { RunsOnCapFailed } from './RunsOn';
import { useAloneLogin, WorkAlone } from './WorkAlone';
import { Preview } from './newbot/Preview';
import styles from './newbot/newbot.module.css';
import s from './pane.module.css';

type Choice = providers.Choice;
/** The kept form of a sign-in that is on: a stored trip that never left (core/handoff.ts). */
const KEPT = 'claude' as const;
/** Why the last Create did not go: the judge's reason, or `lost` (a read of the computer's models ended with no answer the
 *  drawer could use, so nothing is known yet: Try again reads again). */
type Why = Extract<providers.Verdict, { ok: false }>['why'] | 'lost';

interface Props {
  open: boolean;
  onClose: () => void;
  computers: readonly Computer[];
  /** The computers are being read for the first time: the chosen one's address is on its way, so its models are too. */
  computersLoading?: boolean;
  /** The realms the page knows, used for computer chips and the destination. */
  realms?: readonly RealmInfo[];
  bots: readonly BotRow[];
  models: readonly ModelRow[];
  offer: LinkOffer | undefined;
  /** Reads the offer again, for another address; without it the link's switch has no button for one. */
  renewOffer?: RenewOffer;
  initialComputer?: string;
  /** The computer the top bar shows: the drawer starts on it when it can host a Bot, and says why when it cannot. */
  currentComputer?: string;
  onOpenBot: (key: string, giveLink: boolean) => void;
}

type StepState = 'todo' | 'done' | 'unknown' | 'failed';
type Result = NewBotResult['state'];

/** Where each step stands after a run that stopped at `state`. */
function stepStates(state: Result, withLink: boolean): [StepState, StepState, StepState] {
  const link: StepState = withLink ? 'done' : 'todo';
  switch (state) {
    case 'done':
      return ['done', link, link];
    case 'runsignored':
      return ['done', 'todo', 'todo'];
    case 'botunknown':
    case 'stale':
      return ['unknown', 'todo', 'todo'];
    case 'linkmaybe':
      return ['done', 'unknown', 'todo'];
    case 'nolink':
      return ['done', 'failed', 'todo'];
    case 'nokey':
    case 'keylocked':
      return ['done', 'done', 'failed'];
    case 'keyunknown':
      return ['done', 'done', 'unknown'];
    case 'keylost':
      return ['done', 'done', 'unknown'];
    case 'nametaken':
    case 'exists':
      return ['done', 'done', 'failed'];
  }
}

/** The kit Track's state of a step: a failed step needs the person (the stop says why), a step still to come is later, and
 *  while the create runs the first step not done waits on its answer. */
const trackState = (st: StepState, waiting: boolean): TrackState => (st === 'failed' ? 'now' : st === 'todo' ? (waiting ? 'wait' : 'later') : st);

/** The steps as a kit Track, rows only (no step opens a body here); shown once creation runs, never over the empty form.
 *  Only the steps the create was sent with: a link and key the person left out are not steps of this create (a Track row would
 *  read "to do" for them). */
function StepHeader({ states, withLink, running }: { states: readonly StepState[]; withLink: boolean; running: boolean }) {
  const t = useStrings(strings);
  const ids = ['bot', 'link', 'key'] as const;
  const names = [t('newBot.step.bot'), t('newBot.step.link'), t('newBot.step.key')];
  const firstOpen = states.findIndex((x) => x === 'todo');
  return (
    <Track label={t('newBot.steps')} open={null}>
      {ids.map((id, i) => {
        const st = states[i] ?? 'todo';
        if (i > 0 && !withLink && st === 'todo') return null;
        return <TrackStep key={id} id={id} state={trackState(st, running && i === firstOpen)} {...(st === 'failed' ? { tone: 'danger' as const } : {})} name={names[i] ?? ''} />;
      })}
    </Track>
  );
}

/** After the body the press swapped in is drawn: a web page's next frame. A terminal has no frames (asking for one is a
 *  TERM_GLOBAL trap in a press): a timer of its own, which runs after the commit all the same. */
const nextFrame = (run: () => void): void => {
  if (hostEnv().browserPage === true) requestAnimationFrame(run);
  else setTimeout(run, 0);
};

/** The place of the model chooser in the drawer. Escape in it is the chooser's Back, never the drawer's close. React order:
 *  the chooser's own Escapes (clearing its search, leaving a consent bar, a popover of its own) run first and stop it; what
 *  reaches here goes back to the form. While the drawer waits for an answer (a key being saved) nothing goes back, and the
 *  drawer itself says to wait. In the terminal the chooser does the same (ModelChooser `onBackKey`). */
function ChooserBox({ boxRef, onBack, children }: { boxRef: RefObject<HTMLDivElement | null>; onBack: () => void; children: ReactNode }) {
  const drawer = useDrawer();
  const keys = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.nativeEvent.isComposing || drawer?.busy) return;
    e.preventDefault();
    e.stopPropagation();
    onBack();
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape from anything in the chooser is its Back; the chooser's own controls stay the interactive elements
    <div ref={boxRef} tabIndex={-1} onKeyDown={keys}>{children}</div>
  );
}

export function NewBotDrawer({ open, onClose, computers, computersLoading = false, realms = [], bots, models, offer, renewOffer, initialComputer, currentComputer, onOpenBot }: Props) {
  const t = useStrings(strings);
  const another = useAnotherName(offer, renewOffer);
  const running = useMemo(() => computers.filter(canHostBot), [computers]);
  const coreRealm = useCore().realm;
  const allRealms = coreRealm === 'all';
  // The kit ComputerPicker rows: name, place (city · server, public), realm,
  // state, colour; the page's own flag wins (the list gives it already made).
  const choice = useComputerChoice();
  const pickRows = running.map((c) => {
    // On a scoped create, don't present an unrelated membership as the Bot's destination.
    const realm = realms.find((r) => (allRealms || r.id === coreRealm) && c.realmIds?.includes(r.id));
    return botComputerChoice(choice, c, realm ? { realm: { name: realm.name } } : undefined);
  });
  // The page lists the realm's first 100 computers and their Bots (data.ts useComputers): with more of them the chooser says
  // that it can search only those. The same read as the top bar's, no request of its own.
  const onePage = computersPage.use(undefined, { enabled: open });
  const [computer, setComputer] = useState<string | undefined>(undefined);
  // The create of the computer the drawer is on (its own lock and outcome): another computer's create that may have gone
  // through never shows here, never holds this Create, and is never freed from here.
  const create = useCreateBot(computer);
  // From the press of Create until its run settles. create.running reads true only once core's lock runs the send, after
  // the press's digests are taken (core/locked.ts), so for that first moment the press itself holds Create and the
  // picker: a second press there, or another computer picked there, would draw the first answer (the key shown once) in
  // a slot not on screen.
  const [pressed, setPressed] = useState(false);
  // The person chose (or a trip back brought) the computer: the start rule never moves it again in this opening.
  const chosen = useRef(false);
  // The model chooser is the drawer's body (a sub-flow with Back) while the person changes the model.
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState('');
  // The name as offered (the suggestion, a re-roll, or the one a trip back brought): a name that differs was typed, and
  // typed input makes every close of the form ask first.
  const [offered, setOffered] = useState('');
  // Said beside the computer, before the send: with All realms selected the new Bot is a Global Bot (createBotFlow). A token
  // session pinned to All realms has no realm menu, so its line names the key instead; it cannot give a Global Bot a link
  // (core refuses that create unsent in any token session), so the link switch is off there and says why.
  const tokenAll = allRealms && capture().page?.kind === 'token';
  const realm = realmLabel(coreRealm);
  const realmName = realm.kind === 'alias' ? realm.text : realms.find((r) => r.id === coreRealm)?.name;
  const realmLine = tokenAll ? t('newBot.realmTokenAll')
    : allRealms ? t('newbot.global')
    : coreRealm === 'global' ? t('newbot.globalSelected')
    : realmName && realmName !== coreRealm ? t('newbot.realm', { realm: realmName })
    : t('newbot.selectedRealm');
  // The model that answers ('' = the Agent's default; a plan's model by its own spec) and the choice that put it there
  // (null = the starting Hoody Free, not picked).
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [held, setHeld] = useState<Choice | null>(null);
  // The model was picked by its own name (or as the plan's own choice): it goes by that name on another computer too.
  const [named, setNamed] = useState(false);
  // Why the last Create did not go: shown at the Model field until the person acts on it.
  const [why, setWhy] = useState<Why | null>(null);
  // A Create pressed while the computer's models were not read yet: it waits for a read that settles at `seq` or later
  // (the catalogue's settledSeq), then goes on by itself, but only with the form as it was pressed (`form`).
  const [waitFor, setWaitFor] = useState<{ form: string; seq: number } | null>(null);
  // Create pressed while the chosen row could not answer yet: it is connected first, and the Bot is created once it can, but
  // only with the form as it was pressed.
  const [signFor, setSignFor] = useState<string | null>(null);
  // The row pressed in this opening (a sign-in starts on a press, never because a form came back), and whether a key of its
  // own is on its way: the row and the computer then stay.
  const [pressedRow, setPressedRow] = useState<string | null>(null);
  const [keyLocked, setKeyLocked] = useState(false);
  const [link, setLink] = useState(false);
  // The link choice the create was sent with: the steps and the result read it, never the switch as it is now.
  const [sentLink, setSentLink] = useState(false);
  // A Bot whose Create got no answer and that a later read found, asked for with a link: its link and key may be missing.
  const [found, setFound] = useState<NewBotResult | null>(null);
  // The computer and the link's name the create was sent with.
  const [sentTo, setSentTo] = useState<{ computer: string; label: string } | null>(null);
  // A new Bot starts with Auto-approve On; it is part of the create, so the choice is made before anything exists.
  const [yolo, setYolo] = useState(true);
  // Turning it back On after the person turned it Off names the effect first (the default itself asks nothing).
  const [askYolo, setAskYolo] = useState(false);
  // What the helpers run on: the Bot's own model (the checkbox, on by default: nothing is sent for them), or the model picked
  // for them. A combined model cannot run helpers, so theirs is always picked then.
  const [follow, setFollow] = useState(true);
  const [helperModel, setHelperModel] = useState(DEFAULT_MODEL);
  // How hard each of the two thinks, as chosen; what counts is that level where the model has it (`level`, `helperLevel`).
  const [wantLevel, setWantLevel] = useState<ThinkingLevel>('');
  const [wantHelperLevel, setWantHelperLevel] = useState<ThinkingLevel>('');
  const [helperWaits, setHelperWaits] = useState(false);
  // The helpers' row pressed is a plain name: a model of it is picked once it is connected.
  const [helperPlan, setHelperPlan] = useState<PlanPick | null>(null);
  const helpersRef = useRef<HTMLDivElement>(null);
  // Allow everything is on from the start and mostly out of sight at the form's end, while Create Bot always shows: the footer says so. In
  // a browser its line leads to the switch, the first one of the form's access group.
  const toAllowSwitch = () => nextFrame(() => {
    const group = [...(modelRef.current?.closest('[role="dialog"]')?.querySelectorAll('[role="group"]') ?? [])].find((g) => g.getAttribute('aria-label') === t('newBot.g.access'));
    const input = group?.querySelector<HTMLElement>('[role="switch"]');
    input?.focus({ preventScroll: true });
    group?.scrollIntoView?.({ block: 'nearest' });
  });
  const combined = isCombined(model);
  const ownHelpers = !follow || combined;
  const [instructions, setInstructions] = useState('');
  // What the picked model means for the Bot (core's one mapping): an ordinary model is the body it always was.
  const lead = plan.leadOfSpec(model);
  const planMember = plan.planModelOf(model)?.member ?? null;
  // What the Bot's agent would refuse in the instructions (too long, a control or invisible character): said at the field,
  // and Create waits on it.
  const textProblem = instructionsProblem(instructions);
  // What the person typed. It makes the drawer dirty on the form only, never in the chooser: a trip to the AI page leaves
  // from the chooser and carries the typed draft (leave.draft), and the Drawer's leave guard cannot tell a trip from any
  // other leave (a dirty drawer stops the trip's navigation on "Discard changes?"). A close asked from the chooser goes
  // back to the form first, so typed input is never dropped without that ask.
  const typed = instructions !== '' || name !== offered;
  const modelNames = { free: providers.FREE_NAME, any: t('model.anyName') };
  // The realm the new Bot goes in (All realms: Global): a plan's models are read there, and the plan is signed in there.
  const into = newBotRealm(coreRealm) ?? coreRealm;
  const mc = useBotChooser(open ? computer : undefined, computers, models, planMember ? DEFAULT_MODEL : model, modelNames, null, into);
  const { cap: leadCap, retry: leadCapRetry } = useLeadCap(open ? computer : undefined);
  // The plan's one sign-in on this computer, and whether the plan can answer: the newest read says so, or the sign-in was done
  // here (a read that does not know of it yet takes nothing back).
  const job = usePlanJob(planMember ?? 'claude', planMember ? mc.target : null, into);
  const evNow = mc.catalogue.evidence;
  // The Bot's own level only where the computer's agent has that setting (capability bot_effort).
  const levelOwn = useBotEffortCap(open ? computer : undefined);
  const levels = levelOwn ? modelLevels(evNow, model) : [];
  const level = levels.find((l) => l === wantLevel);
  const helperLevels = modelLevels(evNow, helperModel);
  const helperLevel = helperLevels.find((l) => l === wantHelperLevel);
  const planSays = planMember !== null && evNow !== null ? providers.readinessOf(evNow, model) : null;
  // Claude Code there is too old for a Bot: the same press updates it, and nothing is made before that.
  const claudeOld = planMember === 'claude' && evNow?.claude?.state === 'ok' && evNow.claude.value.old === true;
  const jobView = usePlanView(job, evNow !== null && planSays !== null ? { from: evNow.from ?? evNow.at, can: planSays === 'ready' ? true : planSays === 'needs_key' ? false : null, old: claudeOld } : null);
  const signedHere = planMember !== null && jobView?.at === 'done' && !jobView.old;
  const planReady = planMember !== null && evNow !== null && (signedHere || planSays === 'ready');
  // Said by the computer, or by a sign-in that is on: the plan cannot answer yet.
  const planWaits = planMember !== null && !planReady && !signedHere && (planSays === 'needs_key' || jobView?.at === 'link' || (jobView?.at === 'working' && jobView.doing !== 'check'));
  // The computer's agent cannot run a Bot on a plan at all: said under the row, nothing is started.
  const planTooOld = planMember !== null && leadCap === false;
  // The list: the models of the person's plans beside Hoody Free, from the same read the picker shows. A read that is out keeps
  // placeholders; one that failed keeps the rows it can still offer.
  // An agent too old to run a Bot on a plan offers none of its models (one chosen before stays, and says what is wrong).
  // A plan that was signed in to here a moment ago never reads "Sign in" beside another model either (usePlanSeen).
  const seen = usePlanSeen(evNow, mc.target, into, { bot: true });
  const rowsFor = (chosen: string) => formRows(seen.ev, { chosen, word: t('model.anyName'), free: modelNames.free, plans: leadCap !== false, saved: held !== null || named });
  const listed = rowsFor(model);
  // The chosen row is a provider's that is not connected yet: what connects it, under it.
  const connect = planMember ? undefined : listed.find((r) => r.spec === model)?.connect;
  // Pressed by its plain name ("ChatGPT", a provider by its key): once it is connected its models stand in the list and Create waits
  // for the person's pick, as for a plan (`toPick` below).
  const [provider, setProvider] = useState<{ name: string; say: 'pick' | 'pickKey' } | null>(null);
  const settingUp = connect?.any === true ? listed.find((r) => r.spec === model)?.label ?? null : null;
  const byKey = connect?.how === 'key';
  useEffect(() => { if (settingUp !== null) setProvider({ name: settingUp, say: byKey ? 'pickKey' : 'pick' }); }, [settingUp, byKey]);
  const providerIn = !planMember && provider !== null && connect === undefined && evNow?.catalogue.state === 'ok' ? provider : null;
  // A row pressed before the computer was read (ModelRows `onEarly`): `model` is not what the person pressed last, so nothing is made
  // with it, and a Create that waited for the read ends.
  const [early, setEarly] = useState<string | null>(null);
  const onEarly = (rowName: string | null) => {
    setEarly(rowName);
    if (rowName === null) return;
    setWaitFor(null);
    setSignFor(null);
    setWhy(null);
  };
  const rows = [
    ...(providerIn ? rowsFor('') : listed),
    ...(model === '' ? [{ spec: '', label: t('newBot.model.inherit'), icon: 'ai' as const, mark: 'none' as const, state: 'ready' as const }] : []),
  ];
  // Chosen under a plain name while the agent named no model yet. Not where the person picked the plan's own choice in
  // "More models" (`held`). A family's name ("opus") becomes the model it names now; the plan alone ("Claude", `alone`) becomes the
  // plan's first choice (core planStart) as soon as its models are named (`toPick`), so that Create is free: the others stand beside it.
  const plain = held === null && plan.planStandIn(model);
  const alone = plain && plan.planModelOf(model)?.model === '';
  // A plan that names no model is read again for a while (usePlanNaming); pressed again after that, it is the plan's own choice.
  const [ownChoice, setOwnChoice] = useState<string | null>(null);
  const planNaming = usePlanNaming(mc.catalogue, alone && ownChoice !== model ? model : null, planSays === 'ready');
  const toPick = planNaming === 'named';
  const planBest = (alone ? toPick : planReady && plain) ? planSettled(evNow, model) : null;
  // No model of the plan stands selected yet: nothing is made, whatever the computer says of the plan, or could not say.
  const unpicked = alone && ownChoice !== model;
  // From the code sent until the models stand there: said once, by the sign-in under the row.
  const planStep = usePlanStep({
    member: open ? planMember : null, view: jobView, known: planSays === 'ready',
    models: unpicked ? !toPick && planNaming !== 'none' : plain && !alone && planSays !== 'ready', read: mc.catalogue.retry,
  });
  const planGoes = planStep?.at === 'updating' || planStep?.at === 'signing' || planStep?.at === 'models' || planStep?.at === 'slow';
  // What the grey button waits for.
  const planWait = usePlanWait(planGoes ? planStep : null);
  const planWord = planMember ? plan.planModelName(plan.planSpec(planMember, '')) : '';
  const modelRef = useRef<HTMLDivElement>(null);
  const chooserRef = useRef<HTMLDivElement>(null);
  const aiPage = usePageLink('ai');
  // A trip back from the AI page for this drawer's computer: its draft seeds the fields once.
  const restore = useReturnTrip(open ? initialComputer : undefined, 'newBot');
  // The trip the chooser has had: the chooser unmounts on Back, so it would take the same trip (and its consent) again on
  // every Change. Once the chooser closes after a trip, the trip is not passed again.
  const [tripTaken, setTripTaken] = useState<string | null>(null);
  const trip = restore?.draft?.kind === 'newBot' && restore.dest !== KEPT && restore.id !== tripTaken ? restore : null;

  const offerName = (n: string) => {
    setName(n);
    setOffered(n);
  };
  // The Bot ids a new Bot on `c` cannot take. A Bot id is unique per computer and realm (the agent makes "ops" in two
  // realms of one computer): only the Bots of the realm the new one goes in (All realms: Global, newBotRealm) take a name.
  const takenOn = (c: string | undefined): string[] => {
    const into = newBotRealm(coreRealm) ?? coreRealm;
    return bots.filter((b) => b.computerId === c && b.realm === into).map((b) => b.id);
  };
  // The last name this form suggested itself (never a typed or a trip's name): only that one is swapped when it turns out
  // taken (the Bots list arrived after the drawer opened, or the computer changed).
  const suggested = useRef('');
  // Core's suggestName (crypto, as the Computers drawer): a few draws for one the computer and realm do not hold yet; none
  // free (or no secure random source) leaves the field empty for a typed name, never a name the form would refuse.
  const suggest = (c: string | undefined) => {
    const taken = new Set(takenOn(c));
    let n = suggestName();
    for (let i = 0; i < 8 && n !== '' && taken.has(botIdFromName(n)); i++) n = suggestName();
    if (taken.has(botIdFromName(n))) n = '';
    suggested.current = n;
    offerName(n);
  };
  const reroll = () => suggest(computer);
  // The form was filled at this opening. A trip that goes away because the address follows the computer chosen here (a sign-in, below)
  // empties nothing that is typed, nor does a form kept earlier that is found there; a link that names another computer starts a fresh form.
  const seeded = useRef(false);
  /** The computer the address named when the form was filled. */
  const seededAt = useRef<string | undefined>(undefined);
  useEffect(() => {
    // Closed from the chooser: the next opening starts on the form, so its first render never asks the chooser's reads
    // (Claude Code's, per realm) of the computer the last opening left.
    if (!open) {
      setPicking(false);
      setWaitFor(null);
      setSignFor(null);
      seeded.current = false;
      return;
    }
    // Found only because the address followed, an earlier form replaces nothing at all: a switch or a model is no typed text. Then the
    // chooser does not get it either: its model and consent belong to the form that was not taken.
    if (seeded.current && (!restore || typed || seededAt.current !== initialComputer) && initialComputer === computer) {
      if (restore) setTripTaken(restore.id);
      return;
    }
    seeded.current = true;
    seededAt.current = initialComputer;
    // A trip back seeds what was typed (never its consent: the chooser hands that back only for the same scope).
    const d = restore?.draft?.kind === 'newBot' ? restore.draft : null;
    chosen.current = d !== null;
    const onComputer = d ? d.computer : startComputer(computers, initialComputer, currentComputer).id;
    setComputer(onComputer);
    // A trip back left from the picker: it opens again and takes the trip (its consent, the provider set up there). A form kept
    // while its sign-in was on (KEPT, the page was dropped meanwhile) stands there as it was left.
    setPicking(d !== null && restore?.dest !== KEPT);
    if (d) {
      suggested.current = '';
      offerName(d.name);
    } else suggest(onComputer);
    setModel(d ? d.model.spec : DEFAULT_MODEL);
    setHeld(null);
    setWhy(null);
    setWaitFor(null);
    setLink(d !== null && !tokenAll && d.link);
    // A permission the person switched off never comes back on by itself.
    setYolo(d?.yolo !== false);
    setFollow(d?.follow ?? d?.helpers === undefined);
    setHelperModel(d?.helpers ?? DEFAULT_MODEL);
    setWantLevel(d?.level ?? '');
    setWantHelperLevel(d?.helpersLevel ?? '');
    setAskYolo(false);
    setInstructions(d ? d.instructions : '');
    setSignFor(null);
    setPressedRow(null);
    setProvider(null);
    setOwnChoice(null);
    setNamed(false);
    another.drop();
    setFound(null);
    create.reset();
    // Re-initialise only when the drawer opens, or when a trip back arrives for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, restore?.id]);
  // Each computer's create keeps its own outcome: the computer the drawer is on starts clean at every opening and at every
  // change of computer, so an earlier opening's banner never shows again. A running create keeps running; reset never frees
  // a create that may have gone through.
  useEffect(() => {
    if (open && !create.running) create.reset();
    // Only when the drawer opens or its computer changes (the create follows the computer).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, computer]);
  // The start rule again once the computers are read (the drawer may open before the list arrives), until the person chooses.
  const start = startComputer(computers, initialComputer, currentComputer);
  useEffect(() => {
    if (open && !chosen.current && computer === undefined && start.id !== undefined) setComputer(start.id);
  }, [open, computer, start.id]);
  // Consent belongs to the computer: another computer voids it at once, and the old reason with it.
  const pickComputer = (id: string | undefined) => {
    chosen.current = true;
    if (id === computer) return;
    if (pressed) return;
    setComputer(id);
    setHeld((c) => (c?.kind === 'model' ? null : c));
    setWhy(null);
    // The model stays the person's choice on the new computer: its own read says what it needs there.
    setSignFor(null);
    setPressedRow(null);
    setOwnChoice(null);
    // The plan's own choice was this computer's; a model picked by its name stays picked.
    if (plan.planModelOf(model)?.model === '') setNamed(false);
  };
  // A new computer over this form: picked once it runs, unless the person picks another first.
  const adding = useNewComputer(pickComputer, true, (id) => running.some((c) => c.id === id));
  // Into the picker and back: the body is replaced each way, so focus follows it (the picker; then the list of models).
  const openChooser = () => {
    // Changing the model is not the Create that was pressed: a press waiting on the read ends here.
    setWaitFor(null);
    setSignFor(null);
    // A row pressed before is no press any more: on the way back no sign-in starts by itself.
    setPressedRow(null);
    setPicking(true);
    // Always, so Escape is the picker's Back from the first moment.
    nextFrame(() => chooserRef.current?.focus());
  };
  const closeChooser = () => {
    if (trip) setTripTaken(trip.id);
    setPicking(false);
    nextFrame(() => modelRef.current?.focus());
  };
  const onChoose = (c: Choice) => {
    setProvider(null);
    setNamed(true);
    setHeld(c);
    setModel(specOf(c));
    setWhy(null);
    closeChooser();
  };
  /** A press on a row of the form's list: a plan that cannot answer yet is signed in by that same press (switched on for the
   *  realm this Bot goes in, `into`). An ordinary model that is ready is held as the picker would hold it. */
  const pickRow = (spec: string) => {
    const ev = mc.catalogue.evidence;
    const member = plan.planModelOf(spec)?.member ?? null;
    setWaitFor(null);
    setSignFor(null);
    setWhy(null);
    setProvider(null);
    const itsOwn = planNaming === 'none' && spec === model;
    setOwnChoice(itsOwn ? spec : null);
    setNamed(itsOwn || (plan.planModelOf(spec)?.model !== '' && rows.find((r) => r.spec === spec)?.connect?.any !== true));
    setPressedRow(spec);
    setModel(spec);
    setHeld(!member && ev && providers.readinessOf(ev, spec) === 'ready' ? { kind: 'model', spec, readiness: 'ready', consent: false, scope: ev.scope, seq: ev.seq } : null);
    if (member && mc.target && leadCap !== false && !(ev && providers.readinessOf(ev, spec) === 'ready')) startPlan(plan.planJob({ target: mc.target, realm: into }, member), false, ev?.from ?? ev?.at ?? 0, 'bot');
  };
  /** Use it anyway: consent for the held model on this computer, against the evidence shown now. */
  const consent = () => {
    const ev = mc.catalogue.evidence;
    if (!ev || model === '') return;
    setHeld({ kind: 'model', spec: model, readiness: 'unknown', consent: true, scope: ev.scope, seq: ev.seq });
    setWhy(null);
  };
  /** Focus the Model row once what it says is drawn: a web page a frame later, the terminal (no frames) at once. */
  const focusModel = () => {
    if (hostEnv().browserPage === true) requestAnimationFrame(() => modelRef.current?.focus());
    else modelRef.current?.focus();
  };

  const sending = create.running || pressed;
  const busy = sending || create.outcome === 'pending';
  // From the press on, a Bot of this name in the list is the one just made, so its name is neither taken nor changed.
  const taken = busy || create.outcome === 'done' ? [] : takenOn(computer);
  // The form's own suggestion, still untouched, that the computer and realm shown now already hold: another one is offered.
  const takenKey = taken.join('\n');
  useEffect(() => {
    if (open && name !== '' && name === suggested.current && taken.includes(botIdFromName(name))) suggest(computer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, name, takenKey, computer]);
  const problem = nameProblem(name, taken);
  // What the held create made if it went through (its own record, so a reload keeps it), noted while its warning shows.
  const heldBot = useRef<ReturnType<typeof createdBotOf>>(null);
  if (!open) heldBot.current = null;
  else if (create.outcome === 'pending') heldBot.current = createdBotOf(create.held?.()?.[0]?.identity);
  const result = found ?? create.data;
  // Asked only once a first key that can only chat is there to be said (an older agent refuses such a key).
  const accessCap = useKeyAccessCap(computer, open && result?.keyAccess === 'chat');
  const ready = offer?.door === 'ready';
  // A plan's model is sent only to an agent that lists bot_backend (an older one would make the Bot on Hoody AI models without a word).
  const leadStop = planMember !== null && leadCap !== true;
  const canSubmit = computer !== undefined && problem === null && textProblem === null && create.outcome !== 'pending' && !(link && !ready) && !leadStop;
  // A refusal the agent pinned to one field (400 bad_request, details.field): an id it reserves that this page's list does
  // not know yet, or instructions it will not take (a <system-reminder> tag): the banner names the field.
  const refusedField = create.outcome === 'failed' && create.code === 'bad_request' ? create.details?.field : undefined;
  const leadField = create.outcome === 'failed' ? create.details?.field : undefined;
  // Claude Code there turned out too old for a Bot, which the read before did not know: read again, and the row offers its update.
  const refusedOld = create.outcome === 'failed' && create.code === 'delegated_version_unsupported';
  const lookAgain = useRef(mc.catalogue.retry);
  lookAgain.current = mc.catalogue.retry;
  useEffect(() => { if (refusedOld) lookAgain.current(); }, [refusedOld]);
  // Its update was pressed: from here on the sign-in's own line says what goes on, and the refusal is over.
  const seenTo = refusedOld && jobView?.at === 'working';
  useEffect(() => { if (seenTo) create.reset(); }, [seenTo]); // eslint-disable-line react-hooks/exhaustive-deps -- once per press
  // The model picked for the helpers was refused: Settings > Helpers has the words.
  const helpersRefused = create.outcome === 'failed' ? workersRefusalKey(create.code, create.details, plan.leadOfSpec(helperModel).agent === 'antigravity' ? 'antigravity' : 'claude') : undefined;
  const levelRefusedWhy = create.outcome === 'failed' ? levelRefusal(create.code, create.details) : undefined;
  const failedWhy =
    levelRefusedWhy ? levelRefusedWhy : helpersRefused ? t(helpersRefused as 'workers.refused.generic') : create.code === 'bot_exists' ? t('newBot.name.taken') : refusedOld || leadField === 'delegated_model' || leadField === 'backend' || leadField === 'delegated_agent' ? t(leadRefusalKey(create.code, create.details)) : create.code === 'model_unavailable' && !planMember ? t('newBot.model.refused') : refusedField === 'id' ? t('newBot.name.reserved') : refusedField === 'instructions' ? t('newBot.refusedInstructions') : undefined;
  const done = (found !== null || create.outcome === 'done') && result;
  const stop = done && result.state !== 'done' ? result.state : null;
  const states = done ? stepStates(result.state, sentLink) : create.outcome === 'pending' ? stepStates('botunknown', sentLink) : (['todo', 'todo', 'todo'] as const);
  const aloneOn = open ? computers.find((c) => c.id === computer) : undefined;
  const aloneLogin = useAloneLogin(aloneOn);
  // What a waiting press goes on with: any change to these after the press ends the wait (nothing is sent; Create again).
  // The computer's address and the read's scope are part of it, and so is the link offer's label (it is sent too).
  const sc = mc.catalogue.scope;
  const formWith = (spec: string, consent: boolean, helpers: string | null = ownHelpers ? helperModel : null) => JSON.stringify([computer ?? '', sc ? [sc.account, sc.realm, sc.computer, sc.gen, sc.boot] : null, spec, consent, name, instructions, link, yolo, link && offer ? another.suggested : null, helpers]);
  const consented = held?.kind === 'model' && held.consent;
  const form = formWith(model, consented);
  /** The helpers' own model is picked (connected first, where it needs that): a Create that waited for it goes on with it, but
   *  never one that waited for a plan nobody had picked a model of: Create, pressed again, is what sends. */
  const pickHelpers = (c: Choice) => {
    if (signFor === form && helperPlan === null) setSignFor(formWith(model, consented, specOf(c)));
    setHelperModel(specOf(c));
  };
  /** A family's name ("opus") becomes the model it names now, and a Create that waited goes on with it. */
  const settleOn = (spec: string) => {
    if (spec === model) return;
    if (signFor === form) setSignFor(formWith(spec, false));
    setHeld(null);
    setModel(spec);
  };
  /** A provider connected for one model of it, and what this account can use there. Not the model that was picked: nothing takes
   *  its place by itself. The provider's models stand in the list, a Create that waited ends, and the person picks. */
  const connectedAs = (spec: string) => {
    if (spec === model) return;
    setSignFor(null);
    const id = connect?.provider;
    const cat = evNow?.catalogue;
    setProvider({ name: (id !== undefined && cat?.state === 'ok' ? cat.value.cat.byId[id]?.label : undefined) ?? t('model.anyName'), say: byKey ? 'pickKey' : 'pick' });
  };
  // The form as it was at the press Create last refused: its Try again goes on to create only with that same form.
  const [refusedForm, setRefusedForm] = useState<string | null>(null);
  const waiting = waitFor !== null;
  /** Wait for the computer's models: a read that settles after now (a running one, or one started here; `again`: Try
   *  again, a new read even while one runs), then Create goes on by itself. */
  const waitForRead = (again: boolean) => {
    // Try again with a form changed since the refusal only reads again: Create, pressed, is what sends.
    if (again && refusedForm !== form) {
      mc.catalogue.pressRetry();
      return;
    }
    setWhy(null);
    const floor = (mc.catalogue.settledSeq ?? 0) + 1;
    let seq = floor;
    if (again) {
      // Wait for the read this press asked for, not one already running (it may answer first).
      const f = mc.catalogue.pressRetry();
      seq = typeof f === 'number' ? Math.max(f, floor) : floor;
    } else if (!mc.catalogue.reading) mc.catalogue.retry();
    setWaitFor({ form, seq });
  };
  // The warning below is this computer's (its create is its own change). Its Dismiss frees the holds it showed, taken when
  // it armed, and no create held after them.
  // The create's own Dismiss frees the sends this render shows (the banner's warning keeps the one it opened with).
  const dismiss = create.dismiss;
  /** To the sign-in under the chosen row: its field when it asks for the code, else the row's own part of the form. */
  const focusPlan = () => {
    if (hostEnv().browserPage === true) requestAnimationFrame(() => (modelRef.current?.querySelector<HTMLElement>('input[type="password"]') ?? modelRef.current)?.focus());
    else focusModel();
  };
  /** Create: an ordinary model is judged on the newest evidence for the drawer's computer; not ok says why at the list and
   *  sends nothing. Not read yet (and the computer has an address to read from): the press waits for the read instead
   *  (`waitForRead`); `settled`: the call the wait makes once its read settled, which never waits again.
   *  A plan's model asks nothing of the models read. Where the computer says that its plan cannot answer (signed out, missing,
   *  or not on for this Bot's realm) that is seen to first and the create goes on by itself (`signFor`), and so for a provider's
   *  row that is not connected yet; "not known" and "still being read" stop nobody. */
  const submit = (settled = false) => {
    if (!computer || pressed) return;
    // The address shown at this press is the one that goes, also when the press waits first or its create fails.
    if (link) another.hold();
    // The plan alone: it is signed in first, and then one of its models stands selected. Nothing is made for a model nobody saw.
    if (unpicked || (alone && planWaits)) {
      if (planWaits && jobView?.at !== 'link' && jobView?.at !== 'working') startPlan(job, false, undefined, 'bot');
      if (toPick) focusModel();
      else focusPlan();
      return;
    }
    // The same for a provider pressed by its plain name, and for a row pressed before the computer was read.
    if (providerIn || early !== null) return focusModel();
    if (connect?.any) {
      setPressedRow(model);
      focusPlan();
      return;
    }
    // Just signed in under a family's name: the read that names its models is on its way, and the create goes on with it.
    if (naming && !planWaits) return setSignFor(form);
    if (planWaits || connect) {
      setSignFor(form);
      if (connect) setPressedRow(model);
      else if (jobView?.at !== 'link' && jobView?.at !== 'working') startPlan(job, false, undefined, 'bot');
      focusPlan();
      return;
    }
    // The row pressed for the helpers is being connected: the create goes on once it is.
    if (helperPlan) {
      if (hostEnv().browserPage === true) requestAnimationFrame(() => helpersRef.current?.focus());
      else helpersRef.current?.focus();
      return;
    }
    if (helperWaits) return setSignFor(form);
    const v = planMember ? { ok: true as const } : mc.judge(held, model);
    if (!v.ok) {
      if (v.why === 'unread' && mc.computer && !settled) return waitForRead(false);
      // No address to read from yet: the computer is not ready (said until the address arrives). Read, yet still unread:
      // the read ended with nothing this drawer can use.
      setWhy(v.why === 'unread' && mc.computer ? 'lost' : v.why);
      setRefusedForm(form);
      focusModel();
      return;
    }
    setWhy(null);
    setWaitFor(null);
    setSignFor(null);
    setSentLink(link);
    setSentTo({ computer, label: another.suggested });
    setPressed(true);
    // Whether this computer's whole list is in and has no Bot of this name: then a later read that shows one proves this Create.
    const on = computers.find((c) => c.id === computer);
    const unlisted = on?.state === 'running' && on.listState === 'ok' && !on.reading && !on.hasMore && on.suspended === 0 && !takenOn(computer).includes(botIdFromName(name));
    // Beside a plan's model the Bot's own `model` only writes titles and does small checks: Hoody Free, always.
    void create.run({ name, computerId: computer, ...(unlisted ? { realm: into, unlisted: true as const } : {}), model: planMember ? DEFAULT_MODEL : model, instructions, withLink: link, label: another.suggested, yolo, ...(lead.backend === 'acp' ? { claude: { model: lead.model.trim() }, ...(lead.agent === 'antigravity' ? { agy: true as const } : {}) } : {}), ...(level ? { effort: level } : {}), ...(ownHelpers ? { helpers: helperModel, ...(helperLevel ? { helpersLevel: helperLevel } : {}) } : {}) }).then((r) => {
      // Made with this address, or it may have been: the next form gets the next one.
      if (r.outcome === 'done' || r.outcome === 'pending') another.drop();
      // A level the model does not have goes back to the model's own setting, so Create goes through: the helpers' where the refusal names
      // theirs or the Bot was sent none, else the Bot's.
      if (r.outcome !== 'failed' || levelRefusal(r.code, r.details) === undefined) return;
      if (!level || String(r.details?.field).startsWith('worker_')) setWantHelperLevel('');
      else setWantLevel('');
    }).finally(() => setPressed(false));
  };
  // Under a plain name no model is chosen, so none is named.
  const modelName = planMember ? nameOfModel(evNow, model, t('model.anyName')) : labelOf(model, models, modelNames, settingUp ?? providerIn?.name);
  const computerName = mc.name;
  const draftNow = () => ({ kind: 'newBot' as const, name, instructions, link, computer: computer ?? '', model: { spec: model, consent: held?.kind === 'model' && held.consent }, yolo, ...(wantLevel ? { level: wantLevel } : {}), ...(ownHelpers ? { helpers: helperModel, follow, ...(wantHelperLevel ? { helpersLevel: wantHelperLevel } : {}) } : {}) });
  // While a sign-in is on, the person is at Claude's page, and a phone may drop this one: the form is kept as a trip that never
  // left (KEPT), so opened again it stands there as it was, a new link one press away. Its address names the computer, which
  // is what finds it. It goes once the sign-in is done, the Bot is made or the form is closed. No code, link or key is in it.
  const signing = open && computer !== undefined && !done && (planMember !== null ? jobView?.at === 'working' || jobView?.at === 'link' || jobView?.at === 'problem' : connect !== undefined && pressedRow === model);
  const keepKey = signing && !picking && initialComputer === computer ? JSON.stringify(draftNow()) : null;
  const goHere = useGo();
  const keptFor = useRef<string | null>(null);
  useEffect(() => {
    if (signing && !picking && initialComputer !== computer) goHere(links.newBot(computer), { replace: true });
  }, [signing, picking, initialComputer, computer]); // eslint-disable-line react-hooks/exhaustive-deps -- the address follows the computer once a sign-in is on
  useEffect(() => {
    const scope = mc.catalogue.scope;
    if (keepKey === null || !scope || !computer) {
      if (keptFor.current) handoff.removeHandoff(keptFor.current);
      keptFor.current = null;
      return;
    }
    keptFor.current = computer;
    handoff.writeHandoff({
      v: 1, id: handoff.newHandoffId(), at: Date.now(), scope: { account: scope.account, realm: scope.realm, computer: scope.computer, gen: scope.gen, boot: scope.boot },
      origin: { page: 'bots', href: links.newBot(computer), label: t('newBot.title'), focus: 'nb-model' }, target: { computer, name: mc.name }, dest: KEPT, draft: draftNow(),
    });
  }, [keepKey]); // eslint-disable-line react-hooks/exhaustive-deps -- once per state of the form
  // The trip to the AI page: only within this Hub load, and never while Create runs or may have gone through.
  const leave =
    aiPage && computer
      ? {
          origin: { page: 'bots' as const, href: links.newBot(computer), label: t('newBot.title'), focus: 'nb-mc-h' },
          // The whole form travels, a plan's model (its spec) and the permission included: nothing is lost, so nothing is asked.
          draft: draftNow,
          blocked: busy ? t('model.wait') : null,
          to: aiLinks.handoff,
        }
      : null;
  // The secret leaves with the drawer: closing resets the change that holds it.
  const close = () => {
    setWaitFor(null);
    setSignFor(null);
    setFound(null);
    create.reset();
    onClose();
  };
  // A close from the chooser leads back to a form with something typed (onOpenChange below). When the realm or the account
  // ends there is nothing to go back to: New Bot closes, as every drawer does then.
  const closeNow = useRef(close);
  closeNow.current = close;
  const backToForm = open && picking && typed;
  useEffect(() => (backToForm ? onBump((reason) => { if (reason !== 'late') closeNow.current(); }) : undefined), [backToForm]);
  // A waiting press, once its read settled: Create goes on by itself (judged again, as a press is), only on the form, with
  // what was pressed. A read that ended with nothing settled says so; the computer's address going away says it is not ready.
  const settledSeq = mc.catalogue.settledSeq ?? 0;
  useEffect(() => {
    if (!waitFor) return;
    if (!open || picking || waitFor.form !== form || !canSubmit) {
      setWaitFor(null);
      return;
    }
    if (settledSeq < waitFor.seq) {
      if (mc.catalogue.reading && mc.computer) return;
      setWaitFor(null);
      setWhy(mc.computer ? 'lost' : 'unread');
      setRefusedForm(form);
      focusModel();
      return;
    }
    setWaitFor(null);
    submit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the wait, the form or the read moves
  }, [waitFor, open, picking, form, canSubmit, settledSeq, mc.catalogue.reading, mc.computer]);
  useEffect(() => {
    if (open && !picking && planBest !== null) settleOn(planBest);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per model the read brings
  }, [open, picking, planBest]);
  // The sign-in took its field and its button with it: the keyboard goes to the models that stand there now, where the
  // keyboard was last in this part of the form. (The drawer itself puts it on its Close button when the field goes; a field that
  // goes says no blur, so the next field of the form that takes the keyboard ends it too.)
  const modelsThere = toPick || providerIn !== null;
  const lastInModel = useRef(false);
  useEffect(() => {
    if (!open || picking || !modelsThere || hostEnv().browserPage !== true) return;
    const part = modelRef.current;
    const at = part?.ownerDocument.activeElement ?? null;
    if (at === null || at === part?.ownerDocument.body || part?.contains(at) === true || lastInModel.current) focusModel();
  }, [open, picking, modelsThere]);
  // A Create that connects its row first: once the row can answer, the Bot is created by that same press, only with the form as
  // it was pressed (any change since ends it: Create, pressed again, is what sends). Under the plain name ("Claude") it waits
  // for the read that names the model.
  const rowReady = planMember ? !planWaits && planReady : !connect && evNow !== null && model !== '' && providers.readinessOf(evNow, model) === 'ready';
  const naming = planBest !== null || (alone ? planNaming !== null && !toPick : planReady && plain && (mc.catalogue.reading || planGoes));
  const cannotUse = !planMember && !connect && !rowReady && evNow?.catalogue.state === 'ok';
  useEffect(() => {
    if (signFor === null) return;
    if (!open || picking || signFor !== form) return setSignFor(null);
    // The provider is connected and this account cannot use the picked model: the wait is over, and Create says why.
    if (cannotUse) return setSignFor(null);
    if (rowReady && !naming && !helperWaits && canSubmit) submit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the sign-in, the form or the row's state moves
  }, [signFor, open, picking, form, rowReady, naming, helperWaits, canSubmit, cannotUse]);
  /** What Create says: what comes first (a sign-in, a model of the plan, also the helpers'), else that it makes the Bot. */
  const submitWord = (): string => {
    if (early !== null) return t('newbot.pickModel', { name: early });
    // What goes on is said once, under the row: the button keeps its own word and waits.
    if (planGoes) return t('newBot.create');
    if (alone && needsSign) return t('newbot.signFirst');
    if (unpicked) return t('newbot.pickModel', { name: planWord });
    if (providerIn) return t('newbot.pickModel', { name: providerIn.name });
    if (connect?.any) return t(byKey ? 'newbot.connectFirst' : 'newbot.signFirst');
    if (needsSign) return t(connect?.how === 'key' ? 'newbot.whenConnected' : 'newbot.whenSigned');
    if (helperPlan) return helperPlan.pick ? t('newbot.pickModel', { name: helperPlan.name }) : t(helperPlan.key ? 'newbot.connectFirst' : 'newbot.signFirst');
    return t(helperWaits ? 'newbot.whenConnected' : 'newBot.create');
  };
  // The Bot is made and nothing is left to show once (no key's secret, no step that stopped): its chat opens by itself. A Bot
  // that cannot answer yet opens too: its chat holds the sign-in.
  const openMade = create.outcome === 'done' && result?.state === 'done' && !result.secret && !result.link ? result.botKey : null;
  useEffect(() => {
    if (!open || openMade === null) return;
    close();
    onOpenBot(openMade, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per Bot made
  }, [open, openMade]);
  // A Create whose answer was lost, proved by a read (core's own right after it, or Check again): the form never comes back, as a
  // second press would make a second Bot. Its chat opens; one asked for with a link says first that the link may be missing.
  useEffect(() => {
    const made = heldBot.current;
    if (!open || !create.proved || made === null) return;
    heldBot.current = null;
    if (made.link) {
      setSentLink(true);
      setFound({ state: 'linkmaybe', botKey: made.key, name, link: null, secret: null });
      return;
    }
    close();
    onOpenBot(made.key, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per proof
  }, [open, create.proved]);
  // "Not ready" lasts only while the computer has no address: once it has one, the next press reads.
  useEffect(() => {
    if (why === 'unread' && mc.computer) setWhy(null);
  }, [why, mc.computer]);

  const model0 = model === '';
  // One truth beside the held model's name: what the chosen computer says about it now (nothing for the Agent's default,
  // which names no model, and nothing before a computer is chosen).
  const ev = mc.catalogue.evidence;
  // The last refusal as the newest evidence holds it now: gone once a newer read makes the held model fine (Create is then
  // pressed again, nothing goes by itself), the judge's current reason while it still is not ('lost' and 'unread' stay
  // until something is read).
  const live = why ? mc.judge(held, model) : null;
  const shownWhy: Why | null = !why || !live || live.ok ? null : live.why === 'unread' ? why : live.why;
  // The computer's model read failed (all of it, or the ready list alone): the Model row's reason then says the check
  // failed, with Try again (and the rejection's details when the read kept them), never "checking".
  const readFailed = shownWhy === 'needs_consent' && (ev?.catalogue.state === 'failed' || (ev?.catalogue.state === 'ok' && ev.catalogue.value.ready === 'failed'));
  const readErr = !readFailed || !ev ? undefined : ev.catalogue.state === 'failed' ? ev.catalogue.err : ev.catalogue.state === 'ok' ? ev.catalogue.value.readyErr : undefined;
  const nameFieldError = problem
    ? t(`newBot.name.${problem}`)
    : create.outcome === 'failed' && (create.code === 'bot_exists' || refusedField === 'id')
      ? failedWhy
      : undefined;
  const footerFailedWhy = nameFieldError && create.outcome === 'failed' && (create.code === 'bot_exists' || refusedField === 'id') ? undefined : failedWhy;
  const reading = computer !== undefined && (mc.computer === null ? computersLoading : !ev || ev.catalogue.state === 'loading');
  const signedIn = ev?.claude?.state === 'ok' && ev.claude.value.login === 'in';
  // The plan's sign-in stands under its row until the plan can answer; "Signed in" stays there once it was done here. A
  // provider's own row: its sign-in or its key, until it is connected.
  const signIn = planMember && computer !== undefined && (!planReady || jobView?.at === 'done') ? (
    <PlanSignIn member={planMember} target={mc.target} realm={into} computer={mc.name} screen={PlanScreen} tooOld={planTooOld} needs="bot_backend" use="bot" step={planStep} onReady={() => mc.catalogue.retry()} {...(claudeOld && signedIn ? { signedIn: 'old' as const } : {})} />
  ) : connect && mc.target ? (
    <RowSetup key={`${computer ?? ''}|${connect.provider}`} connect={connect} spec={model} catalogue={mc.catalogue} target={mc.target} computer={computerName} started={pressedRow === model} onReady={connect.any ? () => undefined : connectedAs} onLock={setKeyLocked} />
  ) : undefined;
  // The button says that a sign-in comes first only where one does: a plan that is signed in and merely not switched on is
  // the Hub's own business (Create sees to it), and nobody reads a word of it.
  const needsSign = connect !== undefined || (planWaits && !planTooOld && !(planMember === 'claude' ? signedIn : ev?.claude?.state === 'ok' && ev.claude.value.google?.login === 'in'));
  const hostWhy = computer === undefined ? start.why : null;
  // No computer anywhere in the account and no server to make one on: the way to a server stands in for a form that has
  // nothing to run a Bot on. The same step as the Bots page behind it (a paid, reserved or shared server counts). A read
  // still running keeps the form.
  const own = useServerStep(open && !done && computers.length === 0);
  // A first read that failed with no answer at all, or the reservations' that did: the read's failure with Try again, but
  // only over an untouched form (something typed stays; a blip never unmounts a form being filled in). Over a typed one
  // the reservations' failure is a line of the form's note.
  const step = own && (!typed || (own.mode !== 'unknown' && own.mode !== 'reservedUnread')) ? own : null;
  const choose = step !== null;
  const unsure = !step && own?.mode === 'reservedUnread' ? own : null;
  // A server and no computer on it yet: the form stays, and its note says what comes first, as the Bots page does.
  const shell = useShellData();
  const go = useGo();
  const toComputers = usePageLink('computers');
  const noneYet = computers.length === 0 && shell.computers.length === 0 && !shell.computersRead && toComputers !== null;
  // The address the link gets: the label Create sends (the offer's suggestion), so the preview is the address made. While
  // that create runs or may have gone through it stays the one that was sent: the suggestion is the next link's by then.
  const previewSlug = busy ? (sentTo && sentTo.computer === computer ? sentTo.label : '') : another.suggested;
  const address = offer ? previewUrl('', offer.zone, previewSlug) : '';
  const doorShut = link && offer !== undefined && offer.door !== 'ready';
  // The link switch is on and the offer is not read (still loading, or its read failed): Create waits on it, so the line
  // under the switches says so and what to do, as a shut door does.
  const linkUnread = link && offer === undefined;
  const linkWarn =
    !link ? undefined : !offer ? t('newBot.linkUnread') : offer.door !== 'ready' ? t(`link.door.${offer.door}`) : undefined;
  const linkReadyNote =
    link && offer && offer.door === 'ready'
      ? offer.zoneFrom === 'platform' && address
        ? t('link.platformPreview', { url: address })
        : address ? t('newbot.linkWill', { address: address.replace('https://', '') })
        : previewSlug ? t('link.nameOnly', { name: previewSlug }) : t('link.noZone')
      : undefined;
  // Off, the switch's help says what a link gives: an address under the platform's own Bot domain (named once it is known),
  // or why this account cannot have one now.
  const linkOffNote = !offer || (offer.door === 'ready' && offer.zone === '') ? t('newbot.linkOffAny')
    : offer.door === 'ready' ? t('newbot.linkOff', { zone: `.${offer.zone}` }) : t(`link.door.${offer.door}`);
  // What it may do, and how it is reached. Under the group, about the link: why it cannot be given here (Create waits on
  // it). On, the switch's help says who can use the link (only with a key; Create makes the first, its secret appears once),
  // and, once the offer is read, the address it will get on the line above.
  const access = (
    <SettingGroup variant="field" label={t('newBot.g.access')}>
      {/* On for a Bot made here (Allow everything): what it allows, then how to turn it off later. Off says what still asks. */}
      <SettingSwitch label={t('newBot.auto')} help={`${yolo ? t('allow.newOn') : t('allow.newOff')} ${yolo ? t('allow.laterOn') : t('allow.laterOff')}`} isSelected={yolo} onChange={(on) => (on ? setAskYolo(true) : setYolo(false))} isDisabled={busy} />
      <SettingSwitch label={t('newBot.link')} help={tokenAll ? t('newBot.linkTokenAll') : link ? (linkReadyNote ? <><span>{linkReadyNote}</span>{another.none && <><br /><span role="status" /* reason: a one-line hint in the switch's help, read out after a press that brought no other address */>{t('newBot.noOtherLink')}</span></>}<br /><span>{t('newbot.shared')}</span></> : t('newbot.shared')) : linkOffNote} isSelected={link} onChange={setLink} isDisabled={busy || tokenAll}
        // Another address with one press, as the name above has; in words, because no field stands beside it.
        actions={link && !tokenAll && ready && renewOffer ? <TextButton icon="reload" busy={another.asking} isDisabled={busy} onPress={() => another.ask(another.suggested)}>{t('newBot.rerollLink')}</TextButton> : undefined}
      />
    </SettingGroup>
  );

  return (
    <>
    <Drawer overlayId="bots-new-bot-drawer" resizeKey="bots-new-bot"
      isOpen={open}
      onOpenChange={(o) => {
        if (o) return;
        if (picking && typed) closeChooser();
        else close();
      }}
      size="md"
      title={picking ? t('newBot.model.pick') : t('newBot.title')}
      subtitle={!picking && !done ? t('newbot.intro') : undefined}
      {...(picking ? { onBack: closeChooser, backLabel: t('newBot.model.back') } : {})}
      dirty={Boolean(result?.secret) || (!done && !picking && !choose && typed)}
      {...(sending ? {} : { guardParams: ['drawer'] })}
      discardText={result?.secret ? t('secret.closeAsk') : undefined}
      discardLabel={result?.secret ? t('secret.closeNow') : undefined}
      footer={
        picking || choose ? undefined : done ? (
          <DrawerFooter
            cancelLabel={t('ui.close')}
            submitLabel={t('newBot.open')}
            isDisabled={!result.botKey}
            onSubmit={() => {
              if (result.botKey) {
                const key = result.botKey;
                close();
                onOpenBot(key, sentLink && result.state === 'nolink');
              }
            }}
          />
        ) : (
          <DrawerFooter
            cancelLabel={t('ui.cancel')}
            submitLabel={submitWord()}
            quiet={planGoes || needsSign || helperWaits || providerIn !== null || early !== null || unpicked}
            busy={sending}
            waiting={waiting || signFor !== null}
            pending={create.outcome === 'pending'}
            isDisabled={!canSubmit || planGoes}
            {...(planWait !== undefined ? { disabledReason: planWait } : {})}
            onSubmit={() => submit()}
            note={
              <>
                {!computer && hostWhy?.kind === 'none' && <FreePlanAvailability compact />}
                {unsure && <FreePlanAvailability compact onRefresh={unsure.refresh} mode={unsure.mode} />}
                {!computer && !hostWhy && !unsure && (noneYet
                  ? <Row gap={4} wrap><PanelHint icon="computer">{t('list.noComputer.title')}</PanelHint><TextButton onPress={adding.add?.onPress ?? (() => followPageLink(toComputers, go))}>{t('list.noComputer.action')}</TextButton></Row>
                  : <PanelHint icon="computer">{t('newbot.chooseHost')}</PanelHint>)}
                {create.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('newBot.maybe')} body={t('newBot.maybeBody')} attempt={heldAttempt(create)} onCheck={() => create.readBack()} onDismiss={dismiss} />}
                {create.outcome === 'not_sent' && <OutcomeBanner kind="failed" title={t('newBot.notSent')} body={t('newBot.notSentBody')} />}
                {create.outcome === 'failed' && (footerFailedWhy !== undefined || !nameFieldError) && <OutcomeBanner kind="failed" title={t('newBot.failed')} body={footerFailedWhy} />}
                {yolo && !busy && (hostEnv().browserPage === true
                  ? <TextButton icon="warn" aria-label={t('newBot.allIsOnGo')} onPress={toAllowSwitch}>{t('newBot.allIsOn')}</TextButton>
                  : <PanelHint icon="warn">{t('newBot.allIsOn')}</PanelHint>)}
              </>
            }
          />
        )
      }
    >
      {step ? <FreePlanAvailability size="sm" title={t('list.computerRequired')} request onRefresh={step.refresh} mode={step.mode} />
      : <div className={s.drawerForm}>
        {(create.running || create.outcome === 'pending' || (done && stop !== null)) && <StepHeader states={states} withLink={sentLink} running={create.running} />}
        {done ? (
          <>
            {stop ? (
              <OutcomeBanner
                kind={stop === 'nametaken' || stop === 'exists' || stop === 'keylocked' || stop === 'runsignored' ? 'failed' : 'pending'}
                title={t(`newBot.stop.${stop}.title`)}
                body={stop === 'runsignored' ? t(lead.agent === 'antigravity' ? 'model.agyIgnored' : 'model.claudeIgnored') : t(`newBot.stop.${stop}.body`)}
              />
            ) : (
              <OutcomeBanner kind="done" title={t(planMember && (result.advice || !planReady) && jobView?.at !== 'done' ? 'newbot.doneNotYet' : 'newBot.done')} body={t('widget.nameOn', { name: result.name, computer: computerName })} />
            )}
            {result.helpersUnset && <HelpersUnset />}
            {/* The agent saved the Bot and said it cannot answer yet: the sign-in, right here. */}
            {!stop && planMember && (result.advice || !planReady || jobView?.at === 'done') && (
              <PlanSignIn member={planMember} target={mc.target} realm={into} computer={mc.name} screen={PlanScreen} titled use="bot" onReady={() => mc.catalogue.retry()} />
            )}
            {/* A link just made usually takes 3 to 5 minutes to start working: the API's check says when it does; when it cannot say, the kit's note. */}
            {!stop && result.link ? <LinkReady link={result.link} botKey={result.botKey ?? ''} fallback={<PropagatingNote variant="created" />} /> : null}
            {result.secret && (
              <>
                <SecretField label={t('keyForm.keyLabel')} value={result.secret} description={t('secret.note')} onWipe={() => create.reset()} />
                <MadeAccess access={result.keyAccess} cap={accessCap} computerId={computer} />
                <KeyShare key={issueKey(result)} secret={result.secret} url={result.link?.url || undefined} />
              </>
            )}
          </>
        ) : picking ? (
          <ChooserBox boxRef={chooserRef} onBack={closeChooser}>
            <ModelPickPanel
              id="nb-mc"
              label={t('model.title')}
              catalogue={computer ? mc.catalogue : null}
              computer={mc.computer}
              value={{ spec: model, thinking: '' }}
              draft={{ spec: model, thinking: '' }}
              onDraft={() => undefined}
              mode="live"
              onCommit={(_d, c) => {
                if (c) onChoose(c);
                return { kind: 'done' };
              }}
              rules={leadCap === false ? mc.rules : mc.planRules}
              purpose="bot"
              defaultSpec={DEFAULT_MODEL}
              fallback={mc.fallback}
              offer={{ endpoint: true }}
              planSignIn={{ realm: into, screen: PlanScreen, tooOld: leadCap === false, needs: 'bot_backend', use: 'bot' }}
              onBackKey={closeChooser}
              leave={leave}
              restore={trip}
              isDisabled={busy}
            />
          </ChooserBox>
        ) : (
          // Any field of the form that takes the keyboard ends "last in the model part"; that part says so again for its own. Only a
          // browser page asks where the keyboard was last (the effect at `modelsThere`), and only there a capture handler runs.
          <div className={styles.form} {...(hostEnv().browserPage === true ? { onFocusCapture: () => { lastInModel.current = false; } } : {})}>
            <FormSection label={t('newBot.g.bot')}>
              <OrPickReady />
              {hostEnv().browserPage === true && <Preview name={name} computer={computer ? computerName : undefined} replies={model0 ? t('newbot.inherited') : modelName} link={link} />}
              <div className={styles.identity}>
                <PickerField label={t('picker.computer.label')} description={adding.waits ? adding.waits : hostWhy ? (hostWhy.kind === 'none' ? t('newBot.host.none') : t(`newBot.host.${hostWhy.kind}`, { name: hostWhy.name })) : realmLine}>
                  <ComputerPicker label={t('picker.computer.label')} computers={pickRows} more={onePage.data?.complete === false ? { state: 'missing' } : undefined} value={computer} onChange={(id) => { adding.drop(); pickComputer(id); }} placeholder={t('picker.computer.placeholder')} isDisabled={sending || keyLocked} add={adding.add} />
                </PickerField>
                <TextField
                  label={t('newBot.name')}
                  description={botIdFromName(name) === name ? undefined : t('newBot.nameHelp', { id: botIdFromName(name) || '—' })}
                  value={name}
                  onChange={setName}
                  isDisabled={sending}
                  errorMessage={nameFieldError}
                  suffix={<IconButton icon="reload" size="sm" label={t('newBot.reroll')} isDisabled={sending} onPress={reroll} />}
                />
              </div>
              {aloneLogin.out && aloneOn && <WorkAlone key={aloneOn.id} computer={aloneOn} computers={computers} login={aloneLogin} />}
            </FormSection>
            <FormSection title={t('newbot.which')}>
              <div
                className={s.field}
                ref={modelRef}
                tabIndex={-1}
                id="nb-model"
                onFocus={() => { lastInModel.current = true; }}
                onBlur={(e) => { if (e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget)) lastInModel.current = false; }}
              >
                <Stack gap={2}>
                  {computer === undefined
                    ? <RowNote>{t('newBot.model.needComputer')}</RowNote>
                    // Its own list for each computer: a press that waits for one computer's read never counts on another.
                    : <ModelRows key={`${computer}|${into}`} label={t('newbot.which')} rows={rows} loading={reading} value={providerIn ? '' : model} onPick={pickRow} onEarly={onEarly} status={providerIn ?? (planStep || toPick ? undefined : planPick(planWord, planNaming))} step={planStep?.member} under={signIn} think={(planMember !== null && !planReady) || connect ? null : { of: 'model', levels, value: level ?? '', onPick: setWantLevel }} onMore={openChooser} onLook={mc.catalogue.retry} looking={mc.catalogue.reading} isDisabled={busy || keyLocked} />}
                  {waiting ? (
                    <Row gap={2} align="center">
                      <Spinner />
                      <RowNote>{t('newBot.model.waiting', { computer: computerName })}</RowNote>
                    </Row>
                  ) : (
                    shownWhy && (
                      <Stack gap={2}>
                        <Row gap={2} wrap align="center">
                          <RowNote>
                            {shownWhy === 'lost'
                              ? t('model.why.lost', { computer: computerName })
                              : readFailed && shownWhy === 'needs_consent'
                                ? t('newBot.model.readFailed', { model: modelName === t('model.anyName') ? t('model.anyNameMid') : modelName, computer: computerName })
                                : shownWhy === 'needs_setup'
                                  ? t('newBot.model.setup', { model: modelName, computer: computerName })
                                  : whyText(t, shownWhy, modelName, computerName)}
                          </RowNote>
                          {(shownWhy === 'lost' || readFailed) && (
                            <TextButton onPress={() => waitForRead(true)}>{t('action.tryAgain')}</TextButton>
                          )}
                          {shownWhy === 'needs_consent' && (
                            <TextButton onPress={consent}>{t('model.useAnyway')}</TextButton>
                          )}
                        </Row>
                        {readErr ? <Band tone="warn" size="table" error={readErr}>{undefined}</Band> : null}
                      </Stack>
                    )
                  )}
                </Stack>
              </div>
              {/* Whether this computer can run a Bot on a plan could not be read: said only where a plan's model is chosen. */}
              {computer !== undefined && planMember && leadCap === null && <RunsOnCapFailed cap={leadCap} computer={computerName} computerId={computer} onRetry={leadCapRetry} />}
              {computer !== undefined && <HelperFollow model={model0 || providerIn ? '' : rows.find((r) => r.spec === model)?.label ?? modelName} combined={combined} follow={follow} onFollow={setFollow} isDisabled={busy} />}
              {computer !== undefined && ownHelpers && (
                <div ref={helpersRef} tabIndex={-1} className={s.field}>
                  <ModelSettings key={computer} chooser={mc} value={helperModel} names={modelNames} realm={into} cap={leadCap} onPick={pickHelpers} isDisabled={busy} leave={null} restore={null} think={{ helpersOn: nameOfModel(evNow, helperModel, modelNames.any), levels: helperLevels, value: helperLevel ?? '', onPick: setWantHelperLevel, unset: plan.planModelOf(helperModel) ? 'own' : 'least' }} helpers={{ onConnecting: (on, of) => { setHelperWaits(on); setHelperPlan(of); } }} />
                </div>
              )}
              <TextField label={t('newbot.instructions')} description={t('newBot.moreGuard')} placeholder={t('newBot.instructionsHelp')} multiline rows={2} value={instructions} onChange={setInstructions} isDisabled={sending} errorMessage={textProblem ? t(`newBot.instr.${textProblem}`) : undefined} />
            </FormSection>
            <FormSection title={t('newBot.g.access')}>
              {/* Keep both switches mounted when the link status changes; show a warn band only when a link cannot be made. */}
              <Band tone="warn" attach={access} /* noDetails: read from the offer (why a link cannot be given here); nothing was sent */>
                {doorShut || linkUnread ? linkWarn : undefined}
              </Band>
            </FormSection>
          </div>
        )}
      </div>}
      <ConfirmDialog
        overlayId="bots-new-bot-autoapprove"
        isOpen={askYolo}
        onOpenChange={setAskYolo}
        title={t('allow.confirmTitle')}
        body={t('allow.confirmBody')}
        // The switch only changes the form: Create Bot makes it (the first line says so).
        consequences={allowConfirmLines(t, 'create')}
        confirmLabel={t('allow.confirmDraft')}
        onConfirm={() => {
          setYolo(true);
          setAskYolo(false);
        }}
      />
      {/* Back in the browser or on a phone, and an address of this page without the form, is the list's own Back while the
          form has typed text; the AI page trip passes. */}
      {backToForm && <NavGuard params={['drawer']} onBlock={(_go, stay) => { stay(); closeChooser(); }} />}
    </Drawer>
    {open && <Beside panel={adding.panel} />}
    </>
  );
}
