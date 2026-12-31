// New Bot from nothing, in the one window (NewBotWindow).
//   - The steps run in order (Bot, link, first key); an unknown outcome is read back, never sent again blindly, and the window says exactly
//     where it stopped.
//   - It starts on an explicit Hoody Free. Create judges the model against the newest evidence for that computer first; not ok: it says why
//     (with Use it anyway when only consent is missing) and nothing is created. A change of the computer voids consent.
//   - No Bot is made that can't answer: with a sign-in still open, Create waits for it and goes on by that same press.
//   - A press while the computer's models are being read waits for the read and goes on by itself, with exactly what was pressed.
//   - A trip to the AI page carries the typed draft; its return seeds the fields and opens the connect window, which takes the trip.
// The form:
//   - One question, and on the edge of its box the two pickers: model with thinking level (the Hub's one model list, BotModel; a provider
//     that isn't connected is connected in its window, over the form) and computer. What the chosen model still needs on this computer (a
//     sign-in, a key) stands under the box.
//   - "More" in the foot unfolds the name, the helpers, the permissions, the link and the realm. It opens by itself for what needs the person.
//   - From the press on the window shows the Bot starting work, never the form; the form comes back only by "Change something".
//   - `onPage`: the same form as a part of the page "New", with no window around it and the name in sight.
//   - `kept` holds what was typed while the person looked at the ready-made Bots.
import { alive, capture, computersPage, handoff, hostEnv, onBump, plan, providers, realmLabel, suggestBotName, useCore } from '@core';
import { usePagesOf } from '@kit/pick';
import { Link, choseModel, ModelInstead, startOn, useKeptWords, useLastModel, FreePlanAvailability, Band, Beside, Button, ComputerReads, ConfirmDialog, Drawer, IconButton, NavGuard, OutcomeBanner, PanelHint, PlanWindow, PropagatingNote, Row, RowNote, RowWindow, SecretField, SettingGroup, SettingSwitch, Spinner, Stack, TextButton, TextField, Track, TrackStep, followPageLink, formRows, levelRefusal, modelLevels, modelName as nameOfModel, pickStrings, planPick, planSettled, shutComputerOf, startPlan, useComputerChoice, useGo, usePageLink, usePlanJob, usePlanNaming, usePlanSeen, usePlanStep, usePlanView, usePlanWait, useServerStep, useSearchParam, useShellData, useStrings, type RowConnect, type ThinkingLevel, type TrackState } from '@kit';
import { type FocusEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { LostAnswer } from '@kit/states/LostAnswer';
import { LostAnswerCheck } from '@kit/states/LostAnswerFoot';
import { ShortAsk, ShortBase, ShortFacts, ShortForm, ShortMore, ShortNamed, ShortRest, ShortSight } from '../../../../kit/shortform';
import { links as aiLinks } from '../../../ai/links';
import { useNewComputer } from '../../../computers/links';
import { PlanScreen } from '../../../board/links';
import { useBotPlace } from '../../botPlace';
import { createdBotOf, heldAttempt, newBotRealm, useBotEffortCap, useCreateBot, useKeyAccessCap, useLeadCap, type BotRow, type Computer, type LinkOffer, type ModelRow, type NewBotResult, type RealmInfo } from '../../data';
import { links } from '../../links';
import { DEFAULT_MODEL, botIdFromName, canHostBot, isCombined, leadRefusalKey, nameProblem, previewUrl, startComputer, workersRefusalKey } from '../../logic';
import { labelOf, specOf, useBotChooser, useReturnTrip, whyText } from '../../model-adapters';
import { instructionsProblem } from '../../textRules';
import strings from '../../strings.en.json';
import { useAnotherName, type RenewOffer } from '../anotherName';
import { allowConfirmLines } from '../AutoApprove';
import openWords from '../ChatOpen.strings.en.json';
import { botComputerChoice } from '../computerRow';
import { KeyShare, issueKey } from '../KeyShare';
import { MadeAccess } from '../link/KeyAccess';
import { HelperFollow, HelpersUnset } from '../HelperFollow';
import { LinkReady } from '../LinkReady';
import { BotModel } from '../BotModel';
import { ModelSettings } from '../ModelSettings';
import { RunsOnCapFailed } from '../RunsOn';
import { useAloneLogin, WorkAlone } from '../WorkAlone';
import { Starters } from '../../../../kit/chat/before/Starters';
import { useExample } from '../../../../kit/chat/before/useExample';
import { ComputerPick, planPressed } from '../../../../kit/pick';
import { BotFigure } from '../../ready/BotFigure';
import { ownZone } from '../../ready/asks';
import { mailboxOf } from './mail';
import { onShelf } from './offered';
import { leaveFirstWords } from '../../firstWords';
import { Face } from '../../../../kit/chat';
import { OnPage } from './OnPage';
import { Foot, GoesOn, ModelNotes, StartFrom, Unchecked, type Way } from './parts';
import windowWords from './strings.en.json';
import w from './window.module.css';

type Choice = providers.Choice;
/** The kept form of a sign-in that is on: a stored trip that never left (core/handoff.ts). */
const KEPT = 'claude' as const;
/** The examples in the empty field of the page "New", after the first one (job.eg). */
const JOBS = ['deploy', 'deps'] as const;
/** The cards under the form on that page. */
const CARDS = [['site', 'web'], ['review', 'lens'], ['discord', 'chat'], ['disk', 'disk'], ['errors', 'list'], ['remind', 'clock']] as const;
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
  /** The other way to begin: a ready-made Bot. What is typed here goes to `keep` first. */
  onWay: (way: Way) => void;
  kept: OwnForm | null;
  keep: (form: OwnForm) => void;
  /** Opened in place of the other way: the window stands there already and does not come in again. */
  still: boolean;
  /** The form is a part of a page, with no window around it (NewBotHere). */
  onPage?: OnPageProps;
}

export interface OnPageProps {
  /** What the Bot should do is the page's text: it starts with it, and tells every change of it. */
  words: string;
  onWords: (words: string) => void;
  onHold: (on: boolean) => void;
  /** This form's own address, on a computer. */
  at: (computer?: string) => string;
  /** The example put into the text last (kit Starters). */
  taken: RefObject<string>;
  /** Below the form, while it stands there. */
  after: ReactNode;
}

