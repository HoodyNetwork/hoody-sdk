// New Bot from a ready-made one, in the one window (NewBotWindow). One call (create.ts) says each step, and ends ready, refused (nothing
// was made) or broken off. Broken off is safe to go on with: Go on sends exactly what the first press sent and never makes a second Bot.
// Whatever happens, everything typed stays.
// The form: above it the ways back to the shelf and to one's own words, its questions, and in the foot the
// computer, the model with its thinking level, and "More" (name and realm). From the press on the window shows the Bot starting work,
// and a Bot that is there with nothing left to say opens by itself.
import { capture, onBump, plan, providers, realmLabel, useCore } from '@core';
import { usePagesOf } from '@kit/pick';
import { agentLogin, AnatomySection, Beside, Button, CodeBlock, ComputerReads, Drawer, Link, shutComputerOf, modelName as nameOfModel, NavGuard, OutcomeBanner, PanelHint, Row, RowNote, Spinner, Stack, TextButton, TextField, Track, TrackStep, followPageLink, formatDate, formRows, levelRefused, modelLevels, choseModel, startOn, useComputerChoice, useGo, useLastModel, usePageLink, useSearchParam, useStrings, type PickerAdd, type ThinkingLevel, type TrackState } from '@kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ComputerPick } from '../../../../kit/pick';
import { planEntry } from '../../../../kit/pickers/modelViews';
import { ShortFacts, ShortForm, ShortMore, ShortNamed, ShortRest, ShortSight, ShortTold, ShortTurn } from '../../../../kit/shortform';
import { PlanScreen } from '../../../board/links';
import { useNewComputer } from '../../../computers/links';
import { useBotPlace } from '../../botPlace';
import { useBotEffortCap, useBots, useComputers, useLeadCap, useModels, useRealms, useShownComputer, type Computer } from '../../data';
import { DEFAULT_MODEL, botIdFromName, canHostBot, claudeTooOld, nameProblem, startComputer } from '../../logic';
import { labelOf, specOf, useBotChooser, whyText } from '../../model-adapters';
import { STEPS, freeName, proposedName, proposedSpec, stepLooks, stopOf, type StepLook, type Told } from '../../ready/add.logic';
import { AgentOld, ClaudeOld, NoAnswer, SignInFirst } from '../../ready/AgentHalt';
import { agentNow, type AgentNow } from '../../ready/agentNow';
import { alone, answersOf, computerPart, freshSaid, ownZone, touched, type AllSaid, type Said } from '../../ready/asks';
import { BotFigure } from '../../ready/BotFigure';
import type { ReadyBot } from '../../ready/catalogue';
import { createBotFromTemplate, type AddInput, type AddResult } from '../../ready/create';
import { useKeptForm } from '../../ready/kept';
import { keepLeft, leftKey, leftOf, type Broken, type Unfinished } from '../../ready/left';
import strings from '../../ready/Ready.strings.en.json';
import { lineOf } from '../../ready/said';
import { whole, type T } from '../../ready/words';
import pageStrings from '../../strings.en.json';
import { useComputerGoes } from '../Bits.pure';
import { botComputerChoice } from '../computerRow';
import { HelpersUnset } from '../HelperFollow';
import { NeedServer } from '../NeedServer';
import { RunsOnCapFailed } from '../RunsOn';
import { BotModel } from '../BotModel';
import { nextFrame } from './FromNothing';
import { Rhythm } from './Intro';
import { Foot, GoesOn, ModelNotes, Unchecked } from './parts';
import { ReadyForm } from './ReadyForm';
import own2 from './strings.en.json';
import w from './window.module.css';

type PageT = ReturnType<typeof useStrings<typeof pageStrings>>;
type Why = Extract<providers.Verdict, { ok: false }>['why'];

/** What the drawer shows. */
type Stage =
  | { at: 'form' }
  | { at: 'working'; input: AddInput; told: Told; made: boolean }
  | Broken
  | { at: 'ready'; input: AddInput; botKey: string; programsMissing: readonly string[]; helpersUnset?: true };

/** A step in the kit Track's own states. Its `unknown` is drawn as neither done nor a warning. */
const TRACK: Readonly<Record<StepLook, TrackState>> = { done: 'done', running: 'wait', unsure: 'unknown', stopped: 'now', later: 'later' };

/** The steps as a kit Track. The one under way is open, with the words of `running`; a step without an answer is not
 *  certain, never an error; when it broke off, the step that did not happen is the one that needs the person. */
function Steps({ told, end, running }: { told: Told; end: Unfinished | 'lost' | undefined; running: string }) {
  const t = useStrings(strings);
  const looks = stepLooks(told, end);
  const unsure = Object.values(looks).includes('unsure');
  return (
    <Track label={t('steps')} open={STEPS.find((id) => looks[id] === 'running') ?? null}>
      {STEPS.map((id) => (
        <TrackStep
          key={id}
          id={id}
          state={TRACK[looks[id]]}
          name={t(`step.${id}`)}
          tone={looks[id] === 'stopped' ? 'warn' : undefined}
          why={looks[id] === 'running' ? <>{unsure ? t('working.unsure') : running} <Spinner /></> : undefined}
        />
      ))}
    </Track>
  );
}

/** Refusals about the name whose Bot or folder is there already: that name is not offered again. */
const NAME_IN_USE: ReadonlySet<string> = new Set(['BOT_EXISTS', 'BOT_RESTING', 'FOLDER_IN_USE', 'OTHER_VERSION', 'NOT_FROM_TEMPLATE']);

/** Refusals that lead back to the form even after an earlier call had begun: the agent is too old (the Bot and its files
 *  were taken back), or the Bot or folder of this name is not the one that was begun, so going on would never end. */
const FRESH: ReadonlySet<string> = new Set(['AGENT_TOO_OLD', 'BOT_EXISTS', 'FOLDER_IN_USE', 'OTHER_VERSION', 'NOT_FROM_TEMPLATE']);

/** Codes with which the call itself says that the Bot rests: its agent is signed out or its account changed, so a Bot of
 *  this name is hidden but there. Nothing was touched. `restriction_unknown` alone does not say which (the call answers
 *  with a code and no cause): the sign-in is offered without the words "signed out". */
