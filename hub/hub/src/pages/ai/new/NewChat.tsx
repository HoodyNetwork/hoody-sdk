// New chat: /ai on desktop and /ai/new at every size. "What should we do?", the composer with its agent, model and
// Options chips, four ways to start, and where the chat will run.
//
// - The chat will run on the top bar's computer, in its realm: one realm (a chat runs in one), never All realms. Under All
//   realms it runs where the AI page's per-realm reads go for this computer (realmOf): Global for a computer in no realm,
//   its realm for one in one; a computer in several realms asks for one at the top. Once a chat starts it lives on its
//   own reference (computer handle, realm, session), never on the top bar.
// - The composer is the kit's (kit/agent/Composer). Its chips: the agent (opens the agent picker, AgentPicker.tsx), the
//   model (opens the model chooser) and Options (Options.tsx: folder, approvals).
// - The agent: until the person picks one, a new chat works on this computer, on the agent the computer reports as its
//   configured default (General as shipped). Just chat is one press away (the strip, the picker). A pick is the
//   person's own and is remembered.
// - Agent, approvals and runs with are remembered per account (hub_ai_new_v1); the folder and the model are not. The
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
// - The model chip opens the one list of models (kit ChatModelDrawer), a plan's models among them. A plan that cannot answer yet is
//   seen to on this page: signed in under its row, or only switched on for this realm (core plan job: it reads first).
//   Send does the same for a remembered plan and then goes on by itself, only with the form as it was pressed; a change of the
//   form ends that wait and the message stays in the box. "Not known" never stops anybody.
// - A chosen plan is never answered by a Hoody model without a word: a plan that is signed out is said above the composer, and
//   "Use Hoody Free this time" is the person's own press, for this one chat, never remembered.
// - The message is kept in memory (draftKeep.ts) when the person looks at another page and comes back.
import { MAX_TEXT } from '@ask/io';
import { computerSel, hostEnv, plan, providers, usePrefUpdate, useCurrentComputer, useRealms } from '@core';
import {
  Band, Beside, Button, ChatModelDrawer, Composer, ComputerRequired, ContextLine, CutFrame, ErrorState, followPageLink, Icon, LinkButton, PageHeader, PageLinkTo, TextButton, ThinkLevel, composerCount,
  composerPlain, modelLevels, modelName as nameOfModel, planStands, SpeedBars, SrOnly, agentLogin, agentSignedOut, startPlan, useGo, useIsPhone, usePathname, useModelCatalogue, usePageLink, usePlanJob, usePlanNaming, usePlanStep, usePlanView, useRowFit, useSearchParam, useServerTips, useShellData, useStarter, useStrings, type ComposerNote, type RowNeed, type StartAt,
} from '@kit';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { AgentSignIn, useAgentSignIn, useSignedInSaid, type SignInComp } from '@app/AgentSignIn';
import { PlanScreen } from '../../board/links';
import { links as computerLinks } from '../../computers/links';
import { links as schedules } from '../../schedules/links';
import { useNewAgent } from '../agents/beside';
import { useAgents } from '../agents/data';
import { useCatalogue } from '../agents/toolsData';
import { useAiRealm } from '../aiRealm';
import { chatLink, links, skillsFromChat } from '../links';
import { useComputer } from '../data';
import { realmOf } from '../logic';
import { useAiChats, useRealmName, type AiChats } from '../parts/Pane';
import paneStrings from '../parts/Pane.strings.en.json';
import { AgentPicker } from './AgentPicker';
import { useArrivalFocus } from './arrivalFocus';
import { useClaude, useFolders } from './data';
import { chatOpened, useDraft } from './draftKeep';
import { useSlashCommands, type SlashCommand } from '../parts/slashCommands';
import { SkillPanel, useSkillBeside } from '../parts/slashSkills';
import { useMentionFiles } from '../parts/mentionFiles';
import { Block } from '../parts/raw';
import {
  agyEffortOf, agyModelOf, approvalsStart, claudeModelFor, defaultAgent, defaultModel, folderName, linkedAgent, memberOf, noModelFor, parseRemembered, planModelGone, preselectOf, reconcileAgent, startOptsOf, withPicks, type AgentPick,
  type Approvals, type Choices, type Picks, type Remembered, type RunsWith,
} from './logic';
import { NeedsCard } from './NeedsCard';
import { FolderDialog, OptionsDrawer } from './Options';
import approvalModes from '@kit/agent/ApprovalMode.strings.en.json';
import scheduleAsk from '@kit/scheduleAsk.strings.en.json';
import strings from './NewChat.strings.en.json';
import s from './NewChat.module.css';

