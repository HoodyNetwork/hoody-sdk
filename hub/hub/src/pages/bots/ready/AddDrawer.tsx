// Add a ready-made Bot, built from New Bot's parts: its questions, the computer it lives on, its name and its model. The
// work is one call (create.ts) that says each step, and ends ready, refused (nothing was made) or broken off. Broken off
// is safe to go on with: the same call with the same Bot id continues and never makes a second Bot, so Go on sends
// exactly what the first press sent. Whatever happens, everything typed stays.
import { capture, onBump, plan, providers, realmLabel, useCore } from '@core';
import { agentLogin, AnatomySection, Beside, Button, CodeBlock, ComputerPicker, Drawer, FormSection, ModelPickPanel, modelName as nameOfModel, NavGuard, OutcomeBanner, PanelHint, PickerField, Row, RowNote, Spinner, Stack, TextButton, TextField, ThinkLevelLine, Track, TrackStep, followPageLink, levelRefused, modelLevels, useComputerChoice, useGo, usePageLink, useStrings, type PickerAdd, type ThinkingLevel, type TrackState } from '@kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { newBotRealm, useBotEffortCap, useBots, useComputers, useLeadCap, useModels, useRealms, useShownComputer, type Computer } from '../data';
import { DEFAULT_MODEL, botIdFromName, canHostBot, claudeTooOld, nameProblem, startComputer } from '../logic';
import { labelOf, specOf, useBotChooser, whyText } from '../model-adapters';
import { PlanScreen } from '../../board/links';
import { useNewComputer } from '../../computers/links';
import { DrawerFooter } from '../parts/Bits';
import { useComputerGoes } from '../parts/Bits.pure';
import { botComputerChoice } from '../parts/computerRow';
import { HelpersUnset } from '../parts/HelperFollow';
import { NeedServer } from '../parts/NeedServer';
import { RunsOnCapFailed } from '../parts/RunsOn';
import pageStrings from '../strings.en.json';
import { STEPS, freeName, proposedName, proposedSpec, stepLooks, stopOf, type StepLook, type Told } from './add.logic';
import { AgentOld, ClaudeOld, NoAnswer, SignInFirst } from './AgentHalt';
import { agentNow, type AgentNow } from './agentNow';
import { alone, answersOf, computerPart, freshSaid, ownZone, touched, type AllSaid, type Said } from './asks';
import type { ReadyBot } from './catalogue';
import { createBotFromTemplate, type AddInput, type AddResult } from './create';
import { useKeptForm } from './kept';
import { keepLeft, leftKey, leftOf, type Broken, type Unfinished } from './left';
import { Questions } from './Questions';
import strings from './Ready.strings.en.json';
import { whole, type T } from './words';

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