const RESTS: ReadonlySet<string> = new Set(['BOT_RESTING', 'hoody_auth_expired', 'restriction_unknown']);
/** At a first press the agent has just said that it is signed in. The resting Bot is then not ours to wake: it belongs to
 *  another account, and another sign-in with this one would lead to the same answer. It is said at the name. */
const othersBot = (first: boolean, code: string): boolean => first && code === 'BOT_RESTING';

/** What a refusal says at the name, or null when it is not about the name. */
function nameWords(t: T, ts: PageT, code: string): string | null {
  switch (code) {
    case 'BOT_EXISTS': return ts('newBot.name.taken');
    case 'BAD_ID': return ts('newBot.name.bad_id');
    case 'BAD_FOLDER': return t('add.err.badFolder');
    case 'FOLDER_IN_USE': return t('add.err.folder');
    case 'BOT_RESTING': return t('add.err.resting');
    // The answers never count here: the folder, named after the Bot, stands in its instructions.
    case 'TEXT_TOO_LONG': return t('add.err.tooLong');
    case 'OTHER_VERSION': return t('add.err.otherVersion');
    case 'NOT_FROM_TEMPLATE': return t('add.err.notFromTemplate');
    default: return null;
  }
}

/** A part the call says is still missing, in words. */
function missingWords(t: T, part: string): string {
  if (part === 'bot') return t('stop.missing.bot');
  if (part === 'any file type') return t('stop.missing.anyFile');
  if (part === 'first message') return t('stop.missing.message');
  return part.startsWith('file ') ? part.slice('file '.length) : part;
}

/** Why an Add was refused, for the codes that belong to no field. The code itself is named when the Hub has no words. */
function refusedWords(t: T, code: string, computer: string): string {
  switch (code) {
    case 'ANSWER_MISSING':
    case 'ANSWER_INVALID':
    case 'ANSWER_UNKNOWN': return t('add.why.unknownAnswer');
    case 'TEMPLATE_UNKNOWN': return t('add.why.unknownBot');
    case 'AGENT_TOO_OLD': return t('add.why.agentOld', { computer });
    case 'COMPUTER_REFUSED': return t('add.why.computer', { computer });
    case 'not_built_yet': return t('add.why.notYet');
    case 'FILES_NOT_LOADED': return t('add.why.files');
    default: return t('add.why.other', { code });
  }
}

/** What the form of one Bot holds while the person looks at another. A consent is not in it: it is asked again. */
export interface ReadyKept {
  said: AllSaid;
  name: string | null;
  computer: string | undefined;
  model: string | null;
  level: ThinkingLevel;
}

interface Props {
  bot: ReadyBot;
  onClose: () => void;
  onOpenBot: (key: string) => void;
  /** Back to the shelf, or to a Bot in one's own words: this form goes, a call that runs is never left by it. */
  onOther: () => void;
  onOwn: () => void;
  kept: ReadyKept | undefined;
  keep: (form: ReadyKept) => void;
  /** Opened in place of another sight: the window stands there already. */
  still: boolean;
}