/** The preference key (core/registry.ts and shared.js AUTH_STORAGE_REGISTRY): agent, approvals, runs with. */
export const PREF_KEY = 'hub_ai_new_v1';
/** The most a first message may be, in code points: the chat engine's own limit, which refuses a longer start. */
const MAX = MAX_TEXT;
const RE24 = /^[0-9a-f]{24}$/;

/** The room the composer's chips need to show every word. They shrink before the row overflows, so the row's own scroll width
 *  never says it: chips that fill the row to its end have been cut (by a fraction of a pixel too, which the browser already
 *  draws as "…"). By how much is not said: the model chip also holds its speed as hidden words, which count in no width. So a
 *  row that grows tries the long words again, and the fit decides before the browser paints. */
const chipsNeed: RowNeed = (el) => {
  const chips = [...el.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
  if (chips.length === 0) return 0;
  const used = Math.max(...chips.map((r) => r.right)) - Math.min(...chips.map((r) => r.left));
  return used < el.getBoundingClientRect().width - 0.5 ? Math.ceil(used) : el.clientWidth + 2;
};

export function NewChat() {
  const tp = useStrings(paneStrings);
  const t = useStrings(strings);
  const c = useAiChats();
  // No computer at all: the heading says what AI needs (there is nothing to pick), above the shell's choices.
  const noneAtAll = useShellData().computers.length === 0;
  // One arrival per path of this view: the composer's focus is tried once per path, whatever remounts below.
  const arrival = useRef<string | null>(null);
  if (!c) {
    const needs = noneAtAll ? tp('noComputer.needs') : tp('noComputer.title');
    return (
      <div className={s.page}>
        <PageHeader title={t('title')} subtitle={t('leadHere')} size="lg" />
        {/* The shell's no-computer state: these words for the pick, its own once the account has no computer at all. The state says
            the title, the card around it none. */}
        <NeedsCard>
          <ComputerRequired inline state="none" title={needs} body={tp('noComputer.body')} />
        </NeedsCard>
      </div>
    );
  }
  return <NewChatOn c={c} arrival={arrival} />;
}

const NO_BUILTINS: readonly SlashCommand[] = [];
/** A plan's state that could not be read or told: the model list offers the read again. */
const unread = (cc: { state: string } | null): boolean => cc !== null && (cc.state === 'unknown' || cc.state === 'check_failed' || cc.state === 'sign_in_unknown');

function NewChatOn({ c, arrival }: { c: AiChats; arrival: MutableRefObject<string | null> }) {
  const t = useStrings(strings);
  const sa = useStrings(scheduleAsk);
  const tm = useStrings(approvalModes);
  const go = useGo();
  const shell = useShellData();
  const realmName = useRealmName();
  const computersLink = usePageLink('computers');
  const target = useCurrentComputer();
  // Under All realms the computer's realms decide (realmOf): a computer in no realm cannot be picked in any realm at the top,
  // so its chats run in Global. Until its realms are read nothing is decided and the realm question is not shown.
  const comp = useComputer();
  const all = c.at.realm === 'all';
  const mine = comp.data && comp.data.id === c.at.target.container.id ? comp.data : null;
  const realm = all ? (mine ? realmOf(mine.realmIds, null) : null) ?? 'all' : c.at.realm;
  const realmPending = all && !mine && !comp.isError;
  const one = realm === 'global' || RE24.test(realm);
  const computer = c.computerName;
  const row = shell.computers.find((x) => x.id === c.at.target.container.id);
  // Its server as people call it: shown only, never an address.
  const serverShown = useServerTips()(c.at.target.container.id).tip?.[0];
  const stopped = row?.running === false;
  // The agent on this computer may be read: one realm and a running computer. Every read and every retry checks it.
  const readable = one && !stopped;

  // A pick made while the saved choices still open is stored once they are open (usePrefUpdate), never lost.
  const { value: saved, update: save, status: prefStatus } = usePrefUpdate<Remembered>(PREF_KEY, parseRemembered);
  // This page's own picks win over the saved ones, field by field: they apply here at once, also when this browser cannot
  // store them, and only the fields picked are written over the saved value once it is open (withPicks), so a pick made
  // while it still opens never replaces the others with first-run defaults.
  const [picks, setPicks] = useState<Picks | null>(null);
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
  // The folder and the model are this computer's: another computer starts from the defaults (its folders and catalogue are
  // its own), read from its very first render.
  const cidNow = c.at.target.container.id;
  // Antigravity's effort is this computer's too ('' = its own default).
  type Placed = { cid: string; folder: string | null; models: Record<RunsWith, string>; agyEffort: string };
  const blank = (): Placed => ({ cid: cidNow, folder: '', models: { hoody: defaultModel('hoody'), claude: defaultModel('claude'), antigravity: defaultModel('antigravity') }, agyEffort: '' });
  const [placed, setPlaced] = useState<Placed>(blank);
  const here = placed.cid === cidNow ? placed : blank();
  const folder = here.folder, models = here.models;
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
  // What a chat on that plan starts on: the person's pick, else the Claude model that is this computer's default for new chats.
  const startsOn = (m: plan.PlanMember) => planPick(m) || (m === 'claude' ? claude.claudeStart ?? '' : '');
  // An Antigravity model is started only while the computer's agent still lists it; else Antigravity's own default.
  const agyPick = planPick('antigravity');
  // One picked on this page was in the list a moment ago: the slower read of the plan never turns it into another model.
  const agyModel = agyModelOf(agyPick, claude.agy ?? null) === null && agyPick !== models.antigravity ? '' : agyPick;
  // Its effort likewise: only one the agent still lists for it; else its own default (nothing sent).
  const agyEffort = agyEffortOf(here.agyEffort, claude.agy ?? null);
  // Automatic review for this start only (Options): off until picked here, never remembered, so no chat starts reviewed by surprise.
  // It is this computer's pick (another computer starts with it off) and it ends with the start that took it (opened).
  const [reviewOn, setReviewOn] = useState<{ cid: string; on: boolean }>({ cid: cidNow, on: false });
  const autoReview = reviewOn.cid === cidNow && reviewOn.on;
  const setAutoReview = (on: boolean) => setReviewOn({ cid: cidNow, on });
  const model = runsWith === 'antigravity' ? agyModel : runsWith === 'claude' ? claudeModelFor(startsOn('claude'), claudeModels) : once ? providers.FREE : models.hoody;
  // How hard it thinks, beside the model: the levels the model in use takes (none: no control), and the one picked for this start. An
  // agent that does not say it takes a level with a new chat would drop it: none is offered there, but for Antigravity's own.
  const thinkLevels = runsWith === 'antigravity' ? claude.agy?.info?.efforts ?? []
    : claude.takesLevel !== true ? []
      : modelLevels(mc.evidence, runsWith === 'claude' ? model || plan.planSpec('claude', '') : model);
  const levelOf = `${runsWith}|${model}`;
  const levelPick = level.cid === cidNow && level.spec === levelOf ? thinkLevels.find((l) => l === level.level) ?? '' : '';
  const thinkPick = runsWith === 'antigravity' ? agyEffort : levelPick;
  const setThink = (l: string) => (runsWith === 'antigravity' ? setAgyEffort(l) : setLevel({ cid: cidNow, spec: levelOf, level: l }));
  const choices: Choices = { agent: agentPick, folder, approvals: stored.approvals, runsWith, model, ...(runsWith === 'antigravity' ? { effort: agyEffort } : { level: levelPick }), autoReview };
  // What is remembered is the person's own pick (`own`; none stays none), never a link's agent or the computer's default.
  // Once the saved value is open, a pick also stores the shown agent (a remembered one no longer offered is dropped then);
  // while it opens, only the picked field is kept, applied onto the value when it opens.
  const prefOpen = prefStatus !== 'loading';
  const remember = (next: Picks) => {
    const all: Picks = { ...(prefOpen && !('agent' in next) ? { agent: own } : {}), ...(picks ?? {}), ...next };
    setPicks(all);
    const first = preselect;
    // Nobody has picked a model of the plan: another pick does not save the plan along with it.
    const saved: Picks = { ...all };
    if (toPick && next.runsWith === undefined) {
      delete saved.runsWith;
      delete saved.model;
    }
    save((prev) => withPicks(prev, saved, first));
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
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [filesNote, setFilesNote] = useState(false);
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
  const usualHere = member === 'claude' && claude.claudeStart && !planModelGone(claude.claudeStart, named) && !plan.planStandIn(claude.claudeStart) ? claude.claudeStart : '';
  const firstOf = member !== null && missing === null && naming === 'named' ? usualHere || plan.planStart(member, named) : '';
  useEffect(() => {
    if (member === null || firstOf === '') return;
    // The person pressed this plan: it is remembered with the model shown, as a pick is.
    if (picks?.runsWith === member) remember({ runsWith: member, model: firstOf });
    setModels((m) => ({ ...m, [member]: firstOf }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per plan that comes to name its models
  }, [member, firstOf]);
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
  const pickModel = (spec: string) => {
    const p = plan.planModelOf(spec);
    setOnce(false);
    setWaitFor(null);
    if (!p) {
      remember({ runsWith: 'hoody' });
      setModels((m) => ({ ...m, hoody: spec }));
      setModelOpen(false);
      return;
    }
    const itsOwn = p.model === '' && p.member === member && toPick && naming === 'none';
    // The plan alone is remembered for this page only: it names no model yet. Its own choice, taken, is a choice.
    if (p.model || itsOwn) remember({ runsWith: p.member, model: spec });
    else setPicks((was) => ({ ...(was ?? {}), runsWith: p.member, model: spec }));
    setModels((m) => ({ ...m, [p.member]: p.model ? spec : '' }));
    setOwnChoice(itsOwn ? `${cidNow}|${p.member}` : '');
    if (planStands(plansOf(p.member)) === 'ready' || (p.member === member && stands === 'ready')) {
      // No model named: the list stays open for the pick.
      if (p.model || itsOwn) setModelOpen(false);
      return;
    }
    if (!planTarget) return;
    setAsked(true);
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
      setOnce(false);
      setReviewOn((r) => ({ ...r, on: false }));
      if (href) go(href);
      else setUnlinked(true);
    }
  }, [starter, phase, cid, place, go]);
  useEffect(() => {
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
  const plain = composerPlain(draft);
  const noModel = noModelFor(runsWith, mc.evidence);
  // Nothing starts on a guess: a named agent waits for the agents read (reconcileAgent), and so does the computer's
  // default while the person has picked none (a read that failed leaves General, which the chip shows).
  const byDefault = own === null && !linked?.pick;
  const agentKnown = byDefault ? agents.rows !== undefined || agents.failed : choices.agent.kind !== 'other' || agents.rows !== undefined;
  // No approvals choice is in force yet: why.
  const unset = picks?.approvals !== undefined ? '' : prefStatus === 'loading' ? t('send.prefsLoading') : prefStatus === 'locked' ? t('send.prefsLocked') : '';
  const why = !starter ? t('send.unavailable')
    : !start.door.ok ? start.door.why || t('send.unavailable')
      : busy ? t('send.busy')
        : !opts ? t('send.pickFolder')
          : !agentKnown ? t('send.agentLoading')
            // The saved approvals decide Strict: nothing starts on the first-run default while they still open, nor when a saved
            // value does not open on this browser (locked: the default only shows), unless the approvals are picked here.
            : unset ? unset
            : member && stands === 'tooOld' ? t(`plan.old.${member}`, { computer })
            : noModel ? t('band.noModel') : '';
  const canSend = why === '' && plain.trim() !== '' && composerCount(plain) <= MAX;
  const startWith = (o: NonNullable<typeof opts>) => {
    if (!starter) return;
    setUntracked(false);
    setUnlinked(false);
    setWaitFor(null);
    // A start the starter refuses sent nothing; the page says so.
    const goes = starter.start(plain, o);
    setRefusedFor(goes ? null : plain);
    if (goes) took(draft, starter);
  };
  // What a waiting Send goes on with: any change to it ends the wait (the message stays; Send again).
  const form = JSON.stringify([cidNow, realm, plain, agentPick, folder, stored.approvals, autoReview, wanted, member ? startsOn(member) : models.hoody, thinkPick]);
  const send = () => {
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
    if (toPick) return setModelOpen(true);
    startWith(opts);
  };
  const waiting = waitFor !== null && waitFor === form;
  // The wait goes on by itself once the plan can answer; what needs the person on the way (a sign-in, a reason) opens the list.
  const mustSee = signIn?.at === 'link' || signIn?.at === 'problem' || (signIn?.at === 'working' && signIn.doing === 'install');
  useEffect(() => {
    if (waitFor === null) return;
    if (waitFor !== form) return setWaitFor(null);
    if (stands === 'ready') {
      if (!canSend || !opts) return setWaitFor(null);
      setAsked(false);
      // Signed in under the plan's name: the message stays, the list shows the model that is selected now, and Send sends it.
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
    const free = startOptsOf({ agent: agentPick, folder, approvals: stored.approvals, runsWith: 'hoody', model: providers.FREE, autoReview });
    if (goNow && free) startWith(free);
    else inputRef.current?.focus();
  };
  const startNotes: ComposerNote[] = [];
  if (waiting && member && stands === 'off' && signIn?.at === 'working') startNotes.push({ key: 'plan', text: t(`plan.getting.${member}`, { computer }), status: true });
  if (phase.k === 'waiting') startNotes.push({ key: 'start', text: t('start.waiting', { computer }), status: true });
  if (phase.k === 'starting') startNotes.push({ key: 'start', text: t('start.starting', { computer }), status: true });
  if (phase.k === 'notSent') {
    startNotes.push({ key: 'start', text: phase.why ? t('start.notSentWhy', { why: phase.why }) : t('start.notSent'), warn: true, status: true, sends: { label: t('start.again'), onPress: send, isDisabled: !canSend } });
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
  const realmColor = shell.realms.find((x) => x.id === realm)?.color;
  const firstUse = c.chats.rows !== undefined && c.chats.rows.length === 0 && c.chats.total === 0;
  // The model in use as the list holds it (a plan with no model named is the plan's own row), and its name: the computer's own.
  const modelSpec = member ? (alone ? '' : choices.model) || plan.planSpec(member, '') : choices.model;
  const agyId = member === 'antigravity' ? plan.planModelOf(modelSpec)?.model ?? '' : '';
  const modelChip = member === 'antigravity'
    ? plan.planModelName(modelSpec, claude.agy?.info?.models?.find((m) => m.id === agyId)?.label ?? '')
    : nameOfModel(mc.evidence, modelSpec, t('model.anyName'));
  // Above the composer, only while a chosen plan cannot answer: signed out, too old, or it could not be switched on.
  const planStop = member === null || !readable ? null : stands === 'signedOut' ? 'out' as const : stands === 'tooOld' ? 'old' as const : stands === 'off' && signIn?.at === 'problem' ? 'stuck' as const : null;
  // The model the chip names, for its speed bars: none while an account runs the chat.
  const chipSpec = runsWith === 'hoody' ? choices.model : null;
  // On a phone the bars take the icon's room: the name stays whole and the two choices beside it get no less.
  const phone = useIsPhone();
  const barsForIcon = phone && chipSpec === providers.FREE;
  const agentChip = choices.agent.kind === 'chat' ? t('agent.chat') : choices.agent.kind === 'general' ? t('agent.general') : choices.agent.name;
  // What this start does about approvals, said before Send: the starter reads it from the place the chat starts in. Nothing starts, and so
  // nothing is said, while no choice is in force.
  const approvalsNow = unset ? 'unknown' : approvalsStart(choices.approvals, start.auto);
  // The Options chip's summary: Strict, Claude Code and the folder, each only when it is not the default; and Allow everything
  // (the chat's own name for it) when a Default chat starts with it on, so the page never reads as asking when it will not.
  const summary = [
    ...(choices.approvals === 'strict' ? [t('summary.strict')] : []),
    ...(approvalsNow === 'everything' ? [tm('am.state.everything')] : []),
    ...(autoReview ? [t('summary.autoReview')] : []),
    ...(folder ? [folderName(folder)] : []),
  ].join(' · ');
  // The chip's visible words. Its warning sign stands beside its reason: with Allow everything on, the chip says so. Where the
  // row has no room for it (the three chips would cut each other's names: a phone, a narrow window, a long name; a terminal,
  // whose row is full at 120 columns too), the chip's spoken name says it, the sheet it opens, and the box (tellInBox).
  const mayTell = approvalsNow === 'everything' && !phone && hostEnv().browserPage === true;
  const everythingWords = t('options.chipSummary', { summary: tm('am.state.everything') });
  const chipsRef = useRef<HTMLSpanElement>(null);
  const roomy = useRowFit(chipsRef, 1, [agentChip, modelChip, chipSpec ?? '', everythingWords].join('\u0001'), mayTell, chipsNeed) === 0;
  const optionsWords = mayTell && roomy ? everythingWords : t('options.chip');
  // It is always in sight, in a terminal too: where the chip has no room for it, the box's own first line says it, as what the start asks
  // for (the agent can refuse it, and the message goes out all the same).
  const tellInBox = approvalsNow === 'everything' && optionsWords !== everythingWords;

  return (
    <div className={s.page}>
      <PageHeader
        title={t('title')}
        // While the computers are not read the name is unknown: whole sentences without it, and no dot standing for nobody.
        subtitle={computer ? t(firstUse ? 'leadFirst' : 'lead', { computer }) : t('leadHere')}
        size="lg"
        context={
          <ContextLine
            realm={{ name: where, color: realmColor }}
            {...(computer ? { computer: { name: computer, tone: row?.running ? 'ok' as const : 'neutral' as const, state: row?.running === undefined ? undefined : t(stopped ? 'where.stopped' : 'where.running') } } : {})}
            // From the computers the shell lists; no server while that list tells none.
            {...(computer && serverShown ? { server: { name: serverShown, flag: row?.flag } } : {})}
          />
        }
        meta={
          <div aria-live="polite">
            <SrOnly>{arrived ? t('title') : null}</SrOnly>
          </div>
        }
      />
      {/* The agent signed out: nothing starts before that, so its line stands alone (a stopped computer goes first). */}
      {agentOut && <AgentSignIn comp={signInComp} state={signInState} place="own" />}
      {!agentOut && <Bands
        c={c}
        one={one}
        realmPending={realmPending}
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
      {/* The first two starts reflect the current agent. All picks keep the draft. */}
      <div className={s.start}>
        <div className={s.composer}>
          <Composer
            plate
            flush
            draft={draft}
            setDraft={setDraft}
            inputRef={inputRef}
            placeholder={t('placeholder')}
            max={MAX}
            canSend={canSend}
            onSend={send}
            sendWhy={why}
            sendQuiet={why !== ''}
            notes={[
              ...(tellInBox ? [{ key: 'approvals', text: t('options.everythingOn'), warn: true, attached: true, describes: true }] : []),
              ...startNotes,
              ...(filesNote ? [{ key: 'files', text: t('files.notReady'), status: true }] : []),
              ...(dropped ? [{ key: 'dropped', text: t('agent.notOffered', { name: dropped, computer }), status: true }] : []),
              ...(linked?.note ? [{ key: 'linked', text: linked.note.kind === 'missing' ? t('agent.linkMissing', { name: linked.note.name, computer }) : t('agent.linkBad'), status: true }] : []),
            ]}
            attachments={[]}
            onAddFiles={(f) => { if ('length' in f) setFilesNote(f.length > 0); else void f.then((read) => setFilesNote(read.length > 0)); }}
            // No file is taken before the chat exists, so no picture of the screen is offered here either.
            show={false}
            onRemoveAttachment={() => {}}
            flash={false}
            onTyping={() => {}}
            slash={slash}
            mention={mention}
            tools={
              <span ref={chipsRef} className={thinkLevels.length > 0 ? `${s.chips} ${s.four}` : s.chips}>
                <AgentPicker
                  trigger={
                    <Button variant="ghost" size="sm" icon="hoody-ai-agent" literal shrink isDisabled={!readable} aria-label={t('agent.chip', { name: choices.agent.kind === 'general' ? t('agent.generalShort') : agentChip })}>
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
                <Button variant="ghost" size="sm" icon={barsForIcon ? undefined : 'hoody-ai'} literal shrink={!barsForIcon} isDisabled={!one || stopped} onPress={() => setModelOpen(true)} aria-label={t('model.chip', { name: modelChip })} aria-describedby={chipSpec === providers.FREE ? 'ai-new-model-speed' : undefined}>
                  {modelChip}
                  <SpeedBars spec={chipSpec} within wordsId="ai-new-model-speed" />
                </Button>
                <ThinkLevel of="start" levels={thinkLevels} value={thinkPick} onPick={setThink} />
                <Button variant="ghost" size="sm" icon={approvalsNow === 'everything' ? 'warn' : 'sliders'} literal shrink onPress={() => setOptionsOpen(true)} aria-label={summary ? t('options.chipSummary', { summary }) : t('options.chip')}>
                  {optionsWords}
                </Button>
              </span>
            }
          />
        </div>
        <ul className={s.suggestions} aria-label={t('sug.label')}>
          <li>
            <CutFrame innerClassName={s.choice}>
              <button type="button" className={s.sug} aria-pressed={choices.agent.kind === 'general'} onClick={() => pickAgent({ kind: 'general' })}>
                <span className={s.symbols}>
                  <Icon name="computer" size="lg" />
                  <Icon name={choices.agent.kind === 'general' ? 'check' : 'arrow-right'} />
                </span>
                <span className={s.sugText}>
                  <strong>{t('sug.general')}</strong>
                  <span>{computer ? t('sug.generalLine', { computer }) : t('sug.generalHere')}</span>
                </span>
              </button>
            </CutFrame>
          </li>
          <li>
            <CutFrame innerClassName={s.choice}>
              <button type="button" className={s.sug} aria-pressed={choices.agent.kind === 'chat'} onClick={() => pickAgent({ kind: 'chat' })}>
                <span className={s.symbols}>
                  <Icon name="sparkle" size="lg" />
                  <Icon name={choices.agent.kind === 'chat' ? 'check' : 'arrow-right'} />
                </span>
                <span className={s.sugText}>
                  <strong>{t('sug.chat')}</strong>
                  <span>{t('sug.chatLine')}</span>
                </span>
              </button>
            </CutFrame>
          </li>
          <li>
            <CutFrame innerClassName={s.choice}>
              <button type="button" className={s.sug} disabled={!one || !c.handle} onClick={() => setFolderOpen(true)}>
                <span className={s.symbols}>
                  <Icon name="files" size="lg" />
                  <Icon name="arrow-right" />
                </span>
                <span className={s.sugText}>
                  <strong>{t('sug.folder')}</strong>
                  <span>{t('sug.folderLine')}</span>
                </span>
              </button>
            </CutFrame>
          </li>
          <li>
            <CutFrame innerClassName={s.choice}>
              <Block className={s.sugDaily}>
                <Icon name="schedules" size="lg" />
                <span className={s.sugText}>
                  <strong>{t('sug.daily')}</strong>
                  <span>{computer ? t('sug.dailyLine', { computer, example: sa('prompt') + sa('ex.backups') }) : t('sug.dailyHere', { example: sa('prompt') + sa('ex.backups') })}</span>
                  <span className={s.sugLinks}>
                    <TextButton onPress={askDaily}>{t('sug.dailyAsk')}</TextButton>
                    {/* A schedule has a time and repeats; a TODO has neither. On the computer this chat would run on. */}
                    <PageLinkTo variant="plain" href={cid && computer ? schedules.createOn(computerSel({ id: cid, name: computer })) : schedules.create}>{t('sug.schedule')}</PageLinkTo>
                  </span>
                </span>
              </Block>
            </CutFrame>
          </li>
        </ul>
      </div>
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
        folders={folders}
        onFolder={setFolder}
        onApprovals={(a: Approvals) => remember({ approvals: a })}
        onAutoReview={setAutoReview}
      />
      <ChatModelDrawer
        resizeKey="ai-new-chat-model"
        overlayId="ai.new.model"
        isOpen={modelOpen}
        onOpenChange={setModelOpen}
        title={t('model.title')}
        subtitle={t('model.subtitle', { computer })}
        label={t('model.label')}
        computer={{ id: cid, name: computer, project: pid, server }}
        target={planTarget}
        realm={realm}
        catalogue={mc}
        claude={claude.claude}
        agy={claude.agy ?? null}
        value={modelSpec}
        picking={toPick && firstOf === ''}
        status={naming}
        missingName={missing}
        stands={stands}
        signing={signing}
        step={planStep}
        onPick={pickModel}
        onReady={readAgain}
        screen={PlanScreen}
        think={{ of: 'start', levels: thinkLevels, value: thinkPick, onPick: setThink }}
        note={readable && (claude.failed || unread(claude.claude) || unread(claude.agy ?? null)) && (
          <Band size="table" tone="warn" actions={<TextButton onPress={readAgain}>{t('runs.claudeRetry')}</TextButton>} /* noDetails: the sign-in read failed; retry the scoped read */>{t('model.membershipRead', { computer })}</Band>
        )}
      />
      <FolderDialog
        isOpen={folderOpen}
        onOpenChange={setFolderOpen}
        computer={computer}
        handle={c.handle}
        realm={realm}
        realmName={where}
        folders={folders}
        onOpen={(href) => {
          setFolderOpen(false);
          go(href);
        }}
      />
    </div>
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
  one: boolean;
  /** All realms, the computer's realms not read yet: no realm question until they say one is needed. */
  realmPending: boolean;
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

function Bands({ c, one, realmPending, stopped, noModel, agentsFailed, agentsError, onRetry, openComputer, chatDropped, onJustChat, onChatDroppedOk }: BandsProps) {
  const t = useStrings(strings);
  const computer = c.computerName;
  if (!one) return realmPending ? null : <Band tone="neutral">{t('band.pickRealm')}</Band>;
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