export function AddDrawer({ bot, onClose, onOpenBot }: { bot: ReadyBot; onClose: () => void; onOpenBot: (key: string) => void }) {
  const t = useStrings(strings);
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
  const into = newBotRealm(coreRealm) ?? coreRealm;

  // An Add of this Bot that broke off earlier: the drawer opens on it, with Go on.
  const [leftAt] = useState(() => leftKey(bot.id));
  const [begun] = useState(() => leftOf(leftAt));
  const [stage, setStage] = useState<Stage>(begun ?? { at: 'form' });
  // What the form holds for each question; what is sent is made of it at the press (asks.ts answersOf).
  const [said, setSaid] = useState<AllSaid>(() => begun?.said ?? freshSaid(bot));
  // Kept while it is under way too: a page that is left then ends the call, and nobody knows how far it came.
  useEffect(() => {
    keepLeft(leftAt, stage.at === 'stopped' ? { ...stage, said } : stage.at === 'working' ? { at: 'stopped', input: stage.input, told: stage.told, result: 'lost', refused: null, wentOn: false, said, made: stage.made } : null);
  }, [leftAt, stage, said]);
  const [picked, setPicked] = useState<string | undefined>(begun?.input.computerId);
  // null: the name is the Bot's own title, or the first free one after it.
  const [typedName, setTypedName] = useState<string | null>(begun?.input.name ?? null);
  // The model the person chose; null: the one the form starts on.
  const [held, setHeld] = useState<providers.Choice | null>(null);
  // The one chosen before the page was dropped (kept.ts): judged like the one the form starts on, a consent is asked again.
  const [was, setWas] = useState<string | null>(null);
  // How hard that model thinks, as chosen; what counts is that level where the model has it (`effort`).
  const [wantLevel, setWantLevel] = useState<ThinkingLevel>('');
  const [picking, setPicking] = useState(false);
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
  const realmLine = tokenAll ? ts('newBot.realmTokenAll')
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
  const [starts, setStarts] = useState(DEFAULT_MODEL);
  const model = held ? specOf(held) : was ?? starts;
  const names = { free: providers.FREE_NAME, any: ts('model.anyName') };
  // A plan's model (the person's Claude sign-in) is read and signed in in the realm the Bot goes in, and offered only where the
  // agent can run a Bot on it: an older one would make a Bot on Hoody AI models without a word.
  const onPlan = plan.planModelOf(model) !== null;
  const mc = useBotChooser(computer, computers, models, onPlan ? DEFAULT_MODEL : model, names, null, into);
  const { cap: leadCap, retry: leadCapRetry } = useLeadCap(computer);
  const rules = leadCap === false ? mc.rules : mc.planRules;
  const evidence = mc.catalogue.evidence;
  // Only where the computer's agent has a level for the Bot itself (capability bot_effort).
  const levelOwn = useBotEffortCap(computer);
  const levels = levelOwn ? modelLevels(evidence, model) : [];
  const effort = levels.find((l) => l === wantLevel);
  const proposed = proposedSpec(evidence, bot.model, leadCap === true);
  const wanted = proposed ?? DEFAULT_MODEL;
  if (starts !== wanted) setStarts(wanted);
  const modelName = onPlan ? nameOfModel(evidence, model, names.any) : labelOf(model, models, names);
  // The person's own Claude has the proposed model: whether the agent can run a Bot on it is still to be read, or could not be.
  const ownMay = held === null && was === null && proposed === null && leadCap !== false && proposedSpec(evidence, bot.model, true) !== null;
  const read = evidence !== null && evidence.catalogue.state !== 'loading';
  const reading = computer !== undefined && mc.computer !== null && ((!read && mc.catalogue.reading) || ((onPlan || ownMay) && leadCap === undefined));
  const modelLine = held || was !== null ? t('add.model.yours')
    : computer === undefined ? t('add.model.needs', { proposed: proposedName(bot.model) })
    : reading || ownMay ? undefined // Said above Add, which waits for it, or under the model with "Check again".
    : proposed ? t('add.model.proposed')
    : t('add.model.instead', { proposed: proposedName(bot.model), computer: mc.name, model: modelName });
  const judged = () => providers.judge(model === '' ? { kind: 'inherit' } : held, model, evidence, mc.catalogue.scope, rules);
  const verdict = why ? judged() : null;
  const whyNow = verdict && !verdict.ok ? verdict.why : null;
  const readFailed = whyNow === 'needs_consent' && evidence?.catalogue.state === 'failed';
  const consent = () => {
    if (!evidence || model === '') return;
    setHeld({ kind: 'model', spec: model, readiness: 'unknown', consent: true, scope: evidence.scope, seq: evidence.seq });
    setWhy(null);
  };

  // ── focus: the first field that needs the person, and into the chooser and back ──
  const inputs = useRef<Record<string, HTMLElement | null>>({});
  const nameInput = useRef<HTMLInputElement>(null);
  const modelRow = useRef<HTMLDivElement>(null);
  const chooser = useRef<HTMLDivElement>(null);
  const focusOn = useRef<'chooser' | 'model' | 'name' | { field: string } | null>(null);
  // After the draw that shows what the focus goes to.
  useEffect(() => {
    const to = focusOn.current;
    if (to === null) return;
    const el = to === 'chooser' ? chooser.current : to === 'model' ? modelRow.current : to === 'name' ? nameInput.current : inputs.current[to.field];
    // Not drawn yet (this is still the draw before, with the steps): it waits for the one that has it.
    if (!el) return;
    focusOn.current = null;
    el.focus();
  });
  const openChooser = () => {
    focusOn.current = 'chooser';
    setPicking(true);
  };
  const closeChooser = () => {
    focusOn.current = 'model';
    setPicking(false);
  };
  // A close from the chooser only leads back to the form. When the realm or the account ends there is no form to go back to.
  const closeNow = useRef(onClose);
  closeNow.current = onClose;
  useEffect(() => (picking ? onBump((reason) => { if (reason !== 'late') closeNow.current(); }) : undefined), [picking]);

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

  const form = (
    <Stack gap={4}>
      <Questions bot={bot} said={said} onSaid={answer} around={around} rows={pickRows} offRows={offRows} addFor={addFor} waits={second.waits} errors={fieldErrors} onPart={(part, el) => { inputs.current[part] = el; }} />
      <FormSection title={t('add.group.bot')}>
        <PickerField label={ts('picker.computer.label')} description={adding.waits ?? hostLine}>
          <ComputerPicker label={ts('picker.computer.label')} computers={pickRows} value={computer} onChange={(id) => { adding.drop(); pickComputer(id); }} placeholder={ts('picker.computer.placeholder')} add={adding.add} />
        </PickerField>
        {bot.computers > 1 && !alone(bot, around) && <PanelHint icon="computer">{t('add.second', { count: bot.computers })}</PanelHint>}
        <TextField
          label={ts('newBot.name')}
          description={botIdFromName(name) === '' ? undefined : t('add.folder', { folder: whole(`~/bots/${botIdFromName(name)}`) })}
          value={name}
          onChange={setName}
          errorMessage={nameShown ?? undefined}
          inputRef={nameInput}
        />
        {nameShown !== null && offered !== name && <Row><Button size="sm" literal onPress={() => setName(offered)}>{t('add.useName', { name: offered })}</Button></Row>}
      </FormSection>
      <FormSection title={t('add.group.model')}>
        <div ref={modelRow} tabIndex={-1}>
          <Stack gap={2}>
            <Row justify="between">
              <PickerField label={ts('model.title')} description={modelLine}>
                <Row gap={2}>{reading ? <Spinner /> : null}{modelName}</Row>
              </PickerField>
              <Button size="sm" isDisabled={computer === undefined} disabledReason={ts('newBot.model.needComputer')} onPress={openChooser}>{ts('newBot.model.changeName')}</Button>
            </Row>
            {!reading && <ThinkLevelLine of="model" levels={levels} value={effort ?? ''} onPick={setWantLevel} />}
            {computer !== undefined && (onPlan || ownMay) && <RunsOnCapFailed cap={leadCap} computer={mc.name} computerId={computer} onRetry={leadCapRetry} />}
            {whyNow && (
              <Row gap={2} wrap align="center">
                <RowNote>{readFailed ? ts('newBot.model.readFailed', { model: modelName, computer: mc.name }) : whyText(ts, whyNow, modelName, mc.name)}</RowNote>
                {readFailed && <TextButton onPress={() => void mc.catalogue.pressRetry()}>{ts('action.tryAgain')}</TextButton>}
                {whyNow === 'needs_consent' && <TextButton onPress={consent}>{ts('model.useAnyway')}</TextButton>}
              </Row>
            )}
          </Stack>
        </div>
      </FormSection>
    </Stack>
  );

  // Go on came back and still nobody knows whether the first message arrived: another Go on would not send it any more,
  // so the person looks into the chat. Never before a Go on was tried: it is safe, a copy sent by hand may be a second one.
  const unsaid = stage.at === 'stopped' && stage.wentOn ? messageUnknown(stage.result) : null;

  // What a press found, else what the page's own read of the Bots says already: signed out is said before the first press.
  const listOut = stage.at === 'form' && computer !== undefined ? computers.find((c) => c.id === computer && c.agentOut) : undefined;
  const halts = halt ?? (listOut ? { why: agentLogin(listOut.readError) === 'unsure' ? 'unsure' as const : 'signedOut' as const, computer: listOut.id } : null);
  const halted = halts === null || stage.at === 'working' ? undefined
    : halts.why === 'unread' ? <NoAnswer name={nameOf(halts.computer)} onRetry={stage.at === 'form' ? add : goOn} />
    : <SignInFirst key={halts.computer} id={halts.computer} name={nameOf(halts.computer)} again={stage.at === 'form' ? t('add') : unsaid ? t('openBot') : t('goOn')} shown={shownId === halts.computer} pressed={halt !== null} unsure={halts.why === 'unsure'} onSignedIn={() => void computersQ.rereadBots(halts.computer)} />;

  // A Bot that runs its programs without asking says so beside Add: the form can open without its page (Chosen.tsx).
  const besideAdd = (note?: ReactNode) => stage.at !== 'form' || !bot.autoApprove ? note
    : <Stack gap={2}><PanelHint icon="play">{t('touch.autoApprove')}</PanelHint>{note}</Stack>;

  return (
    <>
    <Drawer
      overlayId="bots-ready-add"
      resizeKey="bots-ready-add"
      isOpen
      onOpenChange={(open) => {
        if (open) return;
        if (picking) closeChooser();
        else onClose();
      }}
      size="md"
      title={picking ? ts('newBot.model.pick') : t('add.title', { name: bot.title })}
      subtitle={!picking && stage.at === 'form' ? t('add.subtitle') : undefined}
      {...(picking ? { onBack: closeChooser, backLabel: t('add.model.back') } : {})}
      dirty={stage.at === 'form' && !picking && (typed || chosen !== null || picked !== undefined)}
      {...(stage.at === 'form' ? { guardParams: ['drawer'] } : {})}
      footer={
        computers.length === 0 || picking ? undefined : (
          <DrawerFooter
            cancelLabel={stage.at === 'form' || stage.at === 'working' ? ts('ui.cancel') : ts('ui.close')}
            submitLabel={stage.at === 'form' || stage.at === 'working' ? t('add') : stage.at === 'ready' ? t('openNamed', { name: stage.input.name }) : unsaid ? t('openBot') : t('goOn')}
            isDisabled={stage.at === 'form' && (computer === undefined || reading)}
            busy={stage.at === 'working'}
            onSubmit={() => {
              if (stage.at === 'form') add();
              else if (stage.at === 'ready') onOpenBot(stage.botKey);
              else if (unsaid) onOpenBot(unsaid.botKey);
              else goOn();
            }}
            note={besideAdd(
              halted ? halted : stage.at !== 'form' ? undefined : refused?.code === 'AGENT_TOO_OLD' ? (
                <AgentOld key={refused.computer} id={refused.computer} name={nameOf(refused.computer)} words={refusedWords(t, refused.code, nameOf(refused.computer))} onOpen={agentPage} onReady={() => setRefused(null)} />
              ) : refused && claudeTooOld(refused.code) ? (
                <ClaudeOld key={refused.computer} id={refused.computer} name={nameOf(refused.computer)} realm={into} onReady={() => mc.catalogue.retry()}
                  refusal={<OutcomeBanner kind="failed" title={t('add.refused')} body={null} /* noDetails: the call answers with a code, not a rejection; the update's own line says what it means */ />} />
              ) : refused ? (
                <OutcomeBanner
                  kind="failed"
                  title={t('add.refused')}
                  body={refusedWords(t, refused.code, nameOf(refused.computer))}
                  /* noDetails: the call answers with a code, not a rejection; the words say what it means */
                />
              ) : computer === undefined && !hostWhy ? <PanelHint icon="computer">{ts('newbot.chooseHost')}</PanelHint>
              : reading ? <PanelHint icon="clock">{t('add.model.reading', { computer: mc.name })}</PanelHint> : undefined,
            )}
          />
        )
      }
    >
      {/* Back in the browser or on a phone, and an address of this page without the form, is the chooser's own Back, whatever
          the form holds. */}
      {picking && <NavGuard params={['drawer']} onBlock={(_go, stay) => { stay(); closeChooser(); }} />}
      {computersQ.isPending ? (
        <AnatomySection id="ready-add-wait" title={t('add.group.bot')} headless state={{ kind: 'loading', rows: 6 }} />
      ) : computersQ.data === undefined ? (
        <AnatomySection id="ready-add-wait" title={t('add.group.bot')} headless state={{ kind: 'failed', error: computersQ.error, onRetry: () => void computersQ.refetch() }} />
      ) : computers.length === 0 ? (
        <NoComputer onAdd={adding.add?.onPress} />
      ) : picking ? (
        // Escape here is the drawer's close, which leads back to the form (onOpenChange).
        <div ref={chooser} tabIndex={-1}>
          {/* The one picker, as New Bot's: the accounts of all three stand above the list. */}
          <ModelPickPanel
            id="ready-model"
            label={ts('model.title')}
            catalogue={computer ? mc.catalogue : null}
            computer={mc.computer}
            value={{ spec: model, thinking: '' }}
            draft={{ spec: model, thinking: '' }}
            onDraft={() => undefined}
            mode="live"
            onCommit={(_d, c) => {
              if (c) {
                setHeld(c);
                setWas(null);
                setWhy(null);
                closeChooser();
              }
              return { kind: 'done' };
            }}
            rules={rules}
            purpose="bot"
            defaultSpec={DEFAULT_MODEL}
            fallback={mc.fallback}
            offer={{ endpoint: true }}
            accountRealm={into}
            planSignIn={{ realm: into, screen: PlanScreen, tooOld: leadCap === false, use: 'bot' }}
            onBackKey={closeChooser}
            // A trip to the AI page keeps a draft of New Bot or of Settings only (core's handoff): from here there is none.
            leave={null}
          />
        </div>
      ) : stage.at === 'form' ? (
        form
      ) : stage.at === 'ready' ? (
        <Stack gap={4}>
          <OutcomeBanner kind="done" title={t('ready.title', { name: stage.input.name })} body={t('ready.body')} />
          <Notes of={stage} />
        </Stack>
      ) : (
        <Stack gap={4}>
          <Steps told={stage.told} end={stage.at === 'stopped' ? stage.result : undefined} running={t('working', { name: stage.input.name, computer: nameOf(stage.input.computerId) })} />
          {stage.at === 'working' ? null : unsaid ? <Unsaid result={unsaid} onAnother={another} /> : <Stopped result={stage.result} refused={stage.refused} onOpenBot={onOpenBot} onAnother={another} />}
          {/* What is there and what is missing stays while Claude Code is updated, and after it: only Go on changes that. */}
          {stage.at !== 'working' && !unsaid && claudeTooOld(stoppedBy(stage) ?? undefined)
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