export function FromReady({ bot, onClose, onOpenBot, onOther, onOwn, kept, keep, still }: Props) {
  const t = useStrings(strings);
  const tw = useStrings(own2);
  const ts = useStrings(pageStrings);
  const computersQ = useComputers();
  const botsQ = useBots();
  const realmsQ = useRealms();
  const modelsQ = useModels();
  const computers = useMemo(() => computersQ.data ?? [], [computersQ.data]);
  const bots = botsQ.data ?? [];
  const realms = realmsQ.data ?? [];
  const models = useMemo(() => modelsQ.data ?? [], [modelsQ.data]);
  const coreRealm = useCore().realm;
  const allRealms = coreRealm === 'all';

  // An Add of this Bot that broke off earlier: the drawer opens on it, with Go on.
  const [leftAt] = useState(() => leftKey(bot.id));
  const [begun] = useState(() => leftOf(leftAt));
  const [stage, setStage] = useState<Stage>(begun ?? { at: 'form' });
  // What the form holds for each question; what is sent is made of it at the press (asks.ts answersOf).
  const [said, setSaid] = useState<AllSaid>(() => begun?.said ?? kept?.said ?? freshSaid(bot));
  // Kept while it is under way too: a page that is left then ends the call, and nobody knows how far it came.
  useEffect(() => {
    keepLeft(leftAt, stage.at === 'stopped' ? { ...stage, said } : stage.at === 'working' ? { at: 'stopped', input: stage.input, told: stage.told, result: 'lost', refused: null, wentOn: false, said, made: stage.made } : null);
  }, [leftAt, stage, said]);
  const [picked, setPicked] = useState<string | undefined>(begun?.input.computerId ?? kept?.computer);
  // null: the name is the Bot's own title, or the first free one after it.
  const [typedName, setTypedName] = useState<string | null>(begun?.input.name ?? kept?.name ?? null);
  // The model the person chose; null: the one the form starts on.
  const [held, setHeld] = useState<providers.Choice | null>(null);
  // The one chosen before the page was dropped (kept.ts): judged like the one the form starts on, a consent is asked again.
  const [was, setWas] = useState<string | null>(kept?.model ?? null);
  // How hard that model thinks, as chosen; what counts is that level where the model has it (`effort`).
  const [wantLevel, setWantLevel] = useState<ThinkingLevel>(kept?.level ?? '');
  const [more, setMore] = useState(false);
  // With nothing to fill in, its rights are what there is to read before the press.
  const [may, setMay] = useState(bot.ask.length === 0);
  const mayRef = useRef<HTMLButtonElement>(null);
  const [why, setWhy] = useState<Why | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Readonly<Record<string, string>>>({});
  const [nameError, setNameError] = useState<string | null>(null);
  // Names whose folder is there already, by computer: never offered again.
  const [folders, setFolders] = useState<readonly { computer: string; id: string }[]>([]);
  const [refused, setRefused] = useState<{ code: string; computer: string } | null>(null);
  // Why the last press did not call: the agent on that computer is signed out, or it could not be read.
  const [halt, setHalt] = useState<{ why: Exclude<AgentNow, 'ready'>; computer: string } | null>(null);

  // ── the computer, by New Bot's rules ──
  const shownId = useShownComputer(computers);
  const start = startComputer(computers, undefined, shownId);
  // One that is no longer there (deleted meanwhile) is no choice any more: the person picks again, the form never moves by itself.
  const computer = picked === undefined ? start.id : computers.some((c) => c.id === picked) ? picked : undefined;
  const { realm: into, pick: pickFirst } = useBotPlace(computer);
  const realmPage = usePagesOf().realm({ id: pickFirst ? 'global' : into, name: '' });
  // The connect window of the model list is open, over the form.
  const [picking, setPicking] = useState(false);
  // The list of models is open over the form: Back closes it first.
  const [listing, setListing] = useState(false);
  const over = picking || listing;
  const [begin, setBegin] = useState<{ readonly spec: string } | null>(null);
  const [shut, setShut] = useState(0);
  const hostWhy = computer === undefined ? start.why : null;
  const choice = useComputerChoice();
  const hosts = computers.filter(canHostBot);
  const around = { zone: ownZone(), home: computer, computers: hosts };
  const rowOf = (c: Computer, disabledReason?: string) => {
    const realm = realms.find((r) => (allRealms || r.id === coreRealm) && c.realmIds?.includes(r.id));
    return botComputerChoice(choice, c, { ...(realm ? { realm: { name: realm.name } } : {}), ...(disabledReason ? { disabledReason } : {}) });
  };
  const pickRows = hosts.map((c) => rowOf(c));
  // Shown where a folder is copied from, with why the Bot cannot use them.
  const offRows = computers.filter((c) => !canHostBot(c)).map((c) => rowOf(c, t(c.state === 'running' ? 'ask.source.realm' : 'ask.source.off')));
  const tokenAll = allRealms && capture().page?.kind === 'token';
  const realm = realmLabel(coreRealm);
  const realmName = realm.kind === 'alias' ? realm.text : realms.find((r) => r.id === coreRealm)?.name;
  // The realm its agent serves, where that is not Global; an agent that serves several waits for the person's choice (as FromNothing).
  const placed = allRealms && into !== 'global' ? realms.find((r) => r.id === into)?.name ?? into : null;
  const pickRealm = (on: string | undefined) => tw('realm.pick', { computer: computers.find((c) => c.id === on)?.name ?? '' });
  const realmLine = pickFirst ? pickRealm(computer)
    : placed !== null ? ts('newbot.realm', { realm: placed })
    : tokenAll ? ts('newBot.realmTokenAll')
    : allRealms ? ts('newbot.global')
    : coreRealm === 'global' ? ts('newbot.globalSelected')
    : realmName && realmName !== coreRealm ? ts('newbot.realm', { realm: realmName })
    : ts('newbot.selectedRealm');
  const hostLine = hostWhy ? (hostWhy.kind === 'none' ? ts('newBot.host.none') : ts(`newBot.host.${hostWhy.kind}`, { name: hostWhy.name })) : realmLine;

  // ── the name ──
  // The folder is one per computer, so a Bot of any realm has its name.
  const taken = [...bots.filter((b) => b.computerId === computer).map((b) => b.id),...folders.filter((f) => f.computer === computer).map((f) => f.id)];
  const offered = freeName(bot.title, taken);
  const name = typedName ?? offered;
  const problem = nameProblem(name, taken);
  // A name of several words stands in its id with dashes: only a name that says nothing yet is not told off while empty.
  const nameShown = nameError ?? (problem ? ts(`newBot.name.${problem}`) : null);

  // ── the model ──
  // What the form starts on needs the evidence that the chooser reads, and the chooser takes the held model: it follows
  // one draw later.
  // The model the ready-made Bot comes with, then the one chosen last in the Hub (kit lastModel), then Hoody Free.
  const last = useLastModel(computer, true);
  const [starts, setStarts] = useState(DEFAULT_MODEL);
  const model = held ? specOf(held) : was ?? starts;
  const names = { free: providers.FREE_NAME, any: ts('model.anyName') };
  // A plan's model (the person's Claude sign-in) is read and signed in in the realm the Bot goes in, and offered only where the
  // agent can run a Bot on it: an older one would make a Bot on Hoody AI models without a word.
  const onPlan = plan.planModelOf(model) !== null;
  const mc = useBotChooser(computer, computers, models, onPlan ? DEFAULT_MODEL : model, names, null, into, last ? [last.spec] : []);
  const { cap: leadCap, retry: leadCapRetry } = useLeadCap(computer);
  const rules = leadCap === false ? mc.rules : mc.planRules;
  const evidence = mc.catalogue.evidence;
  // Only where the computer's agent has a level for the Bot itself (capability bot_effort).
  const levelOwn = useBotEffortCap(computer);
  const levels = levelOwn ? modelLevels(evidence, model) : [];
  const proposed = proposedSpec(evidence, bot.model, leadCap === true);
  // A plan's model only where the agent is known to run a Bot on it.
  const next = startOn(last, evidence, DEFAULT_MODEL, last && leadCap !== true && plan.planModelOf(last.spec) ? 'gone' : null);
  const wanted = proposed ?? next.spec;
  // Its level comes with the last choice, until another is chosen here.
  const levelNow = wantLevel === '' && held === null && was === null && proposed === null ? next.level : wantLevel;
  const effort = levels.find((l) => l === levelNow);
  if (starts !== wanted) setStarts(wanted);
  const modelName = onPlan ? nameOfModel(evidence, model, names.any) : labelOf(model, models, names);
  // The person's own Claude has the proposed model: whether the agent can run a Bot on it is still to be read, or could not be.
  const ownMay = held === null && was === null && proposed === null && leadCap !== false && proposedSpec(evidence, bot.model, true) !== null;
  const read = evidence !== null && evidence.catalogue.state !== 'loading';
  const reading = computer !== undefined && mc.computer !== null && ((!read && mc.catalogue.reading) || ((onPlan || ownMay) && leadCap === undefined));
  const claude = evidence && planEntry(evidence, 'claude', rules);
  // Another model than the proposed one is never chosen without a word. Where the computer says that Claude is signed out or not set up,
  // the person can change that, and the line has the way to it. Else it names the proposed model. While the computer's models are not
  // known (not read, or the read failed), nobody can say that one is missing: other lines speak then.
  const other = held === null && was === null && computer !== undefined && !reading && !ownMay && proposed === null && evidence?.catalogue.state === 'ok';
  const modelLine = !other || claude === 'unknown' || claude === 'checking' ? undefined
    : leadCap !== false && (claude === 'signedOut' || claude === 'setup')
      ? <Row gap={2} align="center" wrap><span>{tw('model.freeInstead', { free: modelName, computer: mc.name })}</span><TextButton onPress={() => setBegin({ spec: plan.planSpec('claude', '') })}>{tw('model.connect')}</TextButton></Row>
      : tw('model.instead', { proposed: proposedName(bot.model), computer: mc.name, model: modelName });
  // It stays the ready-made Bot's own model, and says so where the person's last choice is another one.
  const comes = held === null && was === null && proposed !== null && last !== null && last.spec !== proposed;
  const judged = () => providers.judge(model === '' ? { kind: 'inherit' } : held, model, evidence, mc.catalogue.scope, rules);
  const verdict = why ? judged() : null;
  const whyNow = verdict && !verdict.ok ? verdict.why : null;
  // Said in one line, in place of every other one about the model. Create goes through all the same: the computer judges the model then.
  const unchecked = computer !== undefined && evidence?.catalogue.state === 'failed' && !mc.catalogue.reading;
  const consent = () => {
    if (!evidence || model === '') return;
    setHeld({ kind: 'model', spec: model, readiness: 'unknown', consent: true, scope: evidence.scope, seq: evidence.seq });
    setWhy(null);
  };

  // ── focus: the first field that needs the person, and into the chooser and back ──
  const inputs = useRef<Record<string, HTMLElement | null>>({});
  const nameInput = useRef<HTMLInputElement>(null);
  const modelRow = useRef<HTMLDivElement>(null);
  const focusOn = useRef<'model' | 'name' | { field: string } | null>(null);
  // After the draw that shows what the focus goes to.
  useEffect(() => {
    const to = focusOn.current;
    if (to === null) return;
    const el = to === 'model' ? modelRow.current : to === 'name' ? nameInput.current : inputs.current[to.field];
    // Not drawn yet (this is still the draw before, with the steps): it waits for the one that has it.
    if (!el) return;
    focusOn.current = null;
    el.focus();
  });
  const closeWindow = () => setShut((n) => n + 1);
  // A close with the list or the connect window open only leads back to the form. When the realm or the account ends there is no form to go back to.
  const closeNow = useRef(onClose);
  closeNow.current = onClose;
  useEffect(() => (over ? onBump((reason) => { if (reason !== 'late') closeNow.current(); }) : undefined), [over]);

  // ── the call ──
  // Held from the press until its answer: a second press in that time sends nothing.
  const sending = useRef<AbortController | null>(null);
  useEffect(() => () => sending.current?.abort(), []);
  /** `from`: where the press was made, and where it leads back to when nothing is called. `modelWhy`: why the model cannot
   *  be used, said only once the agent is known to be signed in (signed out, its models cannot be read either). */
  const send = async (input: AddInput, from: { at: 'form' } | Broken, modelWhy: Why | null): Promise<void> => {
    if (sending.current) return;
    const ctl = new AbortController();
    sending.current = ctl;
    setHalt(null);
    let told: Told = {};
    // Goes on only with what an earlier call of this Add began: when none had begun, this one is a first call again.
    const goesOn = from.at === 'stopped' && from.made === true;
    let made = goesOn;
    setStage({ at: 'working', input, told, made });
    // Read now, at every press: with the agent signed out, or not known to be signed in, nothing is called.
    const agent = await agentNow(input.computerId).catch((): AgentNow => 'unread');
    if (ctl.signal.aborted) return;
    if (agent !== 'ready' || modelWhy !== null) {
      sending.current = null;
      if (agent !== 'ready') setHalt({ why: agent, computer: input.computerId });
      else {
        setWhy(modelWhy);
        focusOn.current = 'model';
      }
      setStage(from);
      return;
    }
    let result: AddResult | 'lost';
    try {
      result = await createBotFromTemplate(input, (news) => {
        told = { ...told, [news.step]: news };
        // Both are told before their first write.
        if (news.step === 'files' || news.step === 'bot') made = true;
        if (!ctl.signal.aborted) setStage({ at: 'working', input, told, made });
      }, ctl.signal, goesOn);
    } catch {
      result = 'lost';
    }
    sending.current = null;
    // The drawer is gone: nothing is left to show it in.
    if (ctl.signal.aborted) return;
    const rests = result !== 'lost' && result.state !== 'ready' && result.code !== undefined && RESTS.has(result.code) && !othersBot(!goesOn, result.code);
    if (rests) setHalt({ why: result !== 'lost' && 'code' in result && result.code === 'restriction_unknown' ? 'unsure' : 'signedOut', computer: input.computerId });
    if (rests && result !== 'lost' && result.state === 'refused') setStage(from);
    // Unfinished is said only of an Add that had begun, whatever was told of its steps.
    else if (result === 'lost' || result.state === 'unfinished') setStage({ at: 'stopped', input, told, result, refused: null, wentOn: from.at === 'stopped', made: made || result !== 'lost' });
    else if (result.state === 'ready') setStage({ at: 'ready', input, botKey: result.botKey, programsMissing: result.programsMissing, ...(result.helpersUnset ? { helpersUnset: true } : {}) });
    // Refused after an earlier call had begun: what is there stays there, so this is no fresh form.
    else if (from.at === 'stopped' && made && !FRESH.has(result.code)) setStage({ ...from, told, refused: result.code, made });
    else {
      refuse(input, result.code, result.field);
      setStage({ at: 'form' });
    }
    // The list of Bots may have changed: there is one, there may be one, or one was there for a moment and was taken back.
    const mayHaveChanged = result === 'lost' || result.state === 'ready'
      || (result.state === 'refused' ? 'bot' in told || from.at === 'stopped' : result.botKey !== null || !result.checked);
    if (mayHaveChanged) void botsQ.refetch();
  };
  /** Puts a refusal where the person can act on it: at the question, at the name, or above the button. */
  const refuse = (input: AddInput, code: string, field: string | undefined) => {
    const question = code.startsWith('ANSWER_') ? bot.ask.find((q) => q.id === field) : undefined;
    if (question) {
      setFieldErrors({ [question.id]: code === 'ANSWER_MISSING' ? t('add.err.missing') : question.type === 'url' ? t('add.err.url') : t('add.err.invalid') });
      focusOn.current = { field: question.id };
      return;
    }
    const atName = nameWords(t, ts, code);
    if (atName !== null) {
      // The refused name stays in the field, also when the form had offered it.
      setTypedName(input.name);
      setNameError(atName);
      if (NAME_IN_USE.has(code)) setFolders((was) => [...was, { computer: input.computerId, id: input.botId }]);
      focusOn.current = 'name';
      return;
    }
    setRefused({ code, computer: input.computerId });
  };
  const add = () => {
    if (sending.current || computer === undefined || reading) return;
    setRefused(null);
    setNameError(null);
    const { answers, wrong } = answersOf(t, bot, said, around);
    setFieldErrors(wrong);
    const [first] = Object.keys(wrong);
    if (first !== undefined) {
      focusOn.current = { field: first };
      return;
    }
    // The address as it is sent: with the https:// the person left out.
    setSaid((was) => ({ ...was, ...Object.fromEntries(bot.ask.filter((q) => q.type === 'url').map((q) => [q.id, { text: answers[q.id] ?? '' }])) }));
    if (problem) {
      focusOn.current = 'name';
      return;
    }
    // Not known whether the agent there can run it: said under the model, with a way to ask again.
    if (onPlan && leadCap !== true) {
      focusOn.current = 'model';
      return;
    }
    const v = judged();
    setWhy(null);
    void send({ template: bot.id, version: bot.version, answers, computerId: computer, botId: botIdFromName(name), name: name.trim(), model, ...(effort ? { effort } : {}) }, { at: 'form' }, v.ok ? null : v.why);
  };
  const goOn = () => {
    if (stage.at !== 'stopped') return;
    // The level its model refused is left out: the Bot thinks as that model does by itself.
    const { effort: _level, ...rest } = stage.input;
    void send(stage.result !== 'lost' && stage.result.level ? rest : stage.input, stage, null);
  };
  /** What broke off stays as it is; the form opens for another Bot, with the same answers and the next free name. */
  const another = () => {
    if (stage.at !== 'stopped') return;
    const { computerId, botId } = stage.input;
    setFolders((was) => [...was, { computer: computerId, id: botId }]);
    setTypedName(null);
    setHalt(null);
    setStage({ at: 'form' });
    focusOn.current = 'name';
  };

  const say = (id: string, next: Said) => {
    setSaid((was) => ({ ...was, [id]: next }));
    setFieldErrors(({ [id]: _gone, [computerPart(id)]: _too, ...rest }) => rest);
  };
  const setName = (next: string) => {
    setTypedName(next);
    setNameError(null);
  };
  const pickComputer = (id: string | undefined) => {
    if (id === computer) return;
    setPicked(id);
    // Consent, refusals and a plan's sign-in belong to the computer they were given for.
    setHeld((now) => (now?.kind === 'model' && (now.consent || plan.planModelOf(now.spec) !== null) ? null : now));
    setWas((now) => (now !== null && plan.planModelOf(now) !== null ? null : now));
    setWhy(null);
    setNameError(null);
    setRefused(null);
    setHalt(null);
  };

  // New computers over this form, for the Bot and for a question about a folder: picked once they run.
  const runs = (id: string) => hosts.some((c) => c.id === id);
  const adding = useNewComputer(pickComputer, true, runs);
  const asked = useRef('');
  const second = useNewComputer((id) => say(asked.current, { ...(said[asked.current] ?? { text: '' }), computer: id }), true, runs);
  const addFor = (question: string): PickerAdd | undefined => second.add && { ...second.add, onPress: () => { asked.current = question; second.add?.onPress(); } };
  // Another computer picked for that question meanwhile stays: the new one is not picked over it.
  const answer = (id: string, next: Said) => {
    if (id === asked.current && next.computer !== said[id]?.computer) second.drop();
    say(id, next);
  };

  const typed = touched(bot, said) || typedName !== null;
  const nameOf = (id: string): string => computers.find((c) => c.id === id)?.name ?? '';
  const chosen = held ? specOf(held) : was;
  useKeptForm(bot, hosts, stage.at === 'form' && computer !== undefined && (typed || chosen !== null || wantLevel !== '' || picking)
    ? { computer: { id: computer, name: nameOf(computer) }, name: typedName, model: chosen, level: wantLevel, said } : null, t('add.title', { name: bot.title }), (kept) => {
    // An Add that broke off has the drawer: it is there to go on with.
    if (begun) return;
    setSaid(kept.said);
    setTypedName(kept.name);
    setPicked(kept.computer.id);
    setWas(kept.model);
    setWantLevel(kept.level);
  });
  const goes = useComputerGoes();
  const agentPage = refused?.code === 'AGENT_TOO_OLD' ? goes(computers.find((c) => c.id === refused.computer)).openComputer : undefined;

  const modelRows = [
    ...formRows(evidence, { chosen: model, word: names.any, free: names.free, plans: leadCap !== false, saved: held !== null || was !== null }),
    ...(model === '' ? [{ spec: '', label: ts('newBot.model.inherit'), icon: 'ai' as const, mark: 'none' as const, state: 'ready' as const }] : []),
  ];
  const remember = (spec: string, level: ThinkingLevel) => choseModel(spec, level, nameOfModel(evidence, spec, ''));
  const pickModel = (c: providers.Choice, level: ThinkingLevel) => {
    setHeld(c);
    setWas(null);
    setWhy(null);
    setWantLevel(level);
    remember(specOf(c), level);
  };
  /** The level alone, on the model that stands there. On the ready-made Bot's own model, or a stand-in, it is this form's. */
  const pickLevel = (level: ThinkingLevel) => {
    if (held === null && was === null) {
      if (proposed === null && last?.spec === model) remember(model, level);
      setWas(model);
    } else remember(model, level);
    setWantLevel(level);
  };
  const realmFact = pickFirst ? tw('sum.realm.pick') : into === 'global' ? tw('sum.realm.all') : placed ?? realmName ?? into;
  // To another sight of the window: what stands here is there again on the way back.
  const leaveTo = (to: () => void) => {
    keep({ said, name: typedName, computer: picked, model: chosen, level: wantLevel });
    to();
  };
  // The name and what goes with it. Open by itself where the name needs the person.
  const moreOpen = more || nameShown !== null;
  const ready = stage.at === 'ready' ? stage : null;
  // Nothing is left to say about it: its page opens by itself, and until then the window still shows it starting work.
  const opens = ready !== null && ready.programsMissing.length === 0 && !ready.helpersUnset ? ready.botKey : null;
  useEffect(() => {
    if (opens !== null) onOpenBot(opens);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per Bot made
  }, [opens]);
  const form = (
    <ShortForm>
      <ShortTurn quiet>
        <TextButton icon="chevron-left" onPress={() => leaveTo(onOther)}>{tw('start.ready.other')}</TextButton>
        <TextButton icon="pen" onPress={() => leaveTo(onOwn)}>{tw('start.own')}</TextButton>
      </ShortTurn>
      <Rhythm bot={bot} cost={bot.measured?.costClass ? t('cost.day.measured', { cost: bot.measured.costClass, date: formatDate(bot.measured.date) }) : undefined} />
      <ReadyForm bot={bot} said={said} onSaid={answer} around={around} rows={pickRows} offRows={offRows} addFor={addFor} waits={second.waits} errors={fieldErrors} onPart={(part, el) => { inputs.current[part] = el; }} may={may} onMay={setMay} mayRef={mayRef} />
      {bot.computers > 1 && !alone(bot, around) && <PanelHint icon="computer">{t('add.second', { count: bot.computers })}</PanelHint>}
      {bot.signIns.map((name) => <RowNote key={name} sign={{ pixel: 'account' }}>{t('touch.signIn', { name })}</RowNote>)}
      {moreOpen && (
        <ShortRest id="ready-more" label={tw('more')}>
          <Stack gap={2}>
            <TextField
              label={ts('newBot.name')}
              description={botIdFromName(name) === '' ? undefined : t('add.folder', { folder: whole(`~/bots/${botIdFromName(name)}`) })}
              value={name}
              onChange={setName}
              errorMessage={nameShown ?? undefined}
              inputRef={nameInput}
            />
            {nameShown !== null && offered !== name && <Row><Button size="sm" literal onPress={() => setName(offered)}>{t('add.useName', { name: offered })}</Button></Row>}
          </Stack>
          <ShortFacts facts={[{ label: tw('sum.realm'), tip: realmLine, value: realmPage ? <Link variant="nav" href={realmPage}><bdi>{realmFact}</bdi></Link> : <bdi>{realmFact}</bdi> }]} />
        </ShortRest>
      )}
    </ShortForm>
  );
  // About the computer and the model: only what a person has to know or do, above the pickers in the foot.
  const hostNote = adding.waits ?? (hostWhy ? hostLine : undefined);
  const notes = (
    <>
      {hostNote ? <RowNote>{hostNote}</RowNote> : null}
      {modelLine ? <RowNote>{modelLine}</RowNote> : comes ? <RowNote>{tw('model.comes', { model: modelName })}</RowNote> : null}
      {unchecked && <Unchecked computer={mc.name} free={model === DEFAULT_MODEL ? names.free : undefined} error={evidence?.catalogue.state === 'failed' ? evidence.catalogue.err : undefined} onRetry={() => void mc.catalogue.pressRetry()} />}
      {computer !== undefined && !modelLine && !unchecked && <ModelNotes unread={modelRows.some((r) => r.why === 'unread') && !mc.catalogue.reading ? mc.catalogue.retry : undefined} />}
      {computer !== undefined && (onPlan || ownMay) && <RunsOnCapFailed cap={leadCap} computer={mc.name} computerId={computer} onRetry={leadCapRetry} />}
      {whyNow && !unchecked && (
        <Row gap={2} wrap align="center">
          <RowNote>{whyText(ts, whyNow, modelName, mc.name)}</RowNote>
          {whyNow === 'needs_consent' && <TextButton onPress={consent}>{ts('model.useAnyway')}</TextButton>}
        </Row>
      )}
    </>
  );
  const rights = tw(bot.autoApprove && bot.asksBefore.length === 0 ? 'rights.all' : 'rights.asks');
  const toMay = () => {
    setMay(true);
    mayRef.current?.focus({ preventScroll: true });
    // Once it is open: folded there is nothing under it to scroll to.
    nextFrame(() => mayRef.current?.scrollIntoView?.({ block: 'start' }));
  };
  const settings = (
    <>
      {/* The model, then the computer, as in the form one writes oneself. */}
      <div ref={modelRow} tabIndex={-1} className={w.framed}>
        {computer !== undefined && <BotModel small names={{ model: tw('set.model'), level: tw('set.level') }} key={`${computer}|${into}`} label={tw('model')} chooser={mc} realm={into} cap={leadCap}
          // Whether the proposed model can run there is still being read: none is chosen yet, and any other can be.
          value={reading && ownMay ? undefined : model} name={modelName} unset={ts('newBot.model.inherit')} level={effort ?? ''} levels={levelOwn === true} onPick={pickModel} onLevel={pickLevel}
          // A trip to the AI page keeps a draft of New Bot or of Settings only (core's handoff): from here there is none.
          leave={null} restore={null} begin={begin} onWindow={setPicking} onList={setListing} shut={shut} />}
      </div>
      <ShortNamed name={tw('set.on')}><ComputerPick size="toolbar" label={ts('picker.computer.label')} computers={pickRows} value={computer} onChange={(id) => { adding.drop(); pickComputer(id); }} placeholder={ts('picker.computer.placeholder')} add={adding.add} /></ShortNamed>
      <ShortNamed name={tw('set.can')}><ShortTold icon="shield" label={tw('rights.go', { rights })} onPress={toMay}>{rights}</ShortTold></ShortNamed>
    </>
  );
  const moreButton = <ShortMore label={tw('more')} isOpen={moreOpen} controls="ready-more" onPress={() => setMore(!moreOpen)} />;

  // Go on came back and still nobody knows whether the first message arrived: another Go on would not send it any more,
  // so the person looks into the chat. Never before a Go on was tried: it is safe, a copy sent by hand may be a second one.
  const unsaid = stage.at === 'stopped' && stage.wentOn ? messageUnknown(stage.result) : null;

  // What a press found, else what the page's own read of the Bots says already: signed out is said before the first press.
  const listOut = stage.at === 'form' && computer !== undefined ? computers.find((c) => c.id === computer && c.agentOut) : undefined;
  // A Bot can be made only where the Hub gets in: the foot says what is in the way.
  const keptOut = stage.at === 'form' ? computers.find((c) => c.id === computer && shutComputerOf(c.readError) !== null) : undefined;
  const halts = halt ?? (listOut ? { why: agentLogin(listOut.readError) === 'unsure' ? 'unsure' as const : 'signedOut' as const, computer: listOut.id } : null);
  const halted = halts === null || stage.at === 'working' ? undefined
    : halts.why === 'unread' ? <NoAnswer name={nameOf(halts.computer)} onRetry={stage.at === 'form' ? add : goOn} />
    : <SignInFirst key={halts.computer} id={halts.computer} name={nameOf(halts.computer)} again={stage.at === 'form' ? ts('newBot.create') : unsaid ? t('openBot') : t('goOn')} shown={shownId === halts.computer} pressed={halt !== null} unsure={halts.why === 'unsure'} onSignedIn={() => void computersQ.rereadBots(halts.computer)} />;

  return (
    <>
    <Drawer
      overlayId="bots-new-bot-ready"
      resizeKey="bots-new-bot-ready"
      {...(still ? { className: w.still } : {})}
      isOpen
      onOpenChange={(open) => {
        if (open) return;
        if (over) closeWindow();
        else onClose();
      }}
      size="sm"
      figure={<BotFigure slug={bot.slug} size={96} />}
      title={bot.title}
      topNote={stage.at === 'form' ? null : stage.at}
      subtitle={stage.at === 'form' ? lineOf(bot) : undefined}
      dirty={stage.at === 'form' && !over && (typed || chosen !== null || picked !== undefined)}
      {...(stage.at === 'form' ? { guardParams: ['drawer'] } : {})}
      footer={
        computers.length === 0 || stage.at === 'working' || opens !== null ? undefined : (
          <Foot
            {...(stage.at === 'form' ? { set: settings, start: moreButton } : {})}
            submitLabel={stage.at === 'form' ? ts('newBot.create') : stage.at === 'ready' ? t('openNamed', { name: stage.input.name }) : unsaid ? t('openBot') : t('goOn')}
            isDisabled={stage.at === 'form' && (computer === undefined || reading || keptOut !== undefined)}
            onSubmit={() => {
              if (stage.at === 'form') add();
              else if (stage.at === 'ready') onOpenBot(stage.botKey);
              else if (unsaid) onOpenBot(unsaid.botKey);
              else goOn();
            }}
            said={
              keptOut ? <ComputerReads failures={[{ id: keptOut.id, name: keptOut.name, error: keptOut.readError }]} /> : halted ? halted : stage.at !== 'form' ? undefined : refused?.code === 'AGENT_TOO_OLD' ? (
                <AgentOld key={refused.computer} id={refused.computer} name={nameOf(refused.computer)} words={refusedWords(t, refused.code, nameOf(refused.computer))} onOpen={agentPage} onReady={() => setRefused(null)} />
              ) : refused && claudeTooOld(refused.code) ? (
                <ClaudeOld key={refused.computer} id={refused.computer} name={nameOf(refused.computer)} realm={into} onReady={() => mc.catalogue.retry()}
                  refusal={<OutcomeBanner kind="failed" title={t('add.refused')} body={null} /* noDetails: the call answers with a code, not a rejection; the update's own line says what it means */ />} />
              ) : refused ? (
                <OutcomeBanner
                  kind="failed"
                  title={t('add.refused')}
                  body={refused.code === 'REALM_NOT_SERVED' ? pickRealm(refused.computer) : refusedWords(t, refused.code, nameOf(refused.computer))}
                  /* noDetails: the call answers with a code, not a rejection; the words say what it means */
                />
              ) : computer === undefined && !hostWhy ? <PanelHint icon="computer">{ts('newbot.chooseHost')}</PanelHint>
              : reading ? <PanelHint icon="clock">{t('add.model.reading', { computer: mc.name })}</PanelHint> : notes
            }
          />
        )
      }
    >
      {/* Back in the browser or on a phone, and an address of this page without the form, closes the list of
          models or the connect window first, whatever the form holds. */}
      {over && <NavGuard params={['drawer']} onBlock={(_go, stay) => { stay(); closeWindow(); }} />}
      {computersQ.isPending ? (
        <AnatomySection id="ready-add-wait" title={t('add.group.bot')} headless state={{ kind: 'loading', rows: 6 }} />
      ) : computersQ.data === undefined ? (
        <AnatomySection id="ready-add-wait" title={t('add.group.bot')} headless state={{ kind: 'failed', error: computersQ.error, onRetry: () => void computersQ.refetch() }} />
      ) : computers.length === 0 ? (
        <NoComputer onAdd={adding.add?.onPress} />
      ) : stage.at === 'form' ? (
        form
      ) : stage.at === 'working' || opens !== null ? (
        <>
          <GoesOn busy={stage.at === 'working'} />
          <ShortSight picture={<BotFigure slug={bot.slug} size={96} air />} title={tw('starts', { name: stage.input.name, computer: nameOf(stage.input.computerId) })}>
            {stage.at === 'working' ? <Steps told={stage.told} end={undefined} running={t('working', { name: stage.input.name, computer: nameOf(stage.input.computerId) })} /> : <Spinner />}
          </ShortSight>
        </>
      ) : stage.at === 'ready' ? (
        <Stack gap={4}>
          <OutcomeBanner kind="done" title={t('ready.title', { name: stage.input.name })} body={t('ready.body')} />
          <Notes of={stage} />
        </Stack>
      ) : (
        <Stack gap={4}>
          <Steps told={stage.told} end={stage.result} running={t('working', { name: stage.input.name, computer: nameOf(stage.input.computerId) })} />
          {unsaid ? <Unsaid result={unsaid} onAnother={another} /> : <Stopped result={stage.result} refused={stage.refused} onOpenBot={onOpenBot} onAnother={another} />}
          {/* What is there and what is missing stays while Claude Code is updated, and after it: only Go on changes that. */}
          {!unsaid && claudeTooOld(stoppedBy(stage) ?? undefined)
            ? <ClaudeOld id={stage.input.computerId} name={nameOf(stage.input.computerId)} realm={into} onReady={() => mc.catalogue.retry()} />
            : null}
        </Stack>
      )}
    </Drawer>
    <Beside panel={adding.panel} />
    <Beside panel={second.panel} />
    </>
  );
}

