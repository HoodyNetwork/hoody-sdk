// New: /ai on desktop and /ai/new at every size. At the top the choice of the two, an agent or a Bot (start/Kinds, start/useKind), with
// one text for both. For a Bot the page shows the form of the New Bot window itself (pages/bots NewBotHere); all below is the agent's
// chat: "What should we do?", the composer with its agent, model and Options chips, first tasks, and where the chat will run.
//
// - The chat will run on the top bar's computer, in its realm: one realm (a chat runs in one), never All realms. Under All
//   realms the one rule for every new chat decides (kit/chat useRealmPlace): Global for a computer in no realm, its realm for
//   one in one; for a computer in several the choice stands above the box, and Send opens it while none is chosen. Once a chat
//   starts it lives on its own reference (computer handle, realm, session), never on the top bar.
// - The composer is the kit's (kit/agent/Composer). Its chips: the agent (opens the agent picker, AgentPicker.tsx), the
//   model (opens the model chooser) and Options (Options.tsx: folder, approvals).
// - The agent: until the person picks one, a new chat works on this computer, on the agent the computer reports as its
//   configured default (General as shipped). Just chat is one press away (the strip, the picker). A pick is the
//   person's own and is remembered.
// - Agent and approvals are remembered per account (hub_ai_new_v1), the model and how hard it thinks with every other place that starts
//   something (kit lastModel); the folder is not. A remembered model that cannot be used is said, never started on. The
//   first run has Hoody models with Default approvals; the realm's default backend (GET /acp/default) preselects Runs
//   with until the person picks one.
// - A link may name the agent (`/ai/new?agent=<name>`, an agent page's "New chat with this agent"): New chat starts on it
//   until the person picks another agent. A name this computer does not offer, or text that is no agent name, falls back
//   to the usual agent with a note saying the linked one was not found. The link never changes what is remembered.
// - Starting a chat: Send hands the first message and the choices to the kit's starter (useStarter), which runs the one
//   start path Ask has (create keyed and journaled, then the first message), behind its door; nothing here sends by
//   itself. The screen goes to the chat only once the start is `opened` (the agent proved the session). Waiting and
//   starting say so and keep Send off; an unknown start says it may have been made, with Check again (a read, never a
//   second start) and Stop tracking; never "started" or "not sent" without proof. Leaving the screen never cancels a start.
// - Approvals, said before Send: under Default the page says what the start itself does (the starter's `auto`): where a new chat
//   starts with Allow everything switched on, the Options chip and the Approvals row say so, by the name the chat's own approvals
//   chip shows; they say the chat asks only where it will. The page changes nothing a start does.
// - The model chip opens the one list of models (kit/pick ModelField), a plan's models among them. A plan that cannot answer yet is
//   seen to on this page: signed in under its row, or only switched on for this realm (core plan job: it reads first).
//   Send does the same for a remembered plan and then goes on by itself, only with the form as it was pressed; a change of the
//   form ends that wait and the message stays in the box. "Not known" never stops anybody.
// - A chosen plan is never answered by a Hoody model without a word: a plan that is signed out is said above the composer, and
//   "Use Hoody Free this time" is the person's own press, for this one chat, never remembered.
// - The message is kept in memory (draftKeep.ts) when the person looks at another page and comes back.
import { MAX_TEXT } from '@ask/io';
import { agent, computerSel, plan, providers, usePrefUpdate, useCurrentComputer, useRealms } from '@core';
import {
  ActionMenu, Band, Beside, Button, CardScope, ChatModelDrawer, ComputerRequired, ErrorState, followPageLink, formatBytes, formatDateTime, formatNumber, IconButton, LinkButton, PageLinkTo, RowNote, SignText, Skeleton, Stack, TextButton, ThinkLevel, composerCount,
  choseModel, composerPlain, levelsWhy, modelLevels, useLastModel, modelName as nameOfModel, planStands, SrOnly, agentLogin, agentSignedOut, startPlan, useGo, usePathname, useModelCatalogue, usePageLink, usePlanJob, usePlanNaming, usePlanStep, usePlanView, useSearchParam, useServerTips, useShellData, useStarter, useStrings, useWindow, type ComposerNote, type StartAt, type ThinkingLevel,
} from '@kit';
import type { ConnectAt } from '@kit/agent/ChatModelDrawer';
import { planPressed, type PickModel } from '@kit/pick';
import listStrings from '@kit/pickers/ModelPick.strings.en.json';
import { StartModelBox } from '../../../ask/panel/ModelBox';
import type { MenuList } from '@kit/overlays/Menu.model';
import { type ComponentProps, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { AgentSignIn, useAgentSignIn, useSignedInSaid, type SignInComp } from '@app/AgentSignIn';
import { Area, Areas, LookPage, PageLead, Rows, ThingRow } from '@kit/look';
import { PlanScreen } from '../../board/links';
import { links as computerLinks } from '../../computers/links';
import { links as schedules } from '../../schedules/links';
import { useNewAgent } from '../agents/beside';
import { useAgents } from '../agents/data';
import { useCatalogue } from '../agents/toolsData';
import { useAiRealm } from '../aiRealm';
import { chatLink, folderLink, links, skillsFromChat } from '../links';
import { useComputer } from '../data';
import { useAiChats, useRealmName, type AiChats } from '../parts/Pane';
import aiStrings from '../strings.en.json';
import paneStrings from '../parts/Pane.strings.en.json';
import { AgentPicker } from './AgentPicker';
import { useArrivalFocus } from './arrivalFocus';
import { useClaude, useFolders } from './data';
import { chatBegun } from '../parts/data';
import { chatOpened, useDraft } from './draftKeep';
import { dropSent, takeSent } from './goOn';
import { addFiles, dismissRefused, filesBack, filesDone, filesTook, removeFile, startParts, useStartFiles } from './filesKeep';
import { attach as A } from '@ask/io';
import convStrings from '../parts/Conversation.strings.en.json';
import { useSlashCommands, type SlashCommand } from '../parts/slashCommands';
import { SkillPanel, useSkillBeside } from '../parts/slashSkills';
import { seesNoPictures } from '../seesPictures';
import { mentionsKept } from '@kit/mention/mention.kept';
import { ownWords, useMentionHost, withMentions } from '../../mention/links';
import { useMentionFiles } from '../parts/mentionFiles';
import {
  FIRST, PREF_KEY, agyEffortOf, agyModelOf, approvalsStart, claudeModelFor, defaultAgent, defaultModel, folderChoices, folderName, folderOk, linkedAgent, memberOf, noModelFor, onComputer, parseRemembered, pickedLast, pickedOn, planModelGone, preselectOf, reconcileAgent, startOptsOf, withPicks, type AgentPick,
  type Approvals, type Choices, type Picks, type Remembered, type RunsWith,
} from './logic';
import { FolderDialog, OptionsDrawer } from './Options';
import approvalModes from '@kit/agent/ApprovalMode.strings.en.json';
import scheduleAsk from '@kit/scheduleAsk.strings.en.json';
import strings from './NewChat.strings.en.json';
import crewStrings from '../crew/crew.strings.en.json';
import { useDoors } from '../crew/Shelf';
import k from '../crew/crew.module.css';
import { MessageBox, useRealmPlace } from '../../../kit/chat';
import { BotPitch, NewBotHere } from '../../bots/links';
import { beside } from '../../../kit/chat/before/before.pure';
import { Starters } from '../../../kit/chat/before/Starters';
import { Else, useStartWords } from './start/Else';
import { useAgain, useAgentExample, useAgentStarters } from './start/useAgain';
import { Kinds } from './start/Kinds';
import { useKind } from './start/useKind';
import startStrings from './start/start.strings.en.json';
import n from './start/start.module.css';

/** The preference key (core/registry.ts and shared.js AUTH_STORAGE_REGISTRY): agent, approvals, runs with. */
export { PREF_KEY };
/** The most a first message may be, in code points: the chat engine's own limit, which refuses a longer start. */
const MAX = MAX_TEXT;
/** How long Send must wait before its reason stands above the box: a shorter wait would only flash. */
const WHY_AFTER_MS = 700;
const RE24 = /^[0-9a-f]{24}$/;

export function NewChat() {
  const tp = useStrings(paneStrings);
  const t = useStrings(strings);
  const c = useAiChats();
  const start = useStartWords();
  const pick = useKind();
  // No computer at all: the heading says what AI needs (there is nothing to pick), above the shell's choices.
  const noneAtAll = useShellData().computers.length === 0;
  // One arrival per path of this view: the composer's focus is tried once per path, whatever remounts below.
  const arrival = useRef<string | null>(null);
  if (!c) {
    const needs = noneAtAll ? tp('noComputer.needs') : tp('noComputer.title');
    const state = (
      <>
        {pick.both && <div className={n.stage}><Kinds kind={pick.kind} onChoose={pick.choose} panelId="new-needs" /></div>}
        {/* The shell's no-computer state: these words for the pick, its own once the account has no computer at all. The state says
            the title, the surface around it none. */}
        <section id="new-needs" className={k.surface} aria-label={needs}>
          <CardScope><ComputerRequired inline state="none" title={needs} body={tp('noComputer.body')} /></CardScope>
        </section>
      </>
    );
    return (
      <LookPage form>
        <PageLead title={start?.title ?? t('title')} sign="chat" />
        {/* With no server neither a Bot nor an agent can be begun: the choice between them goes too. That part is loaded only for an
            account with no computer; with one there is only something to pick. */}
        {noneAtAll ? <Suspense fallback={<Skeleton rows={4} />}><BotPitch chat before={state} /></Suspense> : state}
      </LookPage>
    );
  }
  return <NewChatOn c={c} arrival={arrival} pick={pick} />;
}

const NO_BUILTINS: readonly SlashCommand[] = [];
/** A plan's state that could not be read or told: the model list offers the read again. */
/** A plan the list must not call signed in or out. */
const BLIND = { connected: undefined, unread: true };
/** The places whose last start was a repeated message (useAgain), also after another page was looked at. Not sent, it has no "Send it now":
 *  that would go with what this page has chosen. The clock repeats it again, and says how; Send sends what stands in the box, with the
 *  choices beside it. */
const repeated = new Set<string>();
const unread = (cc: { state: string } | null): boolean => cc !== null && (cc.state === 'unknown' || cc.state === 'check_failed' || cc.state === 'sign_in_unknown');

function NewChatOn({ c, arrival, pick }: { c: AiChats; arrival: MutableRefObject<string | null>; pick: ReturnType<typeof useKind> }) {
  const isBot = pick.kind === 'bot';
  // The Bot's part of the page is making one, or shows a key that is shown once.
  const [botHolds, setBotHolds] = useState(false);
  const botForm: ComponentProps<typeof NewBotHere>['form'] = useRef(null);
  const taken = useRef('');
  const panelId = useId();
  const t = useStrings(strings);
  const ts = useStrings(startStrings);
  const startWords = useStartWords();
  const sa = useStrings(scheduleAsk);
  const ta = useStrings(aiStrings);
  const starters = useAgentStarters(c.computerName.trim() || ta('name.computer'));
  const tp = useStrings(paneStrings);
  const tm = useStrings(approvalModes);
  const tk = useStrings(crewStrings);
  const tl = useStrings(listStrings);
  const go = useGo();
  const shell = useShellData();
  const realmName = useRealmName();
  const computersLink = usePageLink('computers');
  const target = useCurrentComputer();
  const comp = useComputer();
  const computer = c.computerName;
  const mine = comp.data && comp.data.id === c.at.target.container.id ? comp.data : null;
  // A record that names no realms (or one kept from before a failed read) proves none: the line above the box says so, never Global.
  const [startsNow, setStartsNow] = useState(false);
  // A folder's page leads here with its folder and, under All realms, its realm, for the computer it is on (folders/home/start.ts).
  const [folderParam] = useSearchParam('folder');
  const [folderOn] = useSearchParam('on');
  const [folderRealm] = useSearchParam('in');
  const ledHere = folderOn === c.at.target.container.id.slice(-12);
  const inRealm = useRealmPlace({
    computer: { id: c.at.target.container.id, name: computer }, realms: mine ? mine.realmIds : comp.isError ? null : undefined,
    from: ledHere ? folderRealm : null,
    onRetry: () => void comp.refetch(), isDisabled: startsNow,
  });
  const realm = inRealm.realm ?? 'all';
  const realmPending = inRealm.place.is === 'reading';
  /** In several realms, none chosen: Send opens the choice. */
  const toChoose = inRealm.place.is === 'choice' && inRealm.realm === null;
  const one = realm === 'global' || RE24.test(realm);
  const row = shell.computers.find((x) => x.id === c.at.target.container.id);
  // Its server as people call it: shown only, never an address.
  const serverShown = useServerTips()(c.at.target.container.id).tip?.[0];
  const stopped = row?.running === false;
  // The agent on this computer may be read: one realm and a running computer. Every read and every retry checks it.
  const readable = one && !stopped;

  // A pick made while the saved choices still open is stored once they are open (usePrefUpdate), never lost.
  const { value: savedAll, update: save, status: prefStatus } = usePrefUpdate<Remembered>(PREF_KEY, parseRemembered);
  const cidNow = c.at.target.container.id;
  // The model chosen last anywhere in the Hub, and how hard it thinks (kit lastModel): a new chat starts with both. What New chat kept
  // for a computer itself, before there was that one memory, counts only while it is empty.
  const lastChosen = useLastModel(cidNow);
  const kept = useMemo(() => (lastChosen ? pickedLast(cidNow, lastChosen) : pickedOn(savedAll, cidNow)), [lastChosen, savedAll, cidNow]);
  const saved = useMemo(() => onComputer(lastChosen && kept ? { ...savedAll, on: [kept] } : savedAll, cidNow), [lastChosen, kept, savedAll, cidNow]);
  // This page's own picks win over the saved ones, field by field: they apply here at once, also when this browser cannot
  // store them, and only the fields picked are written over the saved value once it is open (withPicks), so a pick made
  // while it still opens never replaces the others with first-run defaults.
  const [allPicks, setPicks] = useState<Picks | null>(null);
  // The computer the model was picked on: another one with a pick of its own starts on that.
  const [pickedAt, setPickedAt] = useState(cidNow);
  const picks = useMemo<Picks | null>(() => {
    if (!allPicks || pickedAt === cidNow || !kept) return allPicks;
    const { runsWith: _, model: __, ...rest } = allPicks;
    return rest;
  }, [allPicks, pickedAt, cidNow, kept]);
  const claude = useClaude(readable ? realm : '');
  // Until the person picks one, the realm's default backend preselects Runs with (only a stored pick is theirs).
  const preselect: RunsWith = preselectOf(saved, claude.preferClaude, claude.preferAgy ?? null);
  const stored = picks ? withPicks(saved, picks, preselect) : saved;
  // A membership opened from an agent is for this chat only. It never writes a preference by following a link.
  const [requestedAccount] = useSearchParam('membership');
  const [agentParam, setAgentParam] = useSearchParam('agent');
  const requested = agentParam && (requestedAccount === 'claude' || requestedAccount === 'antigravity') ? requestedAccount : null;
  const wanted: RunsWith = picks?.runsWith ?? requested ?? (picks ? stored.runsWith : preselect);
  // "Use Hoody Free this time": the person's own press, for the next chat only. Never remembered; a pick or a start ends it.
  const [once, setOnce] = useState(false);
  const runsWith: RunsWith = once ? 'hoody' : wanted;
  // The folder and the model are this computer's (its folders and catalogue are its own), read from its very first render: another
  // computer starts in its home folder, on the model last picked there. A model picked on this page is '' until it is.
  // Antigravity's effort is this computer's too ('' = its own default, null = not picked on this page).
  type Placed = { cid: string; folder: string | null; models: Record<RunsWith, string>; agyEffort: string | null };
  const led = ledHere && typeof folderParam === 'string' && folderOk(folderParam) ? folderParam : '';
  const blank = (): Placed => ({ cid: cidNow, folder: led, models: { hoody: '', claude: '', antigravity: '' }, agyEffort: null });
  const [placed, setPlaced] = useState<Placed>(blank);
  const here = placed.cid === cidNow ? placed : blank();
  const folder = here.folder;
  const keptHoody = here.models.hoody === '' && kept?.runsWith === 'hoody' ? kept.model : '';
  const models = { ...here.models, hoody: here.models.hoody || keptHoody || defaultModel('hoody') };
  const setAgyEffort = (e: string) => setPlaced((p) => ({ ...(p.cid === cidNow ? p : blank()), agyEffort: e }));
  // How hard another model than Antigravity's thinks is that model's too: another model starts on its own setting ('').
  const [level, setLevel] = useState<{ cid: string; spec: string; level: string }>({ cid: cidNow, spec: '', level: '' });
  const setFolder = (f: string | null) => setPlaced((p) => ({ ...(p.cid === cidNow ? p : blank()), folder: f }));
  const setModels = (f: (m: Record<RunsWith, string>) => Record<RunsWith, string>) =>
    setPlaced((p) => { const b = p.cid === cidNow ? p : blank(); return { ...b, models: f(b.models) }; });
  // In the chat's realm (above), as every read here: under All realms the context's realm is 'all', which GET /agents refuses unsent.
  const agents = useAgents(readable, realm);
  const cat = useCatalogue(readable);
  const folders = useFolders(readable ? target : null, readable ? realm : '');
  // The "/" menu: the skills the picked folder sees; a new chat has no built-in to offer yet (nothing to compact).
  const slashAt = readable && target ? { target, realm, cwd: folder } : null;
  const pageRealm = useAiRealm();
  const realmPin = useRealms().pinned;
  // "New skill" and a look at one that is not trusted, beside the message (slashSkills.tsx).
  const skills = useSkillBeside(`${cidNow}|${realm}`, slashAt, computer, skillsFromChat(links.newChat, realm, pageRealm.deciding ? '' : pageRealm.realm, realmPin !== null));
  const slash = useSlashCommands(slashAt, NO_BUILTINS, undefined, undefined, skills.doors);
  // The "@" picker: files under the picked folder (none while the folder is the default, not yet named).
  const mention = useMentionFiles(readable && target && folder ? { target, folder } : null);
  // The person's own pick; a remembered agent the computer no longer offers (gone, or product-owned now) is no pick.
  const own = stored.agent === null ? null : reconcileAgent(stored.agent, agents.rows);
  // With no pick of their own a new chat works on this computer: the computer's configured default agent.
  const usual = own ?? defaultAgent(agents.rows);
  // The agent a link names wins over the usual one while it is offered here (the router may hand a number: read as text).
  const linkRaw = agentParam === undefined || agentParam === '' ? null : String(agentParam);
  const linked = linkRaw === null ? null : linkedAgent(linkRaw, agents.rows);
  const agentPick = linked?.pick ?? usual;
  const dropped = linked === null && own === null && stored.agent?.kind === 'other' ? stored.agent.name : null;
  // The model chip's catalogue: read while the chooser is open, and once for the chip's name and the no-model state. Its Claude
  // part (GET /acp/agents, the computer's agent) names the plan's models; it is asked in the chat's realm, as every read here.
  const wantSpecs = useMemo(() => [models.hoody].filter(Boolean), [models.hoody]);
  const mc = useModelCatalogue(readable ? target : null, { wanted: wantSpecs, claude: true, ...(one ? { realm } : {}) });
  const claudeModels = mc.evidence?.claude?.state === 'ok' ? mc.evidence.claude.value.models : null;
  // A plan's model: this page's pick, else the remembered one, while the computer lists it.
  const planPick = (m: plan.PlanMember) => models[m] || (stored.runsWith === m ? stored.model ?? '' : '');
  // What a chat on that plan starts on: the person's pick, else that plan's model which is this computer's default for new chats.
  const usualOf = (m: plan.PlanMember) => (m === 'claude' ? claude.claudeStart : claude.agyStart) ?? '';
  const startsOn = (m: plan.PlanMember) => planPick(m) || usualOf(m);
  // An Antigravity model the computer's agent no longer lists is not started: Antigravity's own default is. While the agent names no
  // models (not read yet, or signed out) nothing speaks against the pick, and it goes out as kept.
  const agyPick = startsOn('antigravity');
  const agyUnlisted = !claude.agy?.info?.models?.length && !!plan.planModelOf(agyPick)?.model;
  // One picked on this page was in the list a moment ago: the slower read of the plan never turns it into another model.
  const agyModel = agyModelOf(agyPick, claude.agy ?? null) === null && agyPick !== models.antigravity && !agyUnlisted ? '' : agyPick;
  // Its effort likewise: one the agent does not list for it is not sent, once it names efforts, or models without any.
  const agyWanted = here.agyEffort ?? (kept?.runsWith === 'antigravity' ? kept.level ?? '' : '');
  const agyJudged = !!claude.agy?.info?.efforts.length || (!!claude.agy?.info?.models?.length && plan.planAnswers(claude.agy) === true);
  const agyEffort = agyJudged ? agyEffortOf(agyWanted, claude.agy ?? null) : agent.AGY_EFFORTS.find((e) => e === agyWanted) ?? '';
  // A remembered Hoody model this computer cannot use any more (its provider signed out, or gone from the list) is not started on: the
  // free model stands in the box, and a line says why. It is not forgotten: it is back once it can be used.
  const keptReady = keptHoody && keptHoody !== providers.FREE && mc.evidence ? providers.readinessOf(mc.evidence, keptHoody) : 'unknown';
  const keptOff = keptReady === 'gone' || keptReady === 'needs_key' ? keptReady : null;
  const hoodyModel = keptOff ? providers.FREE : models.hoody;
  // One the list no longer has is said without its provider's part ("gpt-5", not "openai/gpt-5").
  const keptNamed = nameOfModel(mc.evidence, keptHoody, keptHoody);
  const keptName = keptNamed === keptHoody ? keptHoody.slice(keptHoody.lastIndexOf('/') + 1) : keptNamed;
  // Automatic review for this start only (Options): off until picked here, never remembered, so no chat starts reviewed by surprise.
  // It is this computer's pick (another computer starts with it off) and it ends with the start that took it (opened).
  const [reviewOn, setReviewOn] = useState<{ cid: string; on: boolean; by: string }>({ cid: cidNow, on: false, by: '' });
  const autoReview = reviewOn.cid === cidNow && reviewOn.on;
  /** The model that reviews ('': the agent picks one): this computer's pick too. */
  const reviewer = reviewOn.cid === cidNow ? reviewOn.by : '';
  // Off forgets its model: on again from the box's menu, which names none, it is Automatic.
  const setAutoReview = (on: boolean) => setReviewOn({ cid: cidNow, on, by: on ? reviewer : '' });
  const model = runsWith === 'antigravity' ? agyModel : runsWith === 'claude' ? claudeModelFor(startsOn('claude'), claudeModels) : once ? providers.FREE : hoodyModel;
  // How hard it thinks, beside the model: the levels the model in use takes (none: no control), and the one picked for this start. An
  // agent that does not say it takes a level with a new chat would drop it: none is offered there, but for Antigravity's own.
  const listed = runsWith === 'antigravity' ? claude.agy?.info?.efforts ?? []
    : modelLevels(mc.evidence, runsWith === 'claude' ? model || plan.planSpec('claude', '') : model);
  const thinkLevels = runsWith === 'antigravity' || claude.takesLevel === true ? listed : [];
  const thinkOff = levelsWhy(mc.evidence, runsWith === 'hoody' ? model : model || plan.planSpec(runsWith, ''), listed, runsWith === 'antigravity' || claude.takesLevel);
  const levelOf = `${runsWith}|${model}`;
  // The model as the person picked it: '' for a plan none was picked of.
  const chosen = runsWith === 'hoody' ? model : planPick(runsWith);
  const keptLevel = !once && kept?.runsWith === runsWith && kept.model === chosen ? kept.level ?? '' : '';
  const levelNow = level.cid === cidNow && level.spec === levelOf ? level.level : keptLevel;
  // Levels that were not read say nothing against the kept one: it goes out as kept, and the computer's agent judges it. A plan's are
  // read only once it can answer and names its models, a Hoody model's once its own row is there; an agent known to take none gets none.
  const levelsRead = listed.length > 0 || (mc.evidence !== null && (runsWith === 'claude'
    ? !!claudeModels?.length && providers.readinessOf(mc.evidence, plan.planSpec('claude', '')) === 'ready'
    : mc.evidence.catalogue.state === 'ok' && providers.readinessOf(mc.evidence, model) !== 'unknown'));
  const levelPick = claude.takesLevel === false ? '' : (levelsRead ? listed : agent.EFFORTS).find((l) => l === levelNow) ?? '';
  const thinkPick = runsWith === 'antigravity' ? agyEffort : levelPick;
  const setThink = (l: string) => {
    if (runsWith === 'antigravity') setAgyEffort(l);
    else setLevel({ cid: cidNow, spec: levelOf, level: l });
    // Free for this one time is not remembered, nor is what stands in for a model that is away.
    if (!once && !keptOff) choseModel(chosen, l, nameOfModel(mc.evidence, chosen, ''));
  };
  const choices: Choices = { agent: agentPick, folder, approvals: stored.approvals, runsWith, model, ...(runsWith === 'antigravity' ? { effort: agyEffort } : { level: levelPick }), autoReview, reviewer };
  // What is remembered is the person's own pick (`own`; none stays none), never a link's agent or the computer's default.
  // Once the saved value is open, a pick also stores the shown agent (a remembered one no longer offered is dropped then);
  // while it opens, only the picked field is kept, applied onto the value when it opens.
  const prefOpen = prefStatus !== 'loading';
  const remember = (next: Picks, hoodyPick = '', picked = '') => {
    const all: Picks = { ...(prefOpen && !('agent' in next) ? { agent: own } : {}), ...(picks ?? {}), ...next };
    setPicks(all);
    const first = preselect;
    // Nobody has picked a model of the plan: another pick does not save the plan along with it.
    const saved: Picks = { ...all };
    if (toPick && next.runsWith === undefined) {
      delete saved.runsWith;
      delete saved.model;
    }
    const runs = next.runsWith;
    if (runs === undefined) return save((prev) => withPicks(prev, saved, first));
    setPickedAt(cidNow);
    // A model starts on the level pressed with it, else on its own, unless it is the one that stood here; Google's level is the plan's,
    // not a model's.
    const spec = runs === 'hoody' ? hoodyPick : next.model ?? '';
    const same = runs === runsWith && (runs === 'antigravity' || spec === chosen);
    save((prev) => withPicks(prev, saved, first));
    choseModel(spec, picked || (same ? thinkPick : ''), nameOfModel(mc.evidence, spec, ''));
  };

  const catalogueFailed = cat.isError || cat.data === null;
  const retryReads = readable
    ? () => {
        agents.retry();
        void cat.refetch();
      }
    : undefined;
  // The agent's platform login is gone: the same sign-in line as the chat list's, above the message box (on a phone the list is
  // not beside it). Kept here, above what a re-read can take away; the line stays while a read is out, in the same words. An older
  // agent does not say whether it is signed out: `unsure`, until one of the two reads knows.
  const loginSays = [agentLogin(c.chats.error), readable ? agentLogin(agents.error) : null];
  const [unsure, setUnsure] = useState(false);
  const unsureNow = loginSays.includes('signedOut') ? false : loginSays.includes('unsure') || unsure;
  if (unsureNow !== unsure) setUnsure(unsureNow);
  const signInComp = useMemo<SignInComp>(() => ({ id: cidNow, name: computer, agent: { writer: false, writerWhy: 'login', signIn: 'offer', unsure: unsureNow } }), [cidNow, computer, unsureNow]);
  const signedInSaid = useSignedInSaid(computer, async () => {
    const ready = await c.chats.reread();
    if (ready) retryReads?.();
    return ready;
  });
  const signInState = useAgentSignIn(signInComp, null, signedInSaid);
  const [outOn, setOutOn] = useState<string | null>(null);
  const outNow = agentSignedOut(c.chats.error) || (readable && agentSignedOut(agents.error)) || (outOn === cidNow && c.chats.isPending);
  if (outNow !== (outOn === cidNow)) setOutOn(outNow ? cidNow : null);
  const agentOut = outNow && !stopped;
  const [optionsOpen, setOptionsOpen] = useWindow('chat-options');
  const [modelOpen, showModel] = useWindow('chat-model');
  const [folderOpen, setFolderOpen] = useWindow('chat-folder');
  /** "Set up this chat": open or folded by the person; null until they (or a missing account) said so. */
  const [setup, setSetup] = useState<boolean | null>(null);
  const [windowAsked] = useSearchParam('win');
  // The phone's chat list leads here with the set-up open (crew/Arrive.tsx).
  const [setupAsked] = useSearchParam('setup');
  // A plan can finish in the background while another window holds the address.
  /** What was pressed in the model list that needs a sign-in or a key; null: the picked model's own plan. */
  const [modelAt, setModelAt] = useState<ConnectAt | null>(null);
  const setModelOpen = (open: boolean) => {
    if (open !== modelOpen) showModel(open);
  };
  // The files that go with the first message, under the rules of any message (filesKeep.ts).
  const tc = useStrings(convStrings);
  const { files: atts, refused: attRefused, reading: attReading } = useStartFiles();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const arrived = useArrivalFocus(arrival, usePathname(), inputRef);
  // The person stopped tracking an unknown start: nothing more is said about it here (the chat list shows it if it was made).
  const [untracked, setUntracked] = useState(false);
  // The draft a start was refused for (sent nothing): its note stays until the draft changes or Send is pressed again.
  const [refusedFor, setRefusedFor] = useState<string | null>(null);
  const [unlinked, setUnlinked] = useState(false);

  // The start goes to the top bar's computer in the chat's realm (above), only while the agent there may be asked (one realm, running).
  const cid = c.at.target.container.id, pid = c.at.target.project.id, server = c.at.target.container.server_name;
  const startAt = useMemo<StartAt | null>(() => (readable && c.handle ? { computer: { project: pid, id: cid, name: computer, server }, realm } : null), [readable, c.handle, pid, cid, computer, server, realm]);
  const { starter, state: start } = useStarter(startAt);
  const phase = start.phase;
  const place = `${cid}|${realm}`;
  const { draft, setDraft, took, giveBack } = useDraft(place, starter !== null && phase.k === 'none');
  // "@": files, notes and more of the computers of the realm the chat will be in. What it names goes with the message.
  const mentions = useMentionHost(readable && target ? { realm, draft: 'new', own: { id: cid, name: computer, project: pid, server: server ?? '', folder: folder ?? '' } } : null);

  // The plan that answers this chat, what stands between it and an answer, and its one sign-in on this computer in this realm.
  const member = memberOf(runsWith);
  const planTarget = readable ? target : null;
  const job = usePlanJob(member ?? 'claude', member ? planTarget : null, realm);
  const plansOf = (m: plan.PlanMember) => (m === 'claude' ? claude.claude : claude.agy ?? null);
  const cc = member && plansOf(member);
  const answersNow = cc ? plan.planAnswers(cc) : null;
  const signIn = usePlanView(job, cc && claude.at !== undefined ? { from: claude.at, can: answersNow } : null);
  // Signed in here: that stands, whatever a read says that does not know of it yet.
  const doneAt = signIn?.at === 'done' ? signIn.doneAt : null;
  const stands = member === null || doneAt !== null ? 'ready' : planStands(plansOf(member));
  const signing = signIn !== null && (signIn.at === 'working' || signIn.at === 'link' || signIn.at === 'problem');
  // A Send that waits for its plan: the form as it was pressed. It goes on by itself only with exactly that form.
  const [waitFor, setWaitFor] = useState<string | null>(null);
  // The person pressed a plan's model or its sign-in here: the list closes by itself once the plan can answer.
  const [asked, setAsked] = useState(false);
  // The plan alone was pressed ("Claude", not signed in): once it can answer, the list shows its models with the plan's first choice
  // selected (`firstOf` below), and the person may pick another. Send starts nothing until then.
  // A plan remembered without a model of it (or the computer's default, when that names none) that is signed out counts the same.
  const [outOf, setOutOf] = useState<plan.PlanMember | null>(null);
  if (member !== null && stands === 'signedOut' && startsOn(member) === '' && outOf !== member) setOutOf(member);
  // A model remembered by its name, or the default one, that this computer does not list: nothing takes its place by itself, the person picks.
  const missing = member !== null && !models[member] && planModelGone(startsOn(member), member === 'claude' ? claudeModels : claude.agy?.info?.models) ? plan.planModelName(startsOn(member)) : null;
  const alone = member !== null && (missing !== null || (picks?.runsWith === member && plan.planModelOf(picks.model ?? '')?.model === '' && !models[member]) || (outOf === member && startsOn(member) === ''));
  const readAgain = () => {
    claude.retry();
    mc.retry();
  };
  // The plan named no model for a while and was pressed again: the person takes the one it chooses itself, on this computer.
  const [ownChoice, setOwnChoice] = useState('');
  const toPick = member !== null && alone && ownChoice !== `${cidNow}|${member}`;
  // Both reads of this page know of the plan: the one its state comes from, and the one its models come from.
  const planKnown = member !== null && answersNow === true && mc.evidence !== null && providers.readinessOf(mc.evidence, plan.planSpec(member, '')) === 'ready';
  const naming = usePlanNaming({ evidence: mc.evidence, scope: mc.scope, retry: readAgain }, toPick ? plan.planSpec(member, '') : null, stands === 'ready' && (doneAt === null || planKnown));
  // The model that is selected then: the computer's own default for new chats while it lists that one, else core planStart. Never in
  // place of a model chosen by its name before that is missing here.
  const named = member === null ? null : member === 'claude' ? claudeModels : claude.agy?.info?.models ?? null;
  const usualModel = member === null ? '' : usualOf(member);
  const usualHere = usualModel && !planModelGone(usualModel, named) && !plan.planStandIn(usualModel) ? usualModel : '';
  const firstOf = member !== null && missing === null && naming === 'named' ? usualHere || plan.planStart(member, named) : '';
  useEffect(() => {
    if (member === null || firstOf === '') return;
    // The person pressed this plan: it is remembered with the model shown, as a pick is.
    if (picks?.runsWith === member) remember({ runsWith: member, model: firstOf });
    setModels((m) => ({ ...m, [member]: firstOf }));
    // Its sign-in has nothing left to say: the message box names the model that is chosen now.
    if (modelAt === null) setModelOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per plan that comes to name its models
  }, [member, firstOf]);
  /** The model list itself, opened by a Send that lacks a pick: what is missing stands over its rows. */
  const [listOpen, setListOpen] = useState(false);
  const planWord = member === null ? '' : plan.planModelName(plan.planSpec(member, ''));
  const blindOf = (of: { state: string } | null) => readable && (claude.failed || unread(of));
  const blind = blindOf(claude.claude) || blindOf(claude.agy ?? null);
  const pickSays = toPick && missing !== null ? tl('row.gone', { missing, name: planWord }) : toPick && naming === 'none' ? tl('row.noneNamed', { name: planWord })
    : blind ? t('model.membershipRead', { computer }) : undefined;
  // Where the plan's state could not be read, the window with "look again" comes first.
  const askPick = () => {
    setModelOpen(blind);
    setListOpen(!blind);
  };
  // The plan was waited for and named no model: the list says what a press on it does now.
  useEffect(() => {
    if (naming === 'none' && modelOpen && modelAt === null) askPick();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when that wait ends
  }, [naming]);
  // From the code sent until the models stand there.
  const planStep = usePlanStep({ member, view: signIn, known: planKnown, models: toPick && naming !== 'named' && naming !== 'none', read: readAgain });
  const seenDone = useRef<number | null>(doneAt);
  useEffect(() => {
    if (doneAt === null || seenDone.current === doneAt) return;
    seenDone.current = doneAt;
    readAgain();
    if (!asked) return;
    setAsked(false);
    if (!toPick) setModelOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per finished sign-in
  }, [doneAt]);
  // The sign-in under way stands in the list, under its model.
  const openSignIn = () => {
    setAsked(true);
    if (signIn?.at !== 'working' && signIn?.at !== 'link') startPlan(job);
    setModelOpen(true);
  };
  /** A press on a model: it is the choice, at once. A plan that cannot answer yet is seen to right there. */
  const pickModel = (spec: string, withLevel: ThinkingLevel = '') => {
    const p = plan.planModelOf(spec);
    // The level pressed with it: Google's is the plan's, every other the model's.
    if (p?.member === 'antigravity') { if (withLevel) setAgyEffort(withLevel); }
    else setLevel({ cid: cidNow, spec: `${p?.member ?? 'hoody'}|${spec}`, level: withLevel });
    setOnce(false);
    setWaitFor(null);
    setModelAt(null);
    if (!p) {
      remember({ runsWith: 'hoody' }, spec, withLevel);
      setModels((m) => ({ ...m, hoody: spec }));
      setModelOpen(false);
      return;
    }
    const itsOwn = p.model === '' && p.member === member && toPick && naming === 'none';
    // The plan alone is remembered for this page only: it names no model yet. Its own choice, taken, is a choice.
    if (p.model || itsOwn) remember({ runsWith: p.member, model: spec }, '', withLevel);
    else {
      setPickedAt(cidNow);
      setPicks((was) => ({ ...(was ?? {}), runsWith: p.member, model: spec }));
    }
    setModels((m) => ({ ...m, [p.member]: p.model ? spec : '' }));
    setOwnChoice(itsOwn ? `${cidNow}|${p.member}` : '');
    if (planStands(plansOf(p.member)) === 'ready' || (p.member === member && stands === 'ready')) {
      // No model named: its window says that the models are on their way, and closes once they stand there.
      setModelOpen(!p.model && !itsOwn);
      return;
    }
    if (!planTarget) return;
    setAsked(true);
    setModelOpen(true);
    startPlan(plan.planJob({ target: planTarget, realm }, p.member), false, claude.at ?? 0);
  };

  // "Do it every day": the agent sets timers and loops itself, so the ask starts here, in this composer: the schedule prompt
  // (the shared table Schedules' agent step reads too) goes in the box after anything typed, once, the caret at its end. It
  // never leaves the page. Just chat has no tools, so it could set nothing: the ask then goes to the General agent, as Work
  // on this computer picks it; another pick stays. A link's Just chat (`?agent=chat`) is left the same way: the pick drops
  // the link's agent, or the link would keep showing it.
  const askDaily = () => {
    if (agentPick.kind === 'chat') pickAgent({ kind: 'general' }, 'none');
    const next = withPrompt(draft, sa('prompt'));
    setDraft(next);
    setCaretToEnd((n) => n + 1);
  };
  // After the render that put the prompt in the box: the input holds it, so the focus and the caret go to its end. An effect,
  // not requestAnimationFrame (a browser global: the terminal Hub has none).
  const [caretToEnd, setCaretToEnd] = useState(0);
  useEffect(() => {
    if (caretToEnd === 0) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [caretToEnd]);

  // A pick of the person's own takes over from a link's agent: the link's `?agent=` goes (and its note with it).
  const pickAgent = (a: AgentPick, focus: 'composer' | 'none' = 'composer') => {
    remember({ agent: a });
    if (linkRaw !== null) setAgentParam(undefined, { replace: true });
    if (focus === 'composer') inputRef.current?.focus();
  };
  const newAgent = useNewAgent(readable && target ? { target, realm } : null, agents, (name) => pickAgent({ kind: 'other', name }, 'none'));
  // The start's outcome the screen acts on: `opened` goes to the chat (the only phase that may) and is the only one that clears
  // the box. Every other phase keeps the text: an unknown start holds Send while it is shown, Stop tracking
  // gives the person their words back, and a refused one keeps them for Send it now. It acts only while the phase this render
  // showed is still the starter's current one: a phase that moved on before the effect ran does nothing here (the next render
  // shows the new one).
  useEffect(() => {
    if (!starter) return;
    if (phase.k === 'opened') {
      const href = chatLink({ ...phase.ref, id: cid });
      if (!starter.settle(phase)) return;
      chatOpened(place);
      chatBegun();
      filesDone(place);
      setOnce(false);
      setReviewOn((r) => ({ ...r, on: false, by: '' }));
      if (href) go(href);
      else setUnlinked(true);
    }
  }, [starter, phase, cid, place, go]);
  useEffect(() => {
    if (starter && (phase.k === 'notSent' || phase.k === 'none')) filesBack(place);
    if (phase.k === 'notSent') giveBack();
    // Words a start took and no start is shown for: it was stopped in another window, here or while no New chat was open. They come
    // back with the line that says where the chat shows. (A start whose chat opened took its words along: draftKeep.ts.)
    else if (starter && phase.k === 'none' && giveBack()) setUntracked(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per start that ended without a chat in this place
  }, [starter, phase, place]);
  // A start the agent refused: what the page knew of the plan may be old (signed out meanwhile), so it is read again.
  useEffect(() => {
    if (phase.k === 'notSent' && member !== null) readAgain();
    // A thinking level the model does not have goes back to Default, so Send again goes through.
    if (phase.k === 'notSent' && phase.level) setThink('');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per refused start
  }, [phase.k]);

  const opts = startOptsOf(choices);
  const busy = phase.k === 'waiting' || phase.k === 'starting' || phase.k === 'unknown';
  useEffect(() => setStartsNow(busy), [busy]);
  const plain = composerPlain(draft);
  const noModel = noModelFor(runsWith, mc.evidence);
  // Nothing starts on a guess: a named agent waits for the agents read (reconcileAgent), and so does the computer's
  // default while the person has picked none (a read that failed leaves General, which the chip shows).
  const byDefault = own === null && !linked?.pick;
  const agentKnown = byDefault ? agents.rows !== undefined || agents.failed : choices.agent.kind !== 'other' || agents.rows !== undefined;
  // No approvals choice is in force yet: why.
  const unset = picks?.approvals !== undefined ? '' : prefStatus === 'loading' ? t('send.prefsLoading') : prefStatus === 'locked' ? t('send.prefsLocked') : '';
  // The line above the box says the realm's reason in sight; Send names the same one.
  const realmWhy = one ? '' : realmPending ? t('band.realmReading', { computer }) : t('band.realmFailed', { computer });
  const why = toChoose && !stopped ? ''
    : !starter ? realmWhy || t('send.unavailable')
    : !start.door.ok ? start.door.why || t('send.unavailable')
      : busy ? t('send.busy')
        : !opts ? t('send.pickFolder')
          : !agentKnown ? t('send.agentLoading')
            // The saved approvals decide Strict: nothing starts on the first-run default while they still open, nor when a saved
            // value does not open on this browser (locked: the default only shows), unless the approvals are picked here.
            : unset ? unset
            : member && stands === 'tooOld' ? t(`plan.old.${member}`, { computer })
            : noModel ? t('band.noModel') : '';
  // With a message written, the reason Send waits stands in sight, unless a line above the box says it already.
  const toldAbove = !one || realmWhy !== '' || stopped || agentOut || busy || (member !== null && stands === 'tooOld') || noModel;
  const tellWhy = plain.trim() !== '' && !toldAbove ? why : '';
  const [lateWhy, setLateWhy] = useState('');
  useEffect(() => {
    if (!tellWhy) return setLateWhy('');
    const id = setTimeout(() => setLateWhy(tellWhy), WHY_AFTER_MS);
    return () => clearTimeout(id);
  }, [tellWhy]);
  const attWhy = attReading > 0 ? 'ask.attReading' : A.sendBlock(withMentions(plain, mentions), atts, 'create');
  const attLine = (key: string, name = '', size?: number) => tc(`conv.att.${key.slice(7, 8).toLowerCase()}${key.slice(8)}` as 'conv.att.notText', { name, size: size === undefined ? '' : formatBytes(size) });
  const canSend = why === '' && !attWhy && plain.trim() !== '' && composerCount(withMentions(plain, mentions)) <= MAX;
  const startWith = (o: NonNullable<typeof opts>) => {
    if (!starter) return;
    setUntracked(false);
    setUnlinked(false);
    setWaitFor(null);
    // A start the starter refuses sent nothing; the page says so.
    const goes = starter.start(withMentions(plain, mentions), atts.length > 0 ? { ...o, ...startParts(atts) } : o);
    setRefusedFor(goes ? null : plain);
    if (goes) {
      repeated.delete(place);
      inRealm.used(realm);
      took(draft, starter);
      filesTook(place, starter);
    }
  };
  // What a waiting Send goes on with: any change to it ends the wait (the message stays; Send again).
  const form = JSON.stringify([isBot, cidNow, realm, plain, agentPick, folder, stored.approvals, autoReview, reviewer, wanted, member ? startsOn(member) : hoodyModel, thinkPick, atts.map((x) => x.id)]);
  const send = () => {
    if (toChoose && canSend) return inRealm.ask();
    if (!starter || !opts || !canSend) return;
    // A plan that the computer says cannot answer is seen to first; "not known" and "still being read" stop nobody.
    if (stands === 'off' || stands === 'signedOut') {
      setWaitFor(form);
      if (stands === 'signedOut') openSignIn();
      else if (signIn?.at !== 'working' && signIn?.at !== 'link') startPlan(job);
      return;
    }
    // Under the plan's plain name nobody has picked a model, also where its state could not be read: the list says that, and how
    // to look again.
    if (toPick) return askPick();
    startWith(opts);
  };
  // Sent already, in the box of a folder's page (goOn.ts): it goes on by itself once this page can send it, by the same way as a press.
  // Not before the realm's own default is known where nobody has picked a model: until then this page would start on Hoody's.
  const modelKnown = saved !== FIRST || claude.preferClaude !== null || claude.failed;
  // A pick made while it waits is no Send: from then on it goes only by their own press.
  const changed = picks !== null || inRealm.picked;
  useEffect(() => { if (changed) dropSent(); }, [changed]);
  useEffect(() => {
    if (led && folder === led && canSend && modelKnown && takeSent({ cid: cidNow, realm, folder: led }, plain)) send();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the message that was handed over can go
  }, [led, folder, canSend, modelKnown, cidNow, realm, plain]);
  const waiting = waitFor !== null && waitFor === form;
  // The wait goes on by itself once the plan can answer; what needs the person on the way (a sign-in, a reason) opens the list.
  const mustSee = signIn?.at === 'link' || signIn?.at === 'problem' || (signIn?.at === 'working' && signIn.doing === 'install');
  useEffect(() => {
    if (waitFor === null) return;
    if (waitFor !== form) return setWaitFor(null);
    if (stands === 'ready') {
      if (!canSend || !opts) return setWaitFor(null);
      setAsked(false);
      // Signed in under the plan's name: the message stays, the window waits for its models and closes with the first one chosen, and Send
      // sends it.
      if (toPick) {
        setWaitFor(null);
        return setModelOpen(true);
      }
      setModelOpen(false);
      startWith(opts);
    } else if (mustSee && stands === 'off') {
      setAsked(true);
      setModelOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the wait, the form, the plan or its sign-in moves
  }, [waitFor, form, stands, mustSee, canSend]);
  /** The person's own word for Hoody Free, for this chat: a message that waits goes at once. */
  const freeThisTime = () => {
    const goNow = waiting;
    setOnce(true);
    setWaitFor(null);
    setAsked(false);
    setModelOpen(false);
    const free = startOptsOf({ agent: agentPick, folder, approvals: stored.approvals, runsWith: 'hoody', model: providers.FREE, autoReview, reviewer });
    if (goNow && free) startWith(free);
    else inputRef.current?.focus();
  };
  const startNotes: ComposerNote[] = [];
  if (waiting && member && stands === 'off' && signIn?.at === 'working') startNotes.push({ key: 'plan', text: t(`plan.getting.${member}`, { computer }), status: true });
  if (phase.k === 'waiting') startNotes.push({ key: 'start', text: t('start.waiting', { computer }), status: true });
  if (phase.k === 'starting') startNotes.push({ key: 'start', text: t('start.starting', { computer }), status: true });
  if (phase.k === 'notSent') {
    startNotes.push({ key: 'start', text: phase.why ? t('start.notSentWhy', { why: phase.why }) : t('start.notSent'), warn: true, status: true, ...(repeated.has(place) ? {} : { sends: { label: t('start.again'), onPress: send, isDisabled: !canSend } }) });
  }
  if (phase.k === 'unknown') {
    startNotes.push({
      key: 'start',
      text: phase.taken ? `${t('start.unknown', { computer })} ${t('start.unknownNoText')}` : t('start.unknown', { computer }),
      warn: true,
      status: true,
      end: (
        <>
          <TextButton onPress={() => starter?.check()}>{t('start.check')}</TextButton>
          <TextButton onPress={() => { if (starter?.settle(phase)) { giveBack(); setUntracked(true); } }}>{t('start.untrack')}</TextButton>
        </>
      ),
    });
  }
  if (phase.k === 'none' && refusedFor !== null && refusedFor === plain) startNotes.push({ key: 'start', text: t('start.notSent'), warn: true, status: true });
  else if (phase.k === 'none' && (untracked || phase.stopped)) startNotes.push({ key: 'start', text: t('start.untracked'), status: true });
  if (phase.k === 'none' && unlinked) startNotes.push({ key: 'start', text: t('start.unlinked'), status: true });
  const where = realmName(realm);
  // The model in use as the list holds it (a plan with no model named is the plan's own row), and its name: the computer's own.
  const modelSpec = member ? (alone ? '' : choices.model) || plan.planSpec(member, '') : choices.model;
  const agyId = member === 'antigravity' ? plan.planModelOf(modelSpec)?.model ?? '' : '';
  const modelChip = member === 'antigravity'
    ? plan.planModelName(modelSpec, claude.agy?.info?.models?.find((m) => m.id === agyId)?.label ?? '')
    : nameOfModel(mc.evidence, modelSpec, t('model.anyName'));
  const noEyes = member === null && mc.evidence?.catalogue.state === 'ok' && seesNoPictures(mc.evidence.catalogue.value.cat, modelSpec);
  const chooserComputer = useMemo(() => (cid ? { id: cid, name: computer, row: { id: cid, project_id: pid, ...(server ? { server_name: server } : {}) } } : null), [cid, computer, pid, server]);
  // An agent that doesn't say it takes a level with a new chat would drop it: none is offered there, but for Google's own.
  const takesLevel = claude.takesLevel === true;
  const levelsKept = useCallback((models: PickModel[]) => (takesLevel ? models : models.map((m) => (plan.planModelOf(m.spec)?.member === 'antigravity' ? m : { ...m, levels: [] }))), [takesLevel]);
  // Above the composer, only while a chosen plan cannot answer: signed out, too old, or it could not be switched on.
  const planStop = member === null || !readable ? null : stands === 'signedOut' ? 'out' as const : stands === 'tooOld' ? 'old' as const : stands === 'off' && signIn?.at === 'problem' ? 'stuck' as const : null;
  const agentChip = choices.agent.kind === 'chat' ? t('agent.chat') : choices.agent.kind === 'general' ? t('agent.general') : choices.agent.name;
  // What this start does about approvals, said before Send: the starter reads it from the place the chat starts in. Nothing starts, and so
  // nothing is said, while no choice is in force.
  const approvalsNow = unset ? 'unknown' : approvalsStart(choices.approvals, start.auto);
  const quotas = readable && !agentOut && !claude.failed && claude.agy?.state === 'signed_in' ? claude.agy.info?.quota ?? [] : [];
  const planLimits = quotas.length > 0 ? (
    <Stack>
      <SignText sign={{ pixel: 'clock' }} weight="strong">{ta('agy.plan')}</SignText>
      {quotas.map((q, i) => (
        <RowNote key={i}>{ta(q.window === 'weekly' ? 'agy.quotaWeekly' : 'agy.quotaFiveHour', {
          pool: q.pool, pct: q.remainingPct, when: formatDateTime(q.resetsAt),
        })}</RowNote>
      ))}
    </Stack>
  ) : null;
  const handle = c.handle;
  const past = readable && !agentOut && handle && folders.state === 'ok'
    ? folderChoices(folders.folders).slice(0, 3).map((path) => ({ path, href: folderLink({ computer: handle, realm, path }) })).filter((f) => f.href)
    : [];

  // What is left of the Google plan's tighter limit, beside the model that uses it (the only plan whose limits the agent reports).
  const tight = member === 'antigravity' ? [...quotas].sort((a, b) => a.remainingPct - b.remainingPct)[0] : undefined;
  const off = !one || stopped;
  const justChat = choices.agent.kind === 'chat';
  /** A folder to work in: from Just chat, which has no tools, that is also the way back to an agent that works. */
  const workIn = (f: string) => {
    setFolder(f);
    if (justChat) pickAgent({ kind: 'general' }, 'none');
  };
  const doors = useDoors(!stopped && handle && computer ? { id: cid, name: computer, handle, realm, folder: '' } : null);
  const known = folderChoices(folders.folders);
  const folderItems: MenuList = [
    {
      id: 'folder', select: 'one', current: justChat ? 'none' : folder === null ? null : folder || 'home', label: t('folder.legend'), note: t('folder.fixed'),
      items: [
        { id: 'home', label: folders.home ? t('folder.homeAt', { path: folders.home }) : t('folder.home'), onAction: () => workIn('') },
        ...known.map((path) => ({ id: path, label: folderName(path), description: path, onAction: () => workIn(path) })),
        { id: 'none', label: t('sug.chat'), description: t('sug.chatLine'), onAction: () => pickAgent({ kind: 'chat' }) },
      ],
    },
    { id: 'another', label: t('folder.another'), icon: 'files', opens: true, onAction: () => setOptionsOpen(true) },
  ];
  // What Default means here, in the words the button and the chat itself use; "Default" alone only while the agent has not said.
  const defaultNow = unset ? 'unknown' : approvalsStart('default', start.auto);
  const defaultWords = defaultNow === 'everything' ? tm('am.state.everything') : defaultNow === 'asks' ? tm('am.state.default') : t('approvals.default');
  const approvalItems: MenuList = [
    {
      id: 'approvals', select: 'one', current: unset ? null : stored.approvals, label: t('approvals.legend'), ...(unset ? { note: unset } : approvalsNow === 'everything' ? { note: t('options.everythingOn') } : {}),
      items: [
        { id: 'default', label: defaultWords, description: defaultNow === 'unknown' ? t('approvals.defaultUnknown', { computer }) : t('approvals.isDefault', { line: defaultNow === 'everything' ? t('approvals.defaultOn', { mode: tm('am.state.everything') }) : t('approvals.defaultLine') }), onAction: () => remember({ approvals: 'default' }) },
        { id: 'strict', label: t('approvals.strict'), description: t('approvals.strictShort'), onAction: () => remember({ approvals: 'strict' }) },
      ],
    },
    { id: 'review', label: t('autoReview.legend'), description: autoReview ? t('autoReview.on') : t('autoReview.off'), icon: autoReview ? 'check' : 'eye', onAction: () => setAutoReview(!autoReview) },
    { id: 'options', label: tk('kit.all'), icon: 'sliders', opens: true, onAction: () => setOptionsOpen(true) },
  ];
  const folderWords = justChat ? t('sug.chat') : folder === null ? t('folder.another') : folder ? folderName(folder) : t('folder.home');
  const atHome = folder === '' && !justChat;
  const folderMenu = (variant: 'ghost' | 'secondary') => (
    <ActionMenu
      label={tk('kit.folder')}
      placement="bottom start"
      items={folderItems}
      trigger={<Button variant={variant} size="sm" icon={justChat ? 'message' : 'files'} literal shrink isDisabled={!readable} aria-label={`${tk('kit.folder')}: ${folderWords}`}>{folderWords}</Button>}
    />
  );
  // Folded until the person asks for it, or a link does, or the chat would start in a role that is not the usual one: that has to be seen
  // before Send. Opened once, it stays until the person folds it.
  const setupOpen = setup ?? (windowAsked === 'chat-agent' || setupAsked !== undefined || linkRaw !== null || choices.agent.kind === 'other');
  useEffect(() => { if (setupOpen && setup === null) setSetup(true); }, [setupOpen, setup]);
  const approvalsWords = unset ? t('options.chip') : choices.approvals === 'strict' ? t('approvals.strict') : defaultWords;
  const example = useAgentExample(stopped || agentOut || noModel ? '' : computer, inputRef, draft !== '');
  // A message sent before, as it stands in this box: its own words, and what they mention known again.
  const sentBack = (text: string, standing = '') => mentionsKept.takenBack('new', text, ownWords(text), standing);
  const again = useAgain({
    c, home: folders.home, modelName: (spec) => nameOfModel(mc.evidence, spec, t('model.anyName')), here: { realm, computer: cid, asks: approvalsStart('default', start.auto) }, why: starter ? why : why || t('send.unavailable'),
    start: (text, o) => {
      if (!starter?.start(text, o)) return;
      inRealm.used(realm);
      // Not sent, it comes back into the empty box. What the person was writing is theirs and is never taken for it.
      if (draft === '') took(sentBack(text), starter);
      repeated.add(place);
    },
  });

  return (
    <LookPage form isFileZone>
      <PageLead title={startWords?.title ?? t('title')} sign="chat" />
      <div className={k.page}>
      <section className={n.stage}>
      {pick.both && <Kinds kind={pick.kind} onChoose={pick.choose} panelId={panelId} isDisabled={botHolds || phase.k === 'waiting' || phase.k === 'starting'} />}
      {isBot ? (
        <div id={panelId} role="tabpanel" aria-label={ts('kind.bot')}>
          {/* What is written is one text for both: it stays when the choice changes. */}
          <Suspense fallback={<Skeleton variant="detail" />}><NewBotHere words={plain} onWords={setDraft} onHold={setBotHolds} form={botForm} taken={taken} /></Suspense>
        </div>
      ) : <div id={panelId} {...(pick.both ? { role: 'tabpanel', 'aria-label': ts('kind.agent') } : {})} className={n.agent}>
      <div aria-live="polite" className={k.said}><SrOnly>{arrived ? startWords?.title ?? t('title') : null}</SrOnly></div>
      {/* The agent signed out: nothing starts before that, so its line stands alone (a stopped computer goes first). */}
      {agentOut && <AgentSignIn comp={signInComp} state={signInState} place="own" />}
      {!agentOut && <Bands
        c={c}
        realmPending={realmPending}
        onRealmRetry={() => void comp.refetch()}
        stopped={stopped}
        noModel={noModel}
        agentsFailed={readable && agents.failed}
        agentsError={agents.error}
        onRetry={retryReads}
        openComputer={computersLink && c.handle ? () => (computersLink.kind === 'hub' ? go(computerLinks.item(cid && computer ? computerSel({ id: cid, name: computer }) : c.handle)) : followPageLink(computersLink, go)) : null}
        chatDropped={stored.chatDropped === true}
        onJustChat={() => pickAgent({ kind: 'chat' })}
        onChatDroppedOk={() => remember({})}
      />}
      {!agentOut && planStop && member && (
        <Band
          tone="warn"
          /* noDetails: the computer's own state of the plan (signed out, too old), not a failed request; the list says a sign-in's reason */
          actions={
            <>
              {planStop !== 'old' && <Button size="sm" variant="secondary" literal onPress={openSignIn}>{t(planStop === 'stuck' ? 'plan.look' : `plan.sign.${member}`)}</Button>}
              <TextButton literal onPress={freeThisTime}>{t('plan.free', { free: providers.FREE_NAME })}</TextButton>
            </>
          }
        >
          {t(`plan.${planStop}.${member}`, { computer })}{waiting ? ` ${t('plan.waits')}` : ''}
        </Band>
      )}
        {!stopped && inRealm.line}
        <div className={n.talk}>
        {startWords && <h2 className={n.ask}>{t('title')}</h2>}
        <div className={n.box}>
          <MessageBox
            roomy
            model={<StartModelBox isDisabled={off} field={{
              catalogue: off ? null : mc, computer: chooserComputer, realm, value: toPick ? '' : modelSpec, name: modelChip, placeholder: modelChip, isOpen: listOpen, onOpenChange: setListOpen, said: pickSays, level: thinkPick as ThinkingLevel, adjust: levelsKept,
              left: {
                ...(blindOf(claude.claude) ? { claude: BLIND } : {}),
                ...(blindOf(claude.agy ?? null) ? { google: BLIND } : tight ? { google: { left: tight.remainingPct, resets: formatDateTime(tight.resetsAt) } } : {}),
              },
              onConnect: (provider, spec, l) => {
                const own = planPressed(mc.evidence, provider, spec);
                const of = own ? plan.planModelOf(own)?.member : undefined;
                // A plan that couldn't be read is looked at again there first, not signed in to.
                if (own && of && planTarget && !blindOf(plansOf(of))) return pickModel(own, l);
                setModelAt({ provider, spec, level: l });
                setModelOpen(true);
              },
              onPick: (spec, l) => (spec === modelSpec && !toPick ? setThink(l) : pickModel(spec, l)),
            }} />}
            // For every model: with no level to choose it stands there off and says why.
            think={<ThinkLevel always of="start" levels={thinkLevels} off={thinkOff} value={thinkPick} onPick={setThink} />}
            // Just chat has no tools: nothing to approve.
            permissions={justChat ? null : (quiet, least) => (
              <ActionMenu
                label={tk('kit.approvals')}
                placement="bottom start"
                items={approvalItems}
                trigger={<Button variant="ghost" size="sm" icon={approvalsNow === 'everything' ? 'warn' : 'lock'} literal shrink aria-label={t('options.chipSummary', { summary: autoReview ? `${approvalsWords}, ${t('summary.autoReview')}` : approvalsWords })}>{approvalsNow !== 'everything' && (quiet || least) ? null : approvalsWords}</Button>}
              />
            )}
            // Here it is chosen, so it stands in the box at every width; the home folder, where everybody starts, is under More on a phone.
            more={atHome ? <span className={n.home}>{folderMenu('ghost')}</span> : folderMenu('ghost')}
            before={{ ...again, put: (raw, standing) => setDraft(beside(standing, sentBack(raw, standing))) }}
            suggest={example}
            draft={draft}
            setDraft={setDraft}
            inputRef={inputRef}
            placeholder={t('placeholder')}
            max={MAX}
            canSend={canSend}
            onSend={send}
            sendWhy={why || (plain.trim() === '' ? tc('conv.send.empty') : '')}
            sendQuiet={why !== ''}
            notes={[
              ...startNotes,
              ...(tellWhy && lateWhy === tellWhy ? [{ key: 'why', text: tellWhy, status: true }] : []),
              ...(attRefused.length > 0 ? [{ key: 'attNotes', text: attRefused.map((r) => attLine(r.key, r.name, r.size)), warn: true, status: true, end: <IconButton icon="x" size="sm" label={tc('conv.att.dismiss')} onPress={dismissRefused} /> }] : []),
              ...(noEyes && atts.some((x) => x.kind === 'image') ? [{ key: 'attBlind', text: tc('conv.att.blind'), warn: true, status: true, end: <TextButton onPress={() => setListOpen(true)}>{t('model.another')}</TextButton> }] : []),
              ...(attWhy ? [{ key: 'attWhy', text: attLine(attWhy), warn: attReading === 0, status: true }] : []),
              ...(keptOff && member === null && !once ? [{ key: 'model', text: t(keptOff === 'gone' ? 'model.gone' : 'model.out', { model: keptName, computer, free: providers.FREE_NAME }), status: true, end: <TextButton onPress={() => setListOpen(true)}>{t('model.another')}</TextButton> }] : []),
              ...(dropped ? [{ key: 'dropped', text: t('agent.notOffered', { name: dropped, computer }), status: true }] : []),
              ...(linked?.note ? [{ key: 'linked', text: linked.note.kind === 'missing' ? t('agent.linkMissing', { name: linked.note.name, computer }) : t('agent.linkBad'), status: true }] : []),
            ]}
            attachments={atts.map((x) => ({
              id: x.id, kind: x.kind, name: x.name, url: x.kind === 'image' ? x.url : null,
              meta: x.kind === 'text' ? tc('conv.att.lines', { count: x.lines, n: formatNumber(x.lines) })
                : x.resized ? tc('conv.att.resized', { from: formatBytes(x.resized.from), to: formatBytes(x.resized.to) }) : formatBytes(x.bytes),
            }))}
            onAddFiles={(f) => addFiles(f, () => composerPlain(inputRef.current?.value ?? ''))}
            show={{ chat: place, room: A.IMG_MAX - atts.filter((x) => x.kind === 'image').length }}
            onRemoveAttachment={removeFile}
            flash={false}
            onTyping={() => {}}
            slash={slash}
            mention={mention}
            mentions={mentions}
          />
        </div>
        </div>

        <div className={n.under}>
          <Else />
          <Button variant="ghost" size="sm" iconEnd={setupOpen ? 'chevron-up' : 'chevron-down'} aria-expanded={setupOpen} onPress={() => setSetup(!setupOpen)}>{ts(setupOpen ? 'less' : 'more')}</Button>
        </div>
        {!setupOpen && !stopped && !agentOut && <Starters items={starters} draft={plain} onWords={setDraft} box={inputRef} taken={taken} />}
      </div>}
      </section>

      {setupOpen && !isBot && <Areas split="1-1-1">
        <Area title={tk('kit.agent')} sign="terminal" action={(
          <ActionMenu label={computer ? tk('shelf.label', { computer }) : tk('kit.computer')} icon="computer" items={[
            ...doors.map((d) => ({ id: d.id, label: d.label, onAction: () => go(d.href) })),
            // A stopped computer has no doors: its desktop page (with Start) stays in here.
            ...(computersLink && computer && handle ? [...(stopped ? [{
              id: 'desktop', label: t('computer.desktop'),
              onAction: () => go(computerLinks.desktop(computerSel({ id: cid, name: computer }))),
            }] : []), {
              id: 'computer', label: t('band.openComputer', { computer }), icon: 'computer' as const, ...(serverShown ? { description: serverShown } : {}),
              onAction: () => go(computerLinks.item(computerSel({ id: cid, name: computer }))),
            }] : []),
            { id: 'allowance', label: ta('sec.allowance'), onAction: () => go(links.section('allowance')) },
            { id: 'accounts', label: ta('sec.accounts'), onAction: () => go(links.section('accounts')) },
            { id: 'plans', label: ta('sec.plans'), onAction: () => go(links.section('claude')) },
            { id: 'rules', label: tp('gear.rules'), onAction: () => go(links.rules) },
          ]} />
        )}>
          <p className={k.quiet}>{tk('kit.agentTip')}</p>
          <div className={k.dailyActs}>
            <AgentPicker
              enabled={readable}
              trigger={
                <Button variant="secondary" size="sm" iconEnd="chevron-down" literal shrink isDisabled={!readable} aria-label={t('agent.chip', { name: choices.agent.kind === 'general' ? t('agent.generalShort') : agentChip })}>
                  {choices.agent.kind === 'general' ? t('agent.generalShort') : agentChip}
                </Button>
              }
              computer={computer}
              agents={agents}
              catalogue={cat.data}
              catalogueFailed={catalogueFailed}
              retryReads={retryReads}
              current={agentPick}
              onPick={(a) => pickAgent(a, 'none')}
              add={newAgent.add}
            />
            {atHome && <span className={n.homeMore}>{folderMenu('secondary')}</span>}
          </div>
        </Area>
        <Area title={tk('more.title')} sign="folder">
          {past.length > 0
            ? <Rows>{past.map(({ path, href }) => <ThingRow key={path} sign="folder" name={folderName(path)} line={path.slice(0, path.lastIndexOf('/')) || '/'} href={href} />)}</Rows>
            : <p className={k.quiet}>{tk('more.none')}</p>}
          <div className={k.dailyActs}><Button size="sm" variant="secondary" isDisabled={!one || !c.handle} onPress={() => setFolderOpen(true)}>{t('folder.another')}</Button></div>
        </Area>
        <Area title={t('sug.daily')} sign="clock">
          <p className={k.quiet}>{computer ? t('sug.dailyLine', { computer, example: sa('prompt') + sa('ex.backups') }) : t('sug.dailyHere', { example: sa('prompt') + sa('ex.backups') })}</p>
          <div className={k.dailyActs}>
            <Button size="sm" variant="secondary" onPress={askDaily}>{t('sug.dailyAsk')}</Button>
            {/* A schedule has a time and repeats; a TODO has neither. On the computer this chat would run on. */}
            <PageLinkTo href={cid && computer ? schedules.createOn(computerSel({ id: cid, name: computer })) : schedules.create}>{t('sug.schedule')}</PageLinkTo>
            <PageLinkTo href={links.loops}>{tp('switch.auto')}</PageLinkTo>
          </div>
        </Area>
      </Areas>}
      <SkillPanel shown={skills.shown} />
      <Beside panel={newAgent.panel} />
      <OptionsDrawer
        isOpen={optionsOpen}
        onOpenChange={setOptionsOpen}
        computer={computer}
        computerId={cidNow}
        choices={choices}
        approvalsUnset={unset}
        approvalsStart={approvalsNow}
        approvalsDefault={defaultWords}
        folders={folders}
        onFolder={setFolder}
        onApprovals={(a: Approvals) => remember({ approvals: a })}
        onAutoReview={setAutoReview}
        onReviewer={(by) => setReviewOn({ cid: cidNow, on: autoReview, by })}
        target={readable ? c.at.target : null}
        realm={realm}
      />
      <ChatModelDrawer
        resizeKey="ai-new-chat-model"
        overlayId="ai.new.model"
        isOpen={modelOpen && readable}
        onOpenChange={(open) => { setModelOpen(open); if (!open) setModelAt(null); }}
        title={t('model.title')}
        subtitle={t('model.subtitleKept', { computer })}
        label={t('model.label')}
        computer={{ id: cid, name: computer, project: pid, server }}
        target={planTarget}
        realm={realm}
        catalogue={mc}
        claude={claude.claude}
        agy={claude.agy ?? null}
        value={modelSpec}
        at={modelAt}
        unread={modelAt?.provider === 'claude' ? blindOf(claude.claude) : modelAt?.provider === 'google' && blindOf(claude.agy ?? null)}
        stands={stands}
        signing={signing}
        step={planStep}
        onPick={pickModel}
        onReady={readAgain}
        screen={PlanScreen}
        note={blind ? (
          <Band size="table" tone="warn" actions={<TextButton onPress={readAgain}>{t('runs.claudeRetry')}</TextButton>} /* noDetails: the sign-in read failed; retry the scoped read */>{t('model.membershipRead', { computer })}</Band>
        ) : planLimits}
      />
      <FolderDialog
        isOpen={folderOpen && one && !!c.handle}
        onOpenChange={setFolderOpen}
        computer={computer}
        handle={c.handle}
        realm={realm}
        realmName={where}
        folders={folders}
        onOpen={go}
      />
      </div>
    </LookPage>
  );
}

/** The schedule prompt as the box's last paragraph, once: an empty box becomes it; a last paragraph that is just the prompt's word
 *  gets the prompt back whole (its space, so typing follows it); any other words stay and it follows them on a new paragraph,
 *  even when they end in the same word ("…on the Schedule"). */
function withPrompt(draft: string, prompt: string): string {
  const kept = draft.replace(/\s+$/, '');
  const last = kept.split(/\n[ \t]*\n/).pop() ?? '';
  if (last.trim() === '' || last.trim() === prompt.trim()) return kept.slice(0, kept.length - last.length) + prompt;
  return `${kept}\n\n${prompt}`;
}

interface BandsProps {
  c: AiChats;
  /** All realms, the computer's realms not read yet: no realm question until they say one is needed. */
  realmPending: boolean;
  onRealmRetry: () => void;
  stopped: boolean;
  noModel: boolean;
  /** The agents read failed, or answered with something that is not an agent list (then `agentsError` is null). */
  agentsFailed: boolean;
  agentsError: unknown;
  /** Absent when this computer and realm may not be read. */
  onRetry: (() => void) | undefined;
  /** The computer's own screen on Computers; null when this load does not serve it. */
  openComputer: (() => void) | null;
  /** A Just chat kept from before picks were marked was not kept as a pick: said once, until the person answers. */
  chatDropped: boolean;
  onJustChat: () => void;
  onChatDroppedOk: () => void;
}

/** How long the read of a computer's realms stays unsaid: an ordinary one is through before, and Send is then simply on. */
const REALM_QUIET_MS = 1500;
/** The computer's realms are still being read: Send is off for that, so it is said, with the read again beside it. */
function RealmLate({ computer, onRetry }: { computer: string; onRetry: () => void }) {
  const t = useStrings(strings);
  const [late, setLate] = useState(false);
  useEffect(() => { const w = setTimeout(() => setLate(true), REALM_QUIET_MS); return () => clearTimeout(w); }, []);
  if (!late) return null;
  return (
    <Band
      tone="neutral"
      /* noDetails: which realms a computer is in is one read of its record; what the person can do about it is the button */
      actions={<Button size="sm" variant="secondary" onPress={onRetry}>{t('band.realmAgain')}</Button>}
    >
      {t('band.realmReading', { computer })}
    </Band>
  );
}

function Bands({ c, realmPending, onRealmRetry, stopped, noModel, agentsFailed, agentsError, onRetry, openComputer, chatDropped, onJustChat, onChatDroppedOk }: BandsProps) {
  const t = useStrings(strings);
  const computer = c.computerName;
  if (realmPending && !stopped) return <RealmLate computer={computer} onRetry={onRealmRetry} />;
  if (stopped) {
    return (
      <Band
        tone="warn"
        /* noDetails: the computer's state (from the shell's computer list), not a failed request */
        actions={openComputer ? <Button size="sm" variant="secondary" literal onPress={openComputer}>{t('band.openComputer', { computer })}</Button> : undefined}
      >
        {t('band.stopped', { computer })}
      </Band>
    );
  }
  if (agentsFailed) {
    return (
      <ErrorState
        title={t('band.agentsFailed', { computer })}
        error={agentsError ?? undefined}
        /* noDetails: a malformed agent list is no rejection (no error to pass); band.agentsMalformed says what went wrong */
        {...(agentsError ? {} : { body: t('band.agentsMalformed', { computer }) })}
        {...(onRetry ? { onRetry } : {})}
      />
    );
  }
  if (noModel) {
    return (
      // A warn band, not a page-size empty state: the composer stays below it and the pane head keeps the one primary.
      <Band
        tone="warn"
        actions={<LinkButton href={links.list} size="sm" variant="secondary">{t('band.setUp')}</LinkButton>}
        /* noDetails: nothing failed: no model is ready yet, and the action sets one up */
      >
        {t('band.noModel')}{' · '}{t('band.noModelBody', { computer })}
      </Band>
    );
  }
  if (chatDropped) {
    return (
      <Band
        tone="neutral"
        actions={
          <>
            <Button size="sm" variant="secondary" onPress={onJustChat}>{t('band.chatDroppedPick')}</Button>
            <Button size="sm" variant="secondary" onPress={onChatDroppedOk}>{t('band.chatDroppedOk')}</Button>
          </>
        }
      >
        {t('band.chatDropped')}
      </Band>
    );
  }
  return null;
}