/** What the form holds, in the shape of core's draft of New Bot. */
export interface OwnForm {
  name: string;
  offered: string;
  instructions: string;
  computer: string | undefined;
  model: string;
  level: ThinkingLevel;
  /** Nobody chose that model in this form: it follows the last choice. */
  auto?: boolean;
  link: boolean;
  yolo: boolean;
  follow: boolean;
  helpers: string;
  helpersLevel: ThinkingLevel;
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

/** The steps as a kit Track, rows only; the one being made stands open, so it is the one to look at. Shown once creation runs, never over the empty form.
 *  Only the steps the create was sent with: a link and key the person left out are not steps of this create (a Track row would
 *  read "to do" for them). */
function StepHeader({ states, withLink, running }: { states: readonly StepState[]; withLink: boolean; running: boolean }) {
  const t = useStrings(strings);
  const ids = ['bot', 'link', 'key'] as const;
  const names = [t('newBot.step.bot'), t('newBot.step.link'), t('newBot.step.key')];
  const firstOpen = states.findIndex((x) => x === 'todo');
  return (
    <Track label={t('newBot.steps')} open={(running && ids[firstOpen]) || null}>
      {ids.map((id, i) => {
        const st = states[i] ?? 'todo';
        if (i > 0 && !withLink && st === 'todo') return null;
        return <TrackStep key={id} id={id} state={trackState(st, running && i === firstOpen)} {...(st === 'failed' ? { tone: 'danger' as const } : {})} name={names[i] ?? ''} />;
      })}
    </Track>
  );
}

/** A model with a name of its own, not Hoody Free and not a plan alone. */
const byName = (spec: string): boolean => spec !== DEFAULT_MODEL && plan.planModelOf(spec)?.model !== '';

/** After the body the press swapped in is drawn: a web page's next frame. A terminal has no frames (asking for one is a
 *  TERM_GLOBAL trap in a press): a timer of its own, which runs after the commit all the same. */
export const nextFrame = (run: () => void): void => {
  if (hostEnv().browserPage === true) requestAnimationFrame(run);
  else setTimeout(run, 0);
};

export function FromNothing({ open, onClose, computers, computersLoading = false, realms = [], bots, models, offer, renewOffer, initialComputer, currentComputer, onOpenBot, onWay, kept, keep, still, onPage }: Props) {
  const tw = useStrings(windowWords);
  const [more, setMore] = useState(false);
  const t = useStrings(strings);
  const tp = useStrings(pickStrings);
  const o = useStrings(openWords);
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
  const [windowName, setPart] = useSearchParam('win');
  const [picking, setPicking] = useState(false);
  // These steps replace the drawer body or cover it. Keep its Back and discard behaviour.
  const showPart = (value: string | undefined) => setPart(value, { replace: true, keepScroll: true });
  const [name, setName] = useState('');
  // The name as offered (the suggestion, a re-roll, or the one a trip back brought): a name that differs was typed, and
  // typed input makes every close of the form ask first.
  const [offered, setOffered] = useState('');
  // A token session pinned to All realms has no realm menu, so its line (`realmLine`) names the key instead; it cannot give a
  // Global Bot a link (core refuses that create unsent in any token session), so the link switch is off there and says why.
  const tokenAll = allRealms && capture().page?.kind === 'token';
  const realm = realmLabel(coreRealm);
  const realmName = realm.kind === 'alias' ? realm.text : realms.find((r) => r.id === coreRealm)?.name;
  // The model that answers ('' = the Agent's default; a plan's model by its own spec) and the choice that put it there
  // (null = the one the form started with, not picked). `auto`: nobody chose one in this form, so it is the one chosen last in the Hub
  // (kit lastModel), or Hoody Free where this computer can't run that one. The mark is a ref too: the draw that fills the form reads it.
  const last = useLastModel(computer, true);
  const [auto, setAutoShown] = useState(true);
  const autoNow = useRef(true);
  const setAuto = (on: boolean) => { autoNow.current = on; setAutoShown(on); };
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
  // The connect window of the chosen row, over the form: opened by the row's press, its button or Create.
  const [connecting, setConnecting] = useState(false);
  /** What stood at the model before the press in the list that opened it. */
  const before = useRef<{ at: string | undefined; model: string; held: Choice | null; named: boolean; level: ThinkingLevel; provider: { name: string; say: 'pick' | 'pickKey' } | null; auto: boolean } | null>(null);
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
  const [approvalFor, setApprovalFor] = useState<string | null>(null);
  // What the helpers run on: the Bot's own model (the checkbox, on by default: nothing is sent for them), or the model picked
  // for them. A combined model cannot run helpers, so theirs is always picked then.
  const [follow, setFollow] = useState(true);
  const [helperModel, setHelperModel] = useState(DEFAULT_MODEL);
  // How hard each of the two thinks, as chosen; what counts is that level where the model has it (`level`, `helperLevel`).
  const [wantLevel, setWantLevel] = useState<ThinkingLevel>('');
  const [wantHelperLevel, setWantHelperLevel] = useState<ThinkingLevel>('');
  const helpersRef = useRef<HTMLDivElement>(null);
  // Create was pressed with nothing said: asked at the field, with a way past it.
  const [missing, setMissing] = useState(false);
  // After a Create that did not go through the window says so; "Change something" brings the form.
  const [changing, setChanging] = useState(false);
  // "Check again" after a lost answer: while it looks, and the attempt it could not confirm.
  const [checking, setChecking] = useState(false);
  const [unproved, setUnproved] = useState<string | null>(null);
  // The last Create was sent although the models could not be checked: "Try again" sends it the same way.
  const sentUnchecked = useRef(false);
  const jobRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const accessRef = useRef<HTMLDivElement>(null);
  const combined = isCombined(model);
  const ownHelpers = !follow || combined;
  // Opened from Email for one mailbox (mail.ts): the form comes filled in, and all of it can be changed.
  const [about] = useSearchParam('for');
  const [mailbox] = useSearchParam('mailbox');
  const mail = mailboxOf(about, mailbox);
  const zone = ownZone();
  const mailJob = mail === null ? '' : tw('mail.job', { mailbox: mail, time: zone === null ? '07:00' : `07:00 (${zone})` });
  // On the page "New" the words are the page's, which keeps them itself. In the window they stay over a reload, for its first opening after it.
  const [given, setGiven] = useState(false);
  const [instructions, setInstructions] = useKeptWords(onPage ? null : `bot:new${mail === null ? '' : `:${mail}`}`, { start: mailJob, form: open, sending: given });
  const reloaded = useRef<string | null>(instructions === mailJob ? null : instructions);
  const say = (words: string) => {
    setInstructions(words);
    onPage?.onWords(words);
  };
  // On its page the empty field shows one example after the other; the button in its edge takes the shown one.
  const egShown = useExample(JOBS.map((id) => tw(`job.eg.${id}`)), jobRef, !onPage || instructions !== '') ?? tw('job.eg');
  const here = (on: string | undefined) => onPage ? onPage.at(on) : links.newBot(on, mail === null ? undefined : { for: 'email', mailbox: mail });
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
  const typed = instructions !== mailJob || name !== offered;
  const modelNames = { free: providers.FREE_NAME, any: t('model.anyName') };
  // The realm the new Bot goes in (All realms: Global): a plan's models are read there, and the plan is signed in there.
  // A Bot that reads email must be a Global one, whatever its agent serves.
  const place = useBotPlace(open && mail === null ? computer : undefined);
  const into = place.realm;
  const realmPage = usePagesOf().realm({ id: into, name: '' });
  // Said before the send, the row "Belongs to" and its help: with All realms selected the new Bot is a Global Bot, or one of the
  // realm its agent serves (`placed`); an agent that serves several of them waits for the person's choice.
  const placed = allRealms && into !== 'global' ? realms.find((r) => r.id === into)?.name ?? into : null;
  const pickRealm = tw('realm.pick', { computer: computers.find((c) => c.id === computer)?.name ?? '' });
  const realmLine = place.pick ? pickRealm
    : placed !== null ? t('newbot.realm', { realm: placed })
    : tokenAll ? t('newBot.realmTokenAll')
    : allRealms ? t('newbot.global')
    : coreRealm === 'global' ? t('newbot.globalSelected')
    : realmName && realmName !== coreRealm ? t('newbot.realm', { realm: realmName })
    : t('newbot.selectedRealm');
  const providerOnly = /^(anthropic|google|openai)\/$/.test(model);
  const selectedModel = providerOnly ? '' : model;
  // What a kept form comes back with: a provider with no model picked yet is none, and '' would be the agent's default, which nobody chose.
  const keptModel = providerOnly ? DEFAULT_MODEL : model;
  const mc = useBotChooser(open ? computer : undefined, computers, models, planMember ? DEFAULT_MODEL : selectedModel, modelNames, null, into, [...(ownHelpers ? [helperModel] : []), ...(auto && last ? [last.spec] : [])]);
  const { cap: leadCap, retry: leadCapRetry } = useLeadCap(open ? computer : undefined);
  // An agent too old to run a Bot on a plan can't take the plan's model, whatever the plan says.
  const lastCant = last !== null && leadCap === false && plan.planModelOf(last.spec) !== null;
  const first = startOn(last, mc.catalogue.evidence, DEFAULT_MODEL, lastCant ? 'gone' : null);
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
  /** Signed in to there already: what is left (an update, switching it on) asks for nothing and needs no window. */
  const planIsIn = (member: plan.PlanMember | null) => {
    const own = evNow?.claude?.state === 'ok' ? evNow.claude.value : null;
    return member !== null && (member === 'claude' ? own?.login : own?.google?.login) === 'in';
  };
  // The computer's agent cannot run a Bot on a plan at all: said under the row, nothing is started.
  const planTooOld = planMember !== null && leadCap === false;
  // The list: the models of the person's plans beside Hoody Free, from the same read the picker shows. A read that is out keeps
  // placeholders; one that failed keeps the rows it can still offer.
  // An agent too old to run a Bot on a plan offers none of its models (one chosen before stays, and says what is wrong).
  // A plan that was signed in to here a moment ago never reads "Sign in" beside another model either (usePlanSeen).
  const seen = usePlanSeen(evNow, mc.target, into, { bot: true, read: planMember ? undefined : mc.catalogue.retry });
  const rowsFor = (chosen: string) => formRows(seen.ev, { chosen, word: t('model.anyName'), free: modelNames.free, plans: leadCap !== false, saved: held !== null || named });
  const listed = rowsFor(model);
  // The chosen row is a provider's that is not connected yet: what connects it, under it.
  // Keep the setup mounted until it hands back the model from the new read.
  const [finishing, setFinishing] = useState<{ at: typeof computer; spec: string; row: RowConnect } | null>(null);
  const pendingRow = finishing?.at === computer && finishing?.spec === model ? finishing.row : undefined;
  const connect = planMember ? undefined : pendingRow ?? listed.find((r) => r.spec === model)?.connect;
  // Pressed by its plain name ("ChatGPT", a provider by its key): once it is connected its models stand in the list and Create waits
  // for the person's pick, as for a plan (`toPick` below).
  const [provider, setProvider] = useState<{ name: string; say: 'pick' | 'pickKey' } | null>(null);
  const settingUp = connect?.any === true && !pendingRow ? listed.find((r) => r.spec === model)?.label ?? null : null;
  const byKey = connect?.how === 'key';
  useEffect(() => { if (settingUp !== null) setProvider({ name: settingUp, say: byKey ? 'pickKey' : 'pick' }); }, [settingUp, byKey]);
  const providerIn = !planMember && provider !== null && connect === undefined && evNow?.catalogue.state === 'ok' ? provider : null;
  const rows = [
    ...(providerIn ? rowsFor('') : listed),
    ...(model === '' ? [{ spec: '', label: t('newBot.model.inherit'), icon: 'ai' as const, mark: 'none' as const, state: 'ready' as const }] : []),
  ];
  // Chosen under a plain name while the agent named no model yet. Not where the person picked the plan's own choice in
  // "More models" (`held`). A family's name ("opus") becomes the model it names now; the plan alone ("Claude", `alone`) becomes the
  // plan's first choice (core planStart) as soon as its models are named (`toPick`), so that Create is free: the others stand beside it.
  const plain = held === null && plan.planStandIn(model);
  const alone = plain && plan.planModelOf(model)?.model === '';
  // A plan that names no model is read again for a while (usePlanNaming); then the list offers the plan's own choice.
  const planNaming = usePlanNaming(mc.catalogue, alone ? model : null, planSays === 'ready');
  const toPick = planNaming === 'named';
  const planBest = (alone ? toPick : planReady && plain) ? planSettled(evNow, model) : null;
  // No model of the plan stands selected yet: nothing is made, whatever the computer says of the plan, or could not say.
  const unpicked = alone;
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
  /** What the chosen model still needs, under the box: a part of the model's place for the keyboard. */
  const signRef = useRef<HTMLDivElement>(null);
  const aiPage = usePageLink('ai');
  // A trip back from the AI page for this drawer's computer: its draft seeds the fields once.
  const restore = useReturnTrip(open ? initialComputer : undefined, 'newBot');
  // The trip whose form stands here: the connect window opens for it and takes it (its consent too) once. Never for a trip that was not
  // taken into the form, not for a moment either, and not again once that window closed.
  const [tripOn, setTripOn] = useState<string | null>(null);
  const trip = restore !== null && restore.id === tripOn ? restore : null;

  const offerName = (n: string) => {
    setName(n);
    setOffered(n);
  };
  // The Bot ids a new Bot on `c` cannot take. A Bot id is unique per computer and realm (the agent makes "ops" in two
  // realms of one computer): only the Bots of the realm the new one goes in (All realms: Global, newBotRealm) take a name.
  const takenOn = (c: string | undefined, at = c === computer ? into : newBotRealm(coreRealm) ?? coreRealm): string[] => {
    return bots.filter((b) => b.computerId === c && b.realm === at).map((b) => b.id);
  };
  // The last name this form suggested itself (never a typed or a trip's name): only that one is swapped when it turns out
  // taken (the Bots list arrived after the drawer opened, or the computer changed).
  const suggested = useRef('');
  // Core's suggestBotName: one word (a computer has three), never one the computer and realm hold already nor the one shown
  // now. No secure random source leaves the field empty for a typed name.
  const suggest = (c: string | undefined) => {
    const n = suggestBotName(takenOn(c), suggested.current);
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
      if (windowName === 'new-bot-allow') showPart(undefined);
      setPicking(false);
      setListing(false);
      setWaitFor(null);
      setSignFor(null);
      if (seeded.current) reloaded.current = null;
      setConnecting(false);
      before.current = null;
      seeded.current = false;
      return;
    }
    // Found only because the address followed, an earlier form replaces nothing at all: a switch or a model is no typed text. Then the
    // connect window does not get it either: its model and consent belong to the form that was not taken.
    if (seeded.current && (!restore || typed || seededAt.current !== initialComputer) && initialComputer === computer) return;
    seeded.current = true;
    seededAt.current = initialComputer;
    // A trip back seeds what was typed (never its consent: the chooser hands that back only for the same scope).
    const d = restore?.draft?.kind === 'newBot' ? restore.draft : null;
    const was = d ? null : kept;
    setTripOn(d && restore?.dest !== KEPT ? restore?.id ?? null : null);
    chosen.current = d !== null || was?.computer !== undefined;
    const onComputer = d ? d.computer : was?.computer ?? startComputer(computers, initialComputer, currentComputer).id;
    setComputer(onComputer);
    // A trip back left from the connect window: it opens again by itself (`trip`) and takes the trip (its consent, the provider set up
    // there). A form kept while its sign-in was on (KEPT, the page was dropped meanwhile) stands there as it was left.
    if (d) {
      suggested.current = '';
      offerName(d.name);
    } else if (was) {
      suggested.current = was.name === was.offered ? was.name : '';
      setName(was.name);
      setOffered(was.offered);
    } else if (mail !== null) {
      // As a suggestion of its own: where the computer has a Bot of that name already, another one is offered.
      suggested.current = tw('mail.name');
      offerName(tw('mail.name'));
    } else suggest(onComputer);
    const own = d ? { spec: d.model.spec, level: d.level ?? '' } : was && !was.auto ? { spec: was.model, level: was.level } : null;
    setAuto(own === null);
    setModel(own?.spec ?? first.spec);
    setHeld(null);
    setWhy(null);
    setWaitFor(null);
    setLink(d !== null ? !tokenAll && d.link : was?.link ?? false);
    // A permission the person switched off never comes back on by itself. A Bot that reads email starts without it.
    setYolo((d ?? was)?.yolo ?? mail === null);
    setFollow(was ? was.follow : d?.follow ?? d?.helpers === undefined);
    setHelperModel(d?.helpers ?? was?.helpers ?? DEFAULT_MODEL);
    setWantLevel(own?.level ?? first.level);
    setWantHelperLevel(d?.helpersLevel ?? was?.helpersLevel ?? '');
    setMore(false);
    setMissing(false);
    setChanging(false);
    setApprovalFor(null);
    if (d) say(d.instructions);
    else setInstructions(onPage?.words ?? was?.instructions ?? reloaded.current ?? mailJob);
    setSignFor(null);
    setPressedRow(null);
    setProvider(null);
    setFinishing(null);
    setNamed(own === null && byName(first.spec));
    another.drop();
    setFound(null);
    create.reset();
    // Re-initialise only when the drawer opens, or when a trip back arrives for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, restore?.id]);
  // Until a model is chosen here, the form follows: another computer, or a read that says the last one can't run on this one. Never under
  // a Create that was pressed: what a read brings meanwhile is taken once that one is over, unless the Bot was made. The same start again
  // changes nothing, so a level chosen for a model that stands in stays.
  const followed = useRef('');
  useEffect(() => {
    if (!open) followed.current = '';
    if (!open || !autoNow.current || pressed || create.running) return;
    const start = `${computer ?? ''} ${first.spec} ${first.level}`;
    if (followed.current === start) return;
    followed.current = start;
    setModel(first.spec);
    setWantLevel(first.level);
    setNamed(byName(first.spec));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows what the form starts with alone
  }, [open, auto, first.spec, first.level, pressed, create.running, computer]);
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
  // On a page the top bar stays in reach: another computer chosen there is this form's too, until one is chosen here.
  useEffect(() => {
    if (!onPage || chosen.current || computer === undefined || start.id === undefined || start.id === computer || create.running) return;
    pickComputer(start.id);
    chosen.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the top bar's computer alone
  }, [currentComputer]);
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
    setConnecting(false);
    before.current = null;
    // The plan's own choice was this computer's; a model picked by its name stays picked.
    if (plan.planModelOf(model)?.model === '') setNamed(false);
  };
  // A new computer over this form: picked once it runs, unless the person picks another first.
  const adding = useNewComputer(pickComputer, true, (id) => running.some((c) => c.id === id));
  /** The connect window of the model list, over the form. While it is open nothing of the form is sent, and a trip to the AI page asks
   *  nothing about what is typed (it goes along). A trip that came back is that window's once. */
  const onWindow = (on: boolean) => {
    setPicking(on);
    if (!on) setTripOn(null);
  };
  /** The model list itself is open over the form. */
  const [listing, setListing] = useState(false);
  const [shut, setShut] = useState(0);
  const closeWindow = () => setShut((n) => n + 1);
  const onChoose = (c: Choice, next: ThinkingLevel) => {
    // Changing the model is not the Create that was pressed: a press waiting on the read ends here.
    setWaitFor(null);
    setSignFor(null);
    setPressedRow(null);
    setProvider(null);
    setFinishing(null);
    setNamed(true);
    setHeld(c);
    setModel(specOf(c));
    setWantLevel(next);
    setWhy(null);
    setAuto(false);
    remember(specOf(c), next);
  };
  /** Chosen here, so the next form starts with it too, whether or not this one is sent. */
  const remember = (spec: string, next: ThinkingLevel) => choseModel(spec, next, nameOfModel(mc.catalogue.evidence, spec, ''));
  /** The level alone. On Hoody Free standing in for another model it is this form's: the last choice stays the other one. */
  const onLevel = (next: ThinkingLevel) => {
    setWantLevel(next);
    if (auto && first.instead) return;
    setAuto(false);
    if (!providerOnly) remember(model, next);
  };
  /** Claude, OpenAI, Google or a model of theirs pressed in the list while it isn't connected: chosen, and connected in the window that
   *  this press opens; a plan's sign-in starts by it. False: not one this form connects, the list's own window does. */
  const toPickOf = provider;
  const connectHere = (provider?: string, spec?: string, next: ThinkingLevel = ''): boolean => {
    const own = leadCap === false ? null : planPressed(mc.catalogue.evidence, provider, spec);
    const member = own ? plan.planModelOf(own)?.member ?? null : null;
    const key = provider === 'claude' ? 'anthropic' : provider;
    const to = spec ?? (member ? plan.planSpec(member, '') : `${key ?? ''}/`);
    if (!member && !rowsFor(to).some((r) => r.spec === to && r.connect)) return false;
    const now = mc.catalogue.evidence;
    const opens = !planIsIn(member);
    // Two presses in a row: what stood there before the first one.
    if (!opens) before.current = null;
    else if (!connecting) before.current = { at: computer, model, held, named, level: wantLevel, provider: toPickOf, auto };
    setWaitFor(null);
    setSignFor(null);
    setWhy(null);
    setProvider(null);
    setFinishing(null);
    setNamed(spec !== undefined);
    setWantLevel(next);
    setPressedRow(to);
    setModel(to);
    setHeld(null);
    setAuto(false);
    // With a window to come it is remembered once that one ends connected (onConnecting).
    if (spec !== undefined && !opens) remember(spec, next);
    if (member && mc.target) startPlan(plan.planJob({ target: mc.target, realm: into }, member), false, now?.from ?? now?.at ?? 0, 'bot');
    setConnecting(opens);
    return true;
  };
  /** The last choice can't run here: its connect window opens, or the list for another one. */
  const openList = () => modelRef.current?.querySelector('button')?.click();
  const repair = () => {
    const spec = first.instead?.spec;
    if (!spec || lastCant || first.instead?.why !== 'out') return openList();
    const member = plan.planModelOf(spec)?.member;
    if (!connectHere(member === 'claude' ? 'claude' : member ? 'google' : providers.prefixOf(spec), spec, last?.level ?? '')) openList();
  };
  /** A model pressed in the list is chosen for good once it is connected; closed without, the press leaves the last choice as it was. */
  const connectedNow = (was: typeof before.current) => {
    if (was !== null && was.at === computer && !providerOnly && !plan.planStandIn(model)) remember(model, wantLevel);
  };
  /** The connect window opened or closed. Closed by the person, a Create that waited for it is over, and where a press in the list opened
   *  it, the model that stood there before stands there again. */
  const onConnecting = (on: boolean, connected: boolean) => {
    setConnecting(on);
    if (on) return setPressedRow(model);
    const was = before.current;
    before.current = null;
    if (connected) return connectedNow(was);
    setSignFor(null);
    setPressedRow(null);
    setFinishing(null);
    if (was === null || was.at !== computer) return;
    setModel(was.model);
    setHeld(was.held);
    setNamed(was.named);
    setWantLevel(was.level);
    setProvider(was.provider);
    setAuto(was.auto);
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
  const aloneOn = open ? computers.find((c) => c.id === computer) : undefined;
  const aloneLogin = useAloneLogin(aloneOn);
  // A Bot can be made only where the Hub gets in: the line under the form says what is in the way.
  const hostShut = aloneOn !== undefined && shutComputerOf(aloneOn.readError) !== null;
  // Why a Bot for email could not open any: one in a realm gets a key without email, and an agent that is not signed in gets none.
  const mailStop = mail === null ? undefined : into !== 'global' ? tw('mail.realm') : aloneLogin.out && aloneOn ? tw('mail.sign', { computer: aloneOn.name }) : undefined;
  const canSubmit = mailStop === undefined && computer !== undefined &&problem === null && textProblem === null && create.outcome !== 'pending' && !(link && !ready) && !leadStop;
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
    levelRefusedWhy ? levelRefusedWhy : helpersRefused ? t(helpersRefused as 'workers.refused.generic') : create.code === 'bot_exists' ? t('newBot.name.taken') : refusedOld || leadField === 'delegated_model' || leadField === 'backend' || leadField === 'delegated_agent' ? t(leadRefusalKey(create.code, create.details)) : create.code === 'model_unavailable' && !planMember ? t('newBot.model.refused') : refusedField === 'id' ? t('newBot.name.reserved') : refusedField === 'instructions' ? t('newBot.refusedInstructions') : create.code === 'not_found' && place.pick ? pickRealm : undefined;
  const done = (found !== null || create.outcome === 'done') && result;
  const stop = done && result.state !== 'done' ? result.state : null;
  const states = done ? stepStates(result.state, sentLink) : create.outcome === 'pending' ? stepStates('botunknown', sentLink) : (['todo', 'todo', 'todo'] as const);
  // What a waiting press goes on with: any change to these after the press ends the wait (nothing is sent; Create again).
  // The computer's address and the read's scope are part of it, and so is the link offer's label (it is sent too).
  const sc = mc.catalogue.scope;
  const formWith = (spec: string, consent: boolean, helpers: string | null = ownHelpers ? helperModel : null) => JSON.stringify([computer ?? '', sc ? [sc.account, sc.realm, sc.computer, sc.gen, sc.boot] : null, spec, consent, name, instructions, link, yolo, link && offer ? another.suggested : null, helpers]);
  const consented = held?.kind === 'model' && held.consent;
  const form = formWith(model, consented);
  /** The helpers' own model is picked (connected first, where it needs that). */
  const pickHelpers = (c: Choice, next: ThinkingLevel) => {
    if (signFor === form) setSignFor(formWith(model, consented, specOf(c)));
    setHelperModel(specOf(c));
    setWantHelperLevel(next);
  };
  /** A family's name ("opus") becomes the model it names now, and a Create that waited goes on with it. */
  const settleOn = (spec: string) => {
    if (spec === model) return;
    if (signFor === form) setSignFor(formWith(spec, false));
    setHeld(null);
    setModel(spec);
    if (!auto) remember(spec, wantLevel);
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
    if (hostEnv().browserPage === true) requestAnimationFrame(() => (signRef.current?.querySelector<HTMLElement>('input[type="password"]') ?? modelRef.current)?.focus());
    else focusModel();
  };
  /** Create: an ordinary model is judged on the newest evidence for the drawer's computer; not ok says why at the list and
   *  sends nothing. Not read yet (and the computer has an address to read from): the press waits for the read instead
   *  (`waitForRead`); `settled`: the call the wait makes once its read settled, which never waits again.
   *  A plan's model asks nothing of the models read. Where the computer says that its plan cannot answer (signed out, missing,
   *  or not on for this Bot's realm) that is seen to first and the create goes on by itself (`signFor`), and so for a provider's
   *  row that is not connected yet; "not known" and "still being read" stop nobody. */
  const submit = (settled = false, unchecked = false) => {
    if (!computer || pressed) return;
    // "Try again" after a Create that failed: what stops it now is said at the form, so the form stands there until something is sent.
    setChanging(true);
    // The address shown at this press is the one that goes, also when the press waits first or its create fails.
    if (link) another.hold();
    // The plan alone: it is signed in first, and then one of its models stands selected. Nothing is made for a model nobody saw.
    if (unpicked || (alone && planWaits)) {
      if (planWaits && jobView?.at !== 'link' && jobView?.at !== 'working') startPlan(job, false, undefined, 'bot');
      if (toPick) focusModel();
      else if (planWaits && !planIsIn(planMember)) setConnecting(true);
      else focusPlan();
      return;
    }
    // The same for a provider pressed by its plain name.
    if (providerIn || (providerOnly && !connect)) return focusModel();
    if (connect?.any) {
      setPressedRow(model);
      setConnecting(true);
      return;
    }
    // Just signed in under a family's name: the read that names its models is on its way, and the create goes on with it.
    if (naming && !planWaits) return setSignFor(form);
    if (planWaits || connect) {
      setSignFor(form);
      if (connect) setPressedRow(model);
      else if (jobView?.at !== 'link' && jobView?.at !== 'working') startPlan(job, false, undefined, 'bot');
      if (connect || !planIsIn(planMember)) setConnecting(true);
      return;
    }
    // `unchecked`: the window said that the models could not be checked, and "Create it anyway" was pressed.
    // A plan's model nobody pressed here goes only once the computer was asked whether its plan is there: the person did not just see it.
    const unasked = auto && !settled && (evNow === null || evNow.claude?.state === 'loading');
    const v = (planMember && !unasked) || unchecked ? { ok: true as const } : planMember ? { ok: false as const, why: 'unread' as const } : mc.judge(held, model);
    if (!v.ok) {
      if (v.why === 'unread' && mc.computer && !settled) return waitForRead(false);
      // No address to read from yet: the computer is not ready (said until the address arrives). Read, yet still unread:
      // the read ended with nothing this drawer can use.
      setWhy(v.why === 'unread' && mc.computer ? 'lost' : v.why);
      setRefusedForm(form);
      focusModel();
      // A model that is gone is told already; the press opens the list to choose another.
      if (v.why === 'gone' && hostEnv().browserPage === true) requestAnimationFrame(() => modelRef.current?.querySelector('button')?.click());
      return;
    }
    setWhy(null);
    setWaitFor(null);
    setSignFor(null);
    setSentLink(link);
    setSentTo({ computer, label: another.suggested });
    setChanging(false);
    sentUnchecked.current = unchecked;
    setPressed(true);
    // Whether this computer's whole list is in and has no Bot of this name: then a later read that shows one proves this Create.
    const on = computers.find((c) => c.id === computer);
    const unlisted = (to: string) => on?.state === 'running' && on.listState === 'ok' && !on.reading && !on.hasMore && on.suspended === 0 && !takenOn(computer, to).includes(botIdFromName(name));
    // Beside a plan's model the Bot's own `model` only writes titles and does small checks: Hoody Free, always.
    const send = (to: string) => create.run({ name, computerId: computer, ...(allRealms && to !== 'global' ? { place: to } : {}), ...(unlisted(to) ? { realm: to, unlisted: true as const } : {}), model: planMember ? DEFAULT_MODEL : selectedModel, instructions, withLink: link, label: another.suggested, yolo, ...(lead.backend === 'acp' ? { claude: { model: lead.model.trim() }, ...(lead.agent === 'antigravity' ? { agy: true as const } : {}) } : {}), ...(level ? { effort: level } : {}), ...(ownHelpers ? { helpers: helperModel, ...(helperLevel ? { helpersLevel: helperLevel } : {}) } : {}) }).then((r) => {
      // Made with this address, or it may have been: the next form gets the next one.
      if (r.outcome === 'done' || r.outcome === 'pending') another.drop();
      // A level the model does not have goes back to the model's own setting, so Create goes through: the helpers' where the refusal names
      // theirs or the Bot was sent none, else the Bot's.
      if (r.outcome !== 'failed' || levelRefusal(r.code, r.details) === undefined) return;
      if (!level || String(r.details?.field).startsWith('worker_')) setWantHelperLevel('');
      else setWantLevel('');
    });
    const ctx = capture();
    // Under All realms its agent is asked at the press where the Bot can go. Another realm or account shown meanwhile: nothing is sent.
    void (allRealms && mail === null ? place.ask(computer).then((at) => (alive(ctx) ? send(at.realm) : undefined)) : send(into)).finally(() => setPressed(false));
  };
  // Under a plain name no model is chosen, so none is named.
  const modelName = planMember ? nameOfModel(evNow, model, t('model.anyName')) : labelOf(selectedModel, models, modelNames, settingUp ?? providerIn?.name);
  const computerName = mc.name;
  const draftNow = () => ({ kind: 'newBot' as const, name, instructions, link, computer: computer ?? '', model: { spec: keptModel, consent: held?.kind === 'model' && held.consent }, yolo, ...(wantLevel ? { level: wantLevel } : {}), ...(ownHelpers ? { helpers: helperModel, follow, ...(wantHelperLevel ? { helpersLevel: wantHelperLevel } : {}) } : {}) });
  // While a sign-in is on, the person is at Claude's page, and a phone may drop this one: the form is kept as a trip that never
  // left (KEPT), so opened again it stands there as it was, a new link one press away. Its address names the computer, which
  // is what finds it. It goes once the sign-in is done, the Bot is made or the form is closed. No code, link or key is in it.
  const signing = open && computer !== undefined && !done && (picking || (planMember !== null ? jobView?.at === 'working' || jobView?.at === 'link' || jobView?.at === 'problem' : connect !== undefined && pressedRow === model));
  const keepKey = signing && initialComputer === computer ? JSON.stringify(draftNow()) : null;
  const goHere = useGo();
  const keptFor = useRef<string | null>(null);
  useEffect(() => {
    if (signing && initialComputer !== computer) goHere(here(computer), { replace: true });
  }, [signing, initialComputer, computer]); // eslint-disable-line react-hooks/exhaustive-deps -- the address follows the computer once a sign-in is on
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
      origin: { page: 'bots', href: here(computer), label: t('newBot.title'), focus: 'nb-model' }, target: { computer, name: mc.name }, dest: KEPT, draft: draftNow(),
    });
  }, [keepKey]); // eslint-disable-line react-hooks/exhaustive-deps -- once per state of the form
  // The trip to the AI page: only within this Hub load, and never while Create runs or may have gone through.
  const leave =
    aiPage && computer
      ? {
          origin: { page: 'bots' as const, href: here(computer), label: t('newBot.title'), focus: 'nb-mc-h' },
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
  const backToForm = open && (picking || listing) && typed;
  useEffect(() => (backToForm ? onBump((reason) => { if (reason !== 'late') closeNow.current(); }) : undefined), [backToForm]);
  // A waiting press, once its read settled: Create goes on by itself (judged again, as a press is), only on the form, with
  // what was pressed. A read that ended with nothing settled says so; the computer's address going away says it is not ready.
  const settledSeq = mc.catalogue.settledSeq ?? 0;
  useEffect(() => {
    if (!waitFor) return;
    if (!open || picking || waitFor.form !== form || !canSubmit) {
      setWaitFor(null);
      // The read itself ruled the last choice out: nothing was sent, and the line at the model says what stands there now.
      if (open && !picking && autoNow.current && first.instead) focusModel();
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
  // The model part says a focus is its own before the form around it hears of the same one.
  const ownFocus = useRef(false);
  const inModel = () => { lastInModel.current = true; ownFocus.current = true; };
  const inForm = () => { lastInModel.current = ownFocus.current; ownFocus.current = false; };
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
    if (rowReady && !naming && canSubmit) submit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the sign-in, the form or the row's state moves
  }, [signFor, open, picking, form, rowReady, naming, canSubmit, cannotUse]);
  /** What Create says: what comes first (a sign-in, a model of the plan, also the helpers'), else that it makes the Bot. */
  const submitWord = (): string => {
    // What goes on is said once, under the row: the button keeps its own word and waits.
    if (planGoes) return t('newBot.create');
    if (alone && needsSign) return t('newbot.signFirst');
    if (unpicked) return t('newbot.pickModel', { name: planWord });
    if (providerIn) return t('newbot.pickModel', { name: providerIn.name });
    if (connect?.any) return t(byKey ? 'newbot.connectFirst' : 'newbot.signFirst');
    if (needsSign) return t(connect?.how === 'key' ? 'newbot.whenConnected' : 'newbot.whenSigned');
    return readFailed ? tw('job.anyway') : t('newBot.create');
  };
  // What was written goes to the new Bot as its first message too, as a ready-made Bot gets one: its message box sends it
  // (firstWords.ts). Not to a Bot that was made on another model than the one asked for.
  const madeKey = create.outcome === 'done' && result && result.state !== 'nametaken' && result.state !== 'runsignored' ? result.botKey : null;
  // From the press on they belong to the Bot that is being made: a reload offers them no second time, unless none was made. One made on
  // another model than the one asked for is there too.
  const isMade = create.outcome === 'done' && !!result && result.state !== 'nametaken';
  useEffect(() => setGiven(create.running || create.outcome === 'pending' || isMade || !!create.proved), [create.running, create.outcome, isMade, create.proved]);
  useEffect(() => {
    if (!open || !madeKey) return;
    leaveFirstWords(madeKey, instructions);
    onPage?.onWords('');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per Bot made
  }, [open, madeKey]);
  // The Bot is made and nothing is left to say (no key's secret, no step that stopped, no helpers without their model): its chat opens by itself. A Bot
  // that cannot answer yet opens too: its chat holds the sign-in.
  const openMade = create.outcome === 'done' && result?.state === 'done' && !result.secret && !result.link && !result.helpersUnset ? result.botKey : null;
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
    leaveFirstWords(made.key, instructions);
    onPage?.onWords('');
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
  // failed, with Try again, never "checking"; Create, pressed again, is "Create it anyway".
  const readFailed = shownWhy === 'needs_consent' && (ev?.catalogue.state === 'failed' || (ev?.catalogue.state === 'ok' && ev.catalogue.value.ready === 'failed'));
  /** Said in one line, in place of every other one about the model: before a press as soon as the read failed, and after it. */
  const unchecked = computer !== undefined && !planMember && (readFailed || shownWhy === 'lost' || (ev?.catalogue.state === 'failed' && !mc.catalogue.reading));
  const readErr = ev?.catalogue.state === 'failed' ? ev.catalogue.err : ev?.catalogue.state === 'ok' ? ev.catalogue.value.readyErr : undefined;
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
    <PlanWindow titled isOpen={connecting} onOpenChange={onConnecting} member={planMember} target={mc.target} realm={into} computer={mc.name} screen={PlanScreen} tooOld={planTooOld} needs="bot_backend" use="bot" step={planStep} onReady={() => mc.catalogue.retry()} {...(claudeOld && signedIn ? { signedIn: 'old' as const } : planIsIn(planMember) ? { signedIn: 'off' as const } : {})} />
  ) : connect && mc.target ? (
    <RowWindow key={`${computer ?? ''}|${connect.provider}`} isOpen={connecting} onOpenChange={onConnecting} label={(ev?.catalogue.state === 'ok' ? ev.catalogue.value.cat.byId[connect.provider]?.label : undefined) ?? connect.provider} connect={connect} spec={model} catalogue={mc.catalogue} target={mc.target} computer={computerName} onLock={setKeyLocked}
      onConnected={() => setFinishing({ at: computer, spec: model, row: connect })}
      onReady={(spec) => {
        setFinishing(null);
        if (!connect.any) connectedAs(spec);
      }} />
  ) : undefined;
  // The row needs nothing any more: no window waits for a later need of it.
  const windowless = signIn === undefined;
  useEffect(() => { if (connecting && windowless) { if (mc.target) connectedNow(before.current); before.current = null; setConnecting(false); } }, [connecting, windowless]); // eslint-disable-line react-hooks/exhaustive-deps -- once, as the need ends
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
  // A link cannot grant permission. Only a press on this draft can ask for it.
  const approvalTarget = JSON.stringify([coreRealm, computer, name]);
  const askYolo = open && !done && !busy && !picking && !yolo && windowName === 'new-bot-allow' && approvalFor === approvalTarget;
  if (approvalFor !== null && (approvalFor !== approvalTarget || busy || !open || picking)) setApprovalFor(null);
  const setAskYolo = (show: boolean) => {
    setApprovalFor(show ? approvalTarget : null);
    showPart(show ? 'new-bot-allow' : undefined);
  };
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

  const tryWay = (way: Way) => {
    if (way === 'own') return;
    keep({ name, offered, instructions, computer, model: keptModel, level: wantLevel, auto, link, yolo, follow, helpers: helperModel, helpersLevel: wantHelperLevel });
    onWay(way);
  };
  const locked = busy || keyLocked || signFor !== null;
  // "More" holds something that needs the person: it stands open.
  const needsMore = nameFieldError !== undefined || helpersRefused !== undefined || combined || doorShut || linkUnread;
  const moreOpen = more || needsMore;
  const unsaid = missing && instructions.trim() === '';
  /** Create, pressed: first what the form still lacks, each at its field; then `submit`. */
  const press = (anyway = false) => {
    if (problem !== null) {
      setMore(true);
      nextFrame(() => nameRef.current?.focus());
      return;
    }
    if (!anyway && instructions.trim() === '') {
      setMissing(true);
      jobRef.current?.focus();
      return;
    }
    setMissing(false);
    // "Create it anyway" says yes to everything the window says by then, also that the models could not be checked.
    submit(false, readFailed || (anyway && unchecked));
  };
  // Allow everything is on from the start and set under "More": the foot says it before Create is pressed, and leads to the switch.
  const rights = tw(yolo ? 'rights.all' : 'rights.asks');
  const toRights = () => {
    setMore(true);
    nextFrame(() => {
      accessRef.current?.querySelector<HTMLElement>('[role="switch"]')?.focus({ preventScroll: true });
      accessRef.current?.scrollIntoView?.({ block: 'start' });
    });
  };
  // What the window shows from the press on. A Bot made with nothing left to say opens by itself: until then it still starts work.
  const startsWork = sending || openMade !== null;
  const failed = !startsWork && !done && !changing && nameFieldError === undefined && (create.outcome === 'failed' || create.outcome === 'not_sent');
  const maybe = !startsWork && !done && create.outcome === 'pending';
  // On a page the other choice takes this form away with no press of its own: what it held is kept as it goes, but not once its Bot is made.
  const leaves = useRef<OwnForm | null>(null);
  leaves.current = onPage && !done && !madeKey ? { name, offered, instructions, computer, model: keptModel, level: wantLevel, auto, link, yolo, follow, helpers: helperModel, helpersLevel: wantHelperLevel } : null;
  const keepNow = useRef(keep);
  keepNow.current = keep;
  useEffect(() => () => { if (leaves.current && seeded.current) keepNow.current(leaves.current); }, []);
  const holds = startsWork || Boolean(result?.secret);
  useEffect(() => {
    onPage?.onHold(holds);
    return () => onPage?.onHold(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told when it changes
  }, [holds]);
  const attempt = heldAttempt(create) ?? '';
  /** Only looks, sends nothing: a Bot it finds opens (or says what is missing), as after a Create that answered. */
  const checkMade = async () => {
    if (checking) return;
    setUnproved(null);
    setChecking(true);
    try {
      if (!(await create.readBack())) setUnproved(attempt);
    } finally {
      setChecking(false);
    }
  };
  const leftModel = (e: FocusEvent<HTMLDivElement>) => { if (e.relatedTarget !== null && !e.currentTarget.contains(e.relatedTarget)) lastInModel.current = false; };
  const change = () => {
    setChanging(true);
    // A refusal about the model or the sign-in is repaired there; everything else starts at the question.
    nextFrame(() => ((leadField !== undefined && leadField !== 'instructions') || refusedOld || create.code === 'model_unavailable' ? modelRef.current : jobRef.current)?.focus());
  };
  // Without a reason of its own the same Create may simply go through the next time.
  const again = create.outcome === 'not_sent' || failedWhy === undefined;
  const computerPicker = <ComputerPick size="toolbar" label={t('picker.computer.label')} computers={pickRows} more={onePage.data?.complete === false ? { state: 'missing' } : undefined} value={computer} onChange={(id) => { adding.drop(); pickComputer(id); }} placeholder={t('picker.computer.placeholder')} isDisabled={sending || keyLocked} add={adding.add} />;
  const hostNote = adding.waits ? adding.waits : hostWhy ? (hostWhy.kind === 'none' ? t('newBot.host.none') : t(`newBot.host.${hostWhy.kind}`, { name: hostWhy.name })) : undefined;
  const nameField = (
      <TextField
        label={t('newBot.name')}
        description={botIdFromName(name) === name.toLowerCase() ? undefined : t('newBot.nameHelp', { id: botIdFromName(name) || '—' })}
        value={name}
        onChange={setName}
        isDisabled={sending}
        errorMessage={nameFieldError}
        inputRef={nameRef}
        suffix={<IconButton icon="reload" size="sm" label={t('newBot.reroll')} isDisabled={sending} onPress={reroll} />}
      />
  );
  const rest = (
    <ShortRest id="nb-more" label={tw('more')}>
      {!onPage && nameField}
      {/* Both switches stay mounted when the link's status changes. The band says why a link cannot be made, else, with the link
          on, what whoever holds its key can ask the Bot for. */}
      <div ref={accessRef}>
        <Band tone="warn" attach={access} /* noDetails: read from the offer (why a link cannot be given here), or what a link lets people do; nothing was sent */>
          {doorShut || linkUnread ? linkWarn : link ? o('warn') : undefined}
        </Band>
      </div>
      {computer !== undefined && <HelperFollow model={model0 || providerIn ? '' : rows.find((r) => r.spec === model)?.label ?? modelName} combined={combined} follow={follow} onFollow={setFollow} isDisabled={busy} />}
      {computer !== undefined && ownHelpers && (
        <div ref={helpersRef} tabIndex={-1}>
          <ModelSettings key={computer} chooser={mc} value={helperModel} names={modelNames} realm={into} cap={leadCap} onPick={pickHelpers} isDisabled={busy} leave={null} restore={null} think={{ helpersOn: nameOfModel(evNow, helperModel, modelNames.any), levels: helperLevels, value: helperLevel ?? '', onPick: setWantHelperLevel, unset: plan.planModelOf(helperModel) ? 'own' : 'least' }} helpers={{}} />
        </div>
      )}
      <ShortFacts facts={[{ label: tw('sum.realm'), tip: realmLine, value: place.pick ? tw('sum.realm.pick') : into === 'global' ? tw('sum.realm.all') : realmPage ? <Link variant="nav" href={realmPage}><bdi>{placed ?? realmName ?? into}</bdi></Link> : <bdi>{placed ?? realmName ?? into}</bdi> }]} />
    </ShortRest>
  );

  const Frame = onPage ? OnPage : Drawer;
  return (
    <>
    <Frame overlayId="bots-new-bot-drawer" resizeKey="bots-new-bot-own"{...(still ? { className: w.still } : {})}
      isOpen={open}
      onOpenChange={(o) => {
        if (o) return;
        if (backToForm) closeWindow();
        else close();
      }}
      size="sm"
      title={t('newBot.title')}
      why={done || startsWork || failed || maybe ? undefined : t('newbot.intro')}
      figure={<BotFigure slug="plain" size={64} />}
      topNote={done ? 'done' : null}
      dirty={Boolean(result?.secret) || (!done && !picking && !listing && !choose && typed)}
      {...(sending ? {} : { guardParams: ['drawer'] })}
      discardText={result?.secret ? t('secret.closeAsk') : undefined}
      discardLabel={result?.secret ? t('secret.closeNow') : undefined}
      footer={
        choose || startsWork ? undefined : failed ? (
          again
            ? <Foot start={<Button variant="secondary" onPress={change}>{tw('failed.change')}</Button>} submitLabel={t('action.tryAgain')} onSubmit={() => submit(false, sentUnchecked.current)} />
            : <Foot submitLabel={tw('failed.change')} onSubmit={change} />
        ) : maybe ? (
          // No sending again from here: nothing proves that a second Bot is impossible.
          <ShortBase>
            {!onPage && <Button variant="secondary" chip={false} onPress={close}>{tw('close')}</Button>}
            <LostAnswerCheck onCheck={() => void checkMade()} checking={checking} />
          </ShortBase>
        ) : done ? (
          <Foot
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
          <Foot
            submitLabel={submitWord()}
            quiet={planGoes || needsSign || providerIn !== null || unpicked}
            waiting={waiting || signFor !== null}
            // A name that is wrong stops nobody at the button: the press leads to it.
            isDisabled={(!canSubmit && problem === null) || planGoes || hostShut || mailStop !== undefined}
            {...((mailStop ?? planWait) !== undefined ? { disabledReason: mailStop ?? planWait } : {})}
            onSubmit={() => press()}
            start={<ShortMore label={tw('more')} isOpen={moreOpen} controls="nb-more" onPress={() => setMore(!moreOpen)} rights={{ text: rights, name: tw('rights.go', { rights }), onPress: toRights }} />}
            said={
              <>
                {mail !== null && (
                  <Stack gap={3}>
                    <RowNote>{tw('mail.know')}</RowNote>
                    {mailStop !== undefined && <Band tone="warn" /* noDetails: nothing was sent, the line says what comes first */>{mailStop}</Band>}
                  </Stack>
                )}
                {!computer && hostWhy?.kind === 'none' &&<FreePlanAvailability compact />}
                {unsure && <FreePlanAvailability compact onRefresh={unsure.refresh} mode={unsure.mode} />}
                {!computer && !hostWhy && !unsure && (noneYet
                  ? <Row gap={4} wrap><PanelHint icon="computer">{t('list.noComputer.title')}</PanelHint><TextButton onPress={adding.add?.onPress ?? (() => followPageLink(toComputers, go))}>{t('list.noComputer.action')}</TextButton></Row>
                  : <PanelHint icon="computer">{t('newbot.chooseHost')}</PanelHint>)}
                {create.outcome === 'not_sent' && <OutcomeBanner kind="failed" title={t('newBot.notSent')} body={t('newBot.notSentBody')} />}
                {create.outcome === 'failed' && (footerFailedWhy !== undefined || !nameFieldError) && <OutcomeBanner kind="failed" title={t('newBot.failed')} body={footerFailedWhy} />}
              </>
            }
          />
        )
      }
    >
      {step ? <FreePlanAvailability size="sm" title={t('list.computerRequired')} request onRefresh={step.refresh} mode={step.mode} />
      : <Stack gap={4}>
        {/* No answer came: one bar over the form, which stays as it was sent. This computer's Create is held until it is known; with
            another computer picked, a Bot is free to be made there. */}
        {maybe && (
          <>
            <GoesOn pending />
            <LostAnswer sent={tw('lost.sent', { computer: computerName })} found={unproved === attempt ? tw('lost.notYet') : null} attempt={attempt} onStop={dismiss} />
          </>
        )}
        {startsWork ? (
          <>
            <GoesOn busy={sending} />
            <ShortSight picture={<BotFigure slug="plain" size={96} air />} title={tw('starts', { name: name.trim(), computer: computerName })}>
              {sentLink ? <StepHeader states={states} withLink running={sending} /> : <Spinner />}
            </ShortSight>
          </>
        ) : failed ? (
          <ShortSight still picture={<BotFigure slug="plain" size={96} air />} title={tw('failed', { name: name.trim() })} line={[failedWhy ?? (create.outcome === 'not_sent' ? t('newBot.notSent') : undefined), tw('failed.kept')].filter(Boolean).map((x) => String(x).replace(/\.?$/, '.')).join(' ')} />
        ) : done ? (
          <>
            {stop !== null && <StepHeader states={states} withLink={sentLink} running={false} />}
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
              <PlanWindow member={planMember} target={mc.target} realm={into} computer={mc.name} screen={PlanScreen} titled use="bot" onReady={() => mc.catalogue.retry()} />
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
        ) : (
          // Any other field of the form that takes the keyboard ends "last in the model part".
          <div onFocus={inForm}>
            <ShortForm>
              {!onPage && onShelf().length > 0 && <StartFrom value="own" focus={still} onChange={tryWay} isDisabled={locked} />}
              <Stack gap={2}>
                <ShortAsk
                  label={tw(onPage ? 'job.here' : 'job')}
                  error={unsaid ? tw('job.missing') : textProblem ? t(`newBot.instr.${textProblem}`) : undefined}
                  way={unsaid ? <TextButton onPress={() => press(true)}>{tw('job.anyway')}</TextButton> : undefined}
                  edge={
                    <>
                      <div ref={modelRef} tabIndex={-1} id="nb-model" onFocus={inModel} onBlur={leftModel}>
                        {computer !== undefined && <BotModel small names={{ model: tw('set.model'), level: tw('set.level') }} key={`${computer}|${into}`} label={tw('model')} chooser={mc} value={providerIn || providerOnly ? undefined : model} name={modelName} unset={t('newBot.model.inherit')} realm={into} cap={leadCap} level={level ?? ''} levels={levelOwn === true} onPick={onChoose} onLevel={onLevel} onConnect={connectHere} leave={leave} restore={trip} onWindow={onWindow} onList={setListing} shut={shut} isDisabled={busy || keyLocked} />}
                      </div>
                      <ShortNamed name={tw('set.on')}>{computerPicker}</ShortNamed>
                      {onPage && instructions === '' && !busy && !maybe && <div className={w.use}><Button size="sm" variant="secondary" chip={false} aria-label={tw('job.use.this')} onPress={() => { say(egShown); jobRef.current?.focus(); }}>{tw('job.use')}</Button></div>}
                    </>
                  }
                >
                  <TextField aria-label={tw(onPage ? 'job.here' : 'job')} placeholder={egShown} multiline rows={4} value={instructions} onChange={say} isDisabled={busy && !maybe} isReadOnly={maybe} isInvalid={unsaid || textProblem !== null} inputRef={jobRef} />
                </ShortAsk>
                {hostNote !== undefined && <RowNote>{hostNote}</RowNote>}
              <div ref={signRef} onFocus={inModel} onBlur={leftModel}>
                <Stack gap={2}>
                  <ModelNotes unread={computer !== undefined && !unchecked && !waiting && rows.some((r) => r.why === 'unread') && !mc.catalogue.reading ? mc.catalogue.retry : undefined} status={providerIn ?? (planStep || toPick ? undefined : planPick(planWord, planNaming))} />
                  {signIn}
                  {auto && first.instead && computer !== undefined && !unchecked && (
                    <RowNote><ModelInstead of={{ model: first.instead.name, computer: computerName, free: modelNames.free, why: lastCant ? 'cant' : first.instead.why, onPress: repair }} /></RowNote>
                  )}
                  {waiting ? (
                    <Row gap={2} align="center">
                      <Spinner />
                      <RowNote>{t('newBot.model.waiting', { computer: computerName })}</RowNote>
                    </Row>
                  ) : unchecked ? (
                    // After a press, Try again goes on with the Create that was pressed; before one it only reads again.
                    <Unchecked computer={computerName} free={model === DEFAULT_MODEL ? modelNames.free : undefined} error={readErr} onRetry={() => (shownWhy ? waitForRead(true) : void mc.catalogue.pressRetry())} />
                  ) : (
                    shownWhy && shownWhy !== 'lost' && (
                      <Row gap={2} wrap align="center">
                        <RowNote>{shownWhy === 'needs_setup' ? t('newBot.model.setup', { model: modelName, computer: computerName, button: tp('model.all') }) : whyText(t, shownWhy, modelName, computerName)}</RowNote>
                        {shownWhy === 'needs_consent' && <TextButton onPress={consent}>{t('model.useAnyway')}</TextButton>}
                      </Row>
                    )
                  )}
                  {/* Whether this computer can run a Bot on a plan could not be read: said only where a plan's model is chosen. */}
                  {computer !== undefined && planMember && leadCap === null && <RunsOnCapFailed cap={leadCap} computer={computerName} computerId={computer} onRetry={leadCapRetry} />}
                </Stack>
              </div>
              </Stack>
              {hostShut && <ComputerReads failures={[{ id: aloneOn.id, name: aloneOn.name, error: aloneOn.readError }]} />}
              {aloneLogin.out && aloneOn && <WorkAlone key={aloneOn.id} computer={aloneOn} computers={computers} login={aloneLogin} />}
              {onPage && <div className={w.called}><Face kind="bot" name={name.trim() || '?'} size={32} />{nameField}</div>}
              {moreOpen && rest}
            </ShortForm>
          </div>
        )}
      </Stack>}
      <ConfirmDialog
        overlayId="bots-new-bot-autoapprove"
        sign="shield"
        isOpen={askYolo}
        onOpenChange={setAskYolo}
        title={t('allow.confirmTitle')}
        body={t('allow.confirmBody')}
        // The switch only changes the form: Create Bot makes it (the first line says so).
        consequences={allowConfirmLines(t, 'create')}
        confirmLabel={t('allow.confirmDraft')}
        onConfirm={() => {
          if (!askYolo) return;
          setYolo(true);
          setAskYolo(false);
        }}
      />
      {/* Back in the browser or on a phone, and an address of this page without the form, is the list's own Back while the
          form has typed text; the AI page trip passes. */}
      {backToForm && <NavGuard params={['drawer']} onBlock={(_go, stay) => { stay(); closeWindow(); }} />}
    </Frame>
    {onPage && !startsWork && !failed && !done && !maybe && !choose && (
      <>
        <div className={w.starters}><Starters items={CARDS.map(([id, sign]) => ({ id, sign, words: id === 'disk' ? tw('go.disk', { computer: computers.find((c) => c.id === computer)?.name || t('plan.computer') }) : tw(`go.${id}`) }))} draft={instructions} onWords={say} box={jobRef} taken={onPage.taken} isDisabled={busy} /></div>
        {onPage.after}
      </>
    )}
    {open && <Beside panel={adding.panel} />}
    </>
  );
}