/** The result when all is there and only the first message is not certain, else null. */
function messageUnknown(result: Unfinished | 'lost'): (Unfinished & { botKey: string }) | null {
  return result !== 'lost' && result.botKey !== null && stopOf(result) === 'messageUnknown' ? { ...result, botKey: result.botKey } : null;
}

/** What to know of the Bot that is there: the programs the computer does not have, named, and helpers that may run on another model. */
function Notes({ of }: { of: { programsMissing: readonly string[]; helpersUnset?: true } }) {
  const t = useStrings(strings);
  return (
    <>
      {of.programsMissing.length === 0 ? null : <RowNote>{t('ready.missing', { programs: of.programsMissing.join(', ') })}</RowNote>}
      {of.helpersUnset ? <HelpersUnset /> : null}
    </>
  );
}

/** Go on could not tell whether the first message arrived: look into the chat, and here it is to copy. */
function Unsaid({ result, onAnother }: { result: Unfinished; onAnother: () => void }) {
  const t = useStrings(strings);
  return (
    <Stack gap={4}>
      <OutcomeBanner kind="pending" title={t('message.unknown.title')} known={t('message.unknown.body')} actions={<Button size="sm" onPress={onAnother}>{t('stop.another')}</Button>} /* noDetails: the call answers what it knows, not a rejection */ />
      <CodeBlock label={t('message.label')} lines={[{ code: whole(result.firstMessage.text), copy: result.firstMessage.text, copyLabel: t('message.copy') }]} lang="plain" // reason: a chat message, read whole to compare it with the chat
      />
      <Notes of={result} />
    </Stack>
  );
}

/** Why a call that had begun got no further, in the Hub's words where it has some. null: Claude Code there is too old, which its update
 *  says right below (ClaudeOld). */
const reasonOf = (t: T, code: string): string | null => (code === 'FILES_NOT_LOADED' ? t('add.why.files') : claudeTooOld(code) ? null : t('stop.reason', { code }));
/** What stopped a call that had begun, or null: a later call's refusal comes before it. */
const stoppedBy = (stage: Broken): string | null => stage.refused ?? (stage.result === 'lost' ? null : stage.result.code ?? null);

/** Broken off on the way: what is there, what is missing, and that Go on is safe. When nothing could be read back, only
 *  that: what the call calls missing may be there after all. The same when only the first message is not certain. */
function Stopped({ result, refused, onOpenBot, onAnother }: { result: Unfinished | 'lost'; refused: string | null; onOpenBot: (key: string) => void; onAnother: () => void }) {
  const t = useStrings(strings);
  const lost = result === 'lost';
  const stop = lost ? 'lost' : stopOf(result);
  const code = refused ?? (lost ? undefined : result.code);
  const why = code === undefined ? null : reasonOf(t, code);
  const key = lost ? null : result.botKey;
  const ways = (
    <>
      {key !== null ? <Button size="sm" onPress={() => onOpenBot(key)}>{t('openBot')}</Button> : null}
      <Button size="sm" onPress={onAnother}>{t('stop.another')}</Button>
    </>
  );
  if (stop === 'unchecked' || stop === 'messageUnknown')
    return (
      <Stack gap={4}>
        <OutcomeBanner
          kind="pending"
          title={t('stop.unchecked.title')}
          known={stop === 'unchecked' ? t('stop.unchecked') : t('message.unsure')}
          actions={ways}
          /* noDetails: the call answers what could not be read back, not a rejection */
        />
        {refused !== null && why !== null ? <RowNote>{why}</RowNote> : null}
        {lost ? null : <Notes of={result} />}
      </Stack>
    );
  return (
    <Stack gap={4}>
      <OutcomeBanner
        kind="failed"
        title={t('stop.title')}
        body={
          <>
            {lost ? t('stop.lost') : stop === 'withBot' ? t('stop.withBot', { what: (result.missing.length > 0 ? result.missing : ['first message']).map((m) => missingWords(t, m)).join(', ') }) : stop === 'noFiles' ? t('stop.noFiles') : t('stop.noBot')} {t('stop.goOn')}
            {!lost && refused === null && result.level ? <> {levelRefused(result.level)}</> : why !== null ? <> {why}</> : null}
          </>
        }
        actions={ways}
        /* noDetails: the call answers with a code, said in the words above, not a rejection */
      />
      {lost ? null : <Notes of={result} />}
    </Stack>
  );
}

/** No computer yet: what comes first, with the page's own words and way there. */
function NoComputer({ onAdd }: { onAdd: (() => void) | undefined }) {
  const ts = useStrings(pageStrings);
  const go = useGo();
  const to = usePageLink('computers');
  return (
    <NeedServer title={ts('list.computerRequired')}>
      <AnatomySection
        id="ready-add-computer"
        title={ts('list.computerRequired')}
        headless
        state={{
          kind: 'notHere',
          icon: 'computer',
          title: ts('list.noComputer.title'),
          body: ts('list.noComputer.body'),
          ...(onAdd ? { action: { id: 'computers', label: ts('list.noComputer.action'), onPress: onAdd } }
            : to ? { action: { id: 'computers', label: ts('list.noComputer.action'), onPress: () => followPageLink(to, go) } } : {}),
        }}
      />
    </NeedServer>
  );
}
