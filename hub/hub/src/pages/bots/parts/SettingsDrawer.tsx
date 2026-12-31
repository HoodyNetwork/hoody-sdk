// Settings: an 880 drawer with a section rail (?settings=<section>, so it deep-links and Back
// closes it). Model has one control and saves on choice with an inline outcome; Behaviour and
// Guardrails have several fields and use the sticky footer save. The outcome is said in words
// ("May not have saved" asks to check, never to resend blindly). Each section's fields are kit
// setting groups: a row per field, its help (and what the field still needs) beside its name.
// Model is the same list as New Bot's (ModelSettings): Hoody Free, the models of the person's own plans, and the rest. Every pick
// saves at once on this form's fence, a plan's model like any other (core plan.leadOfSpec says what it means for the Bot); the
// Agent's default saves ''. An ordinary model is judged against the newest evidence first. A pick made while the Bot's computer's models are
// still being read waits for that read and is judged and saved by itself once it settles (another pick replaces it). A trip to the AI page carries the text fields
// and the fence's revision; on return they seed the form (same Bot and uid only), so a Bot changed meanwhile shows the
// stale band. A model is never an unsaved edit: it is saved, or it is not chosen.
import { type Handoff, hostEnv, plan, providers, useCore } from '@core';
import { AnatomySection, Band, Button, choseModel, ComputerLetter, ComputerStatePill, useComputerChoice, useComputerStateWord, useComputerStateWords, ConfirmDialog, FormFooter, Outcome, OutcomeBanner, PickerPanel, type PickerItem, SignText, SegmentedControl, SettingGroup, SettingRow, SettingsForm, Spinner, SettingSwitch, TextButton, TextField, flagged, levelPressed, levelRefusal, modelLevels, modelName as nameOfModel, useGo, usePageLink, useStrings, useWindow, Why, type ThinkingLevel } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { links as aiLinks } from '../../ai/links';
import { heldAttempt, routingSetOf, useBotEffortCap, useBotModelSpec, useClaudeSet, useHelperAgents, useHelperLevelCap, useKeepsDayLimit, useLeadCap, WORKER_EFFORTS, type BotView, type WorkerEffort, type Lead, type Change, type Computer, type GuardrailsResult, type ModelRow, type SavedSettings, type SettingsPatch, type Workers } from '../data';
import { agentsDirty, formAgentOf, helpersOf, helpersSpec, isCombined, leadAfter, leadDiffersFromNow, leadDirty, leadAgentWaiting, leadFormOf, leadModelWaiting, leadNow, leadPatch, leadRefusalKey, leadWaiting, maskId, parseBotKey, routingBody, routingDirty, routingFormOf, routingProblem, routingRefusal, SETTINGS_SECTIONS, speechPatch, voiceDirty, voiceFormOf, voiceProblem, voiceRefusalKey, workersAfter, workersDirty, workersFormOf, type HelpersBase, workersPatch, workersProblem, workersRefusalKey, type LeadForm, type SettingsSection, type VoiceForm, type WorkersForm } from '../logic';
import { links } from '../links';
import { labelOf, specOf, useBotChooser, useReturnTrip, whyText } from '../model-adapters';
import { helperOptions, ordinaryRestart } from '../models.logic';
import { instructionsProblem, roleTooLong } from '../textRules';
import { pageFaq } from '../faq';
import strings from '../strings.en.json';
import { outcomeOf } from './Bits';
import { botComputerChoice } from './computerRow';
import { allowConfirmLines, autoStateOf } from './AutoApprove';
import { RailDrawer } from './RailDrawer';
import { ModelSettings } from './ModelSettings';
import { TooOldAnswer, TooOldLine } from './AgentTooOld';
import { limitProblem, shortDollars } from '../spend';
import { SpendLimit } from './SpendLimit';
import { ProgramSettings,programFormOf, programPatch, programProblem } from './ProgramSettings';
import { RunsOnCapFailed } from './RunsOn';
import { VoiceSettings } from './VoiceSettings';
import { FilesSettings, FileUsageFacts } from './FilesSettings';
import { fileLimitsFit, filePolicyOf, filePolicyPatch } from '../files.logic';
import { WorkersSettings } from './WorkersSettings';
import s from './pane.module.css';
import { useSettingsLastSaves, type SettingsLastSave, type SettingsLastSaves } from './settingsLastSave';

type Check = 'strict' | 'lenient' | 'off';
// The holder's last-save state lives in settingsLastSave.ts, so the Bot's pane keeps it without loading this drawer (a lazy
// chunk); re-exported here for the drawer's callers and tests.
export { useSettingsLastSaves, withLastSave, type SettingsLastSave, type SettingsLastSaves } from './settingsLastSave';
/** The save a Settings change went through: `save` (Model, Behaviour, Helpers, Voice) or `rules` (Guardrails). */
type LastSave = SettingsLastSave['hook'];

/** A section with a page of its own; `runs` is an old address (logic.ts SETTINGS_SECTIONS). `advanced` is the page Your own programs. */
type Page = Exclude<SettingsSection, 'runs'>;
const PAGES = SETTINGS_SECTIONS.filter((id): id is Page => id !== 'runs');
const active0 = (section: SettingsSection | undefined): Page => section === 'runs' || section === undefined ? 'model' : section;

const LABEL: Record<Page, 'model.title' | 'behaviour.title' | 'workers.title' | 'guard.title' | 'voice.title' | 'files.title' | 'program.page'> = {
  advanced: 'program.page',
  model: 'model.title',
  behaviour: 'behaviour.title',
  workers: 'workers.title',
  guardrails: 'guard.title',
  voice: 'voice.title',
  files: 'files.title',
};

interface Props {
  section: SettingsSection | undefined;
  onSection: (s: SettingsSection) => void;
  onClose: () => void;
  bot: BotView;
  models: readonly ModelRow[];
  computers: readonly Computer[];
  save: Change<SavedSettings, { patch: SettingsPatch; uid?: string; revision?: number }>;
  saveRules: Change<GuardrailsResult, { patch: SettingsPatch; rules: string[]; uid?: string; revision?: number }>;
  /** Kept by the holder of `save` and `saveRules` (BotPane: useSettingsLastSaves), so it lives as long as their outcomes, one
   *  entry per Bot; without it the drawer keeps its own. */
  lastSave?: SettingsLastSaves | null;
  onSaveStart?: (last: SettingsLastSave) => void;
  /** Restart the Bot's conversation (the pane's own confirm): a Runs on change applies from the next conversation. Absent: no restart offered. */
  onRestart?: () => void;
  /** A setting to bring into view and focus once on open (the header's Allow everything button, a task's approval card): focused,
   *  never changed. */
  focus?: 'allow-everything' | undefined;
  /** Called once the setting took focus, so it is not focused again. */
  onFocused?: () => void;
}

type Choice = providers.Choice;
/** Why a pick did not save: the judge's reason, or `lost` (the read it waited on ended with no answer to judge by). */
type Why = Extract<providers.Verdict, { ok: false }>['why'] | 'lost';

/**
 * How often the person reloaded this Bot's Settings form while the drawer stays open ([count, reload]). Reload remounts
 * the form from what the Bot holds now; a new opening starts at 0 again (its trip may seed it), and so does another Bot:
 * the drawer stays mounted when Back or Forward moves ?sel= with ?settings= kept, so the count is each Bot's own, and a
 * reload of one Bot never drops another's trip draft (nor does coming back to a reloaded Bot seed its trip again).
 */
export function useReloadCount(botId: string, open: boolean): readonly [number, () => void] {
  const [revs, setRevs] = useState<Readonly<Record<string, number>>>({});
  useEffect(() => {
    if (!open) setRevs({});
  }, [open]);
  return [revs[botId] ?? 0, () => setRevs((r) => ({ ...r, [botId]: (r[botId] ?? 0) + 1 }))];
}

export function SettingsDrawer({ section, onSection, onClose, bot, models, computers, save, saveRules, lastSave, onSaveStart, onRestart, focus, onFocused }: Props) {
  const t = useStrings(strings);
  // A trip back from the AI page for this Bot's computer: its draft seeds the form once (same Bot and uid only).
  const restore = useReturnTrip(section === undefined ? undefined : parseBotKey(bot.key)?.computerId, 'settings', bot.key);
  // Which of the two saves (save, saveRules) was started last, for this Bot (key and uid): held with the saves (BotPane), whose outcomes outlive the form and
  // this drawer, so a refusal they still hold keeps its owner when the drawer opens again.
  const botId = `${bot.key}:${bot.uid}`;
  const [rev, reloaded] = useReloadCount(botId, section !== undefined);
  const [ownLast, setOwnLast] = useSettingsLastSaves();
  // This Bot's own entry: a save started on another Bot since never hides what this Bot's saves still hold.
  const held = (onSaveStart ? (lastSave ?? {}) : ownLast)[botId] ?? null;
  const started = onSaveStart ?? setOwnLast;
  // The form mounts when the drawer opens, so it always starts from what the Bot holds now.
  if (section === undefined) return null;
  return (
    <BotForm key={`${botId}:${rev}:${restore?.id ?? ''}`} section={section} onSection={onSection} onClose={onClose} bot={bot} models={models} computers={computers} save={save} saveRules={saveRules} restore={rev === 0 ? restore : null} onReload={() => { save.reset(); saveRules.reset(); reloaded(); }} title={t('settings.title', { name: bot.name })} onRestart={onRestart}
      focus={focus} onFocused={onFocused}
      lastSave={held?.hook ?? null} savedSection={held?.section} onSaveStart={(hook, from, allow) => started({ bot: botId, hook, section: from, ...(allow === undefined ? {} : { allow }) })} />
  );
}

function BotForm({ section, onSection, onClose, bot, models, computers, save, saveRules, restore, onReload, title, lastSave, savedSection, onSaveStart, onRestart, focus, onFocused }: Omit<Props, 'lastSave' | 'onSaveStart'> & { restore: Handoff | null; onReload: () => void; title: string; lastSave: LastSave | null; savedSection: SettingsSection | undefined; onSaveStart: (hook: LastSave, from: SettingsSection, allow?: boolean) => void }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  // A trip back seeds the text fields only for this same Bot (key and uid); its revision becomes the fence below.
  const [seed] = useState(() => (restore?.draft?.kind === 'settings' && restore.draft.botKey === bot.key && restore.draft.uid === bot.uid ? restore.draft : null));
  // Its connect window opens once: not again when the Model section is shown a second time.
  const [tripTaken, setTripTaken] = useState(false);
  const [name, setName] = useState(seed ? seed.name : bot.name);
  const [role, setRole] = useState(seed ? seed.role : bot.role);
  const [instructions, setInstructions] = useState(seed ? seed.instructions : bot.instructions);
  const [model, setModel] = useState(bot.model);
  // How hard the Bot itself thinks: saved at the pick, as the model is.
  const [level, setLevel] = useState<WorkerEffort>(bot.effort ?? '');
  // How the last saved pick read, and why the last pick did not save (shown under the list).
  const [savedAs, setSavedAs] = useState<'ready' | 'unknown' | 'inherited'>('ready');
  const [why, setWhy] = useState<{ why: Why; spec: string; c: Choice; level: string } | null>(null);
  // A pick made before the Bot's computer's models were read: it waits for a read that settles at `seq` or later, and is
  // sent on the fence it was made on (`fence`): a Bot changed meanwhile refuses it as stale, never overwritten unseen.
  const [pickWait, setPickWait] = useState<{ c: Choice; level: string; seq: number; fence: { uid: string; revision: number }; scope: string } | null>(null);
  // Set at the close press, before the close commits: a waiting pick never sends after it.
  const closing = useRef(false);
  const [yolo, setYolo] = useState(bot.yolo);
  // The settings for programs that call the Bot.
  const [program, setProgram] = useState(() => programFormOf(bot));
  const programEdited = Object.keys(programPatch(program, bot)).length > 0;
  // What a save of them sent, until the Bot is read at the revision that save answered; and whether that read holds something else.
  const [programSent, setProgramSent] = useState<{ form: typeof program; revision: number } | null>(null);
  const [programDiffers, setProgramDiffers] = useState(false);
  const [rules, setRules] = useState(seed ? seed.rules : bot.guardrails.join('\n'));
  const [check, setCheck] = useState<Check>(bot.guardrailCheck);
  const [anyComputer, setAnyComputer] = useState(bot.allowedComputers === null);
  const [allowed, setAllowed] = useState<string[]>(bot.allowedComputers ?? []);
  const [dayLimit, setDayLimit] = useState<number | null>(bot.dayLimit ?? null);
  const [confirmOff, setConfirmOff] = useWindow('bot-guard-off');
  // Auto-approve Off to On names its effect first; Off is one press. Cancel leaves the form as it was.
  const [askYolo, setAskYolo] = useWindow('bot-allow');
  // Allow everything's switch: the header's button and a task's approval card open Behaviour with it focused (once, never changed), and its state
  // across the open tasks (a task that has not applied the saved setting) is said under it.
  const autoState = autoStateOf(bot);
  const un = bot.yoloUnapplied;
  const yoloNote = autoState === 'refused'
    ? t('bot.autoApproveRefused', { count: un?.refused ?? 0 })
    : autoState === 'mixed-on'
      ? t('bot.autoApproveMixedOn', { count: (un?.pending ?? 0) + (un?.refused ?? 0) })
      : autoState === 'mixed-off'
        ? t('bot.autoApproveMixedOff', { count: (un?.pending ?? 0) + (un?.refused ?? 0) })
        : autoState === 'unknown' && !bot.yoloUnknown
          ? t('allow.applicationUnknown')
          : undefined;
  const [modelSaved, setModelSaved] = useState(false);
  const [fileBase, setFileBase] = useState(bot.files);
  const [fileForm, setFileForm] = useState(bot.files);
  const [fileRevision, setFileRevision] = useState(bot.guardrailRevision);
  const [voiceForm, setVoiceForm] = useState<VoiceForm>(() => voiceFormOf(bot.speech.config));
  const [workersForm, setWorkersForm] = useState<WorkersForm>(() => workersFormOf(bot.workers));
  // Bumped when a newer worker policy replaces the form: the fields mount again, so typed text (a refused model entry) goes
  // with the error the new form no longer carries.
  const [workersResets, setWorkersResets] = useState(0);
  // Helpers > More for experts: a model per task (the agent's routing) and the agents a helper may work as. Their baseline is what the Bot held when the form opened, then what this form's own save left, and a newer
  // read of the Bot only while none of the section's fields is edited (with the worker policy below): an edit is never dropped from under the person, a saved value never reads as one.
  const [routingForm, setRoutingForm] = useState(() => routingFormOf(bot.routingSet));
  const [anyAgent, setAnyAgent] = useState(bot.allowedAgents === null);
  const [agents, setAgents] = useState<string[]>(bot.allowedAgents ?? []);
  const [helpersBase, setHelpersBase] = useState<HelpersBase>(() => helpersOf(bot));
  const helperReads = active0(section) === 'workers';
  const helperAgents = useHelperAgents(bot.key, helperReads);
  // The AI page shows the top bar's computer and realm: "See the agents" only where that is this Bot's.
  const top = useCore();
  const place = parseBotKey(bot.key);
  const elsewhere = top.target?.container.id !== place?.computerId || (top.realm !== 'all' && top.realm !== place?.realm);
  // Helpers must know the available memberships before one is chosen.
  const claudeSet = useClaudeSet(bot.key, helperReads);
  // The policy this form's edits are compared with: what the Bot held when the form opened, then what this form's own saves left (a second save before the Bot is read again).
  // Which section the last save came from: a refusal belongs to that one, not to whichever section is open when the shared outcome is shown.
  // Kept with the saves (SettingsLastSave.section), so a reopened form still knows which section a held outcome is from.
  const [savedFrom, setSavedFrom] = useState<SettingsSection | undefined>(savedSection);
  const [workersBase, setWorkersBase] = useState<Workers>(bot.workers);
  // The revision the baseline stands at: the Bot's when the form opened or adopted a policy, or what this form's own last save answered. A read of the Bot at an older revision is never adopted (a delayed refresh).
  const [workersRev, setWorkersRev] = useState(bot.guardrailRevision);
  // Whether a plan's model answers and which: the pick shown (`leadForm`), and what it is compared with (what the Bot held when the form opened,
  // then what this form's own save left, and a newer read of the Bot while no pick is on its way). `runsSaved`: this form saved one, so its change waits for the next conversation.
  const [leadForm, setLeadForm] = useState<LeadForm>(() => leadFormOf(bot.lead));
  // The pick the agent refused because Claude Code there is too old for a Bot.
  const [refusedOld, setRefusedOld] = useState<{ spec: string; level: WorkerEffort } | null>(null);
  const [leadBase, setLeadBase] = useState<Lead | undefined>(bot.lead);
  const [runsSaved, setRunsSaved] = useState(false);
  // This form's own save cleared Claude Code's model back to the default: no reported model says whether that differs, so the save says it applies at the restart.
  const [runsCleared, setRunsCleared] = useState(false);
  // The revision the Runs on baseline stands at (workersRev's rule): the Bot's when the form opened or took a read, or what this form's own
  // save answered. A read of the Bot at an older revision (a refresh sent before the save landed) is never taken over an acknowledged save.
  const [leadRev, setLeadRev] = useState(bot.guardrailRevision);
  // The last model save was the one for titles and quick checks: its refusal names its own way on.
  const [sideSave, setSideSave] = useState(false);
  // This form's own saves still running, each until its answer has moved the fence and the baseline: a refresh carrying the save's own write can arrive first.
  const [ownSaves, setOwnSaves] = useState(0);
  const own = (p: Promise<unknown>) => {
    setOwnSaves((n) => n + 1);
    void p.finally(() => setOwnSaves((n) => n - 1));
  };

  const editable = bot.caps.botExpect;
  const active = active0(section);
  // Opened at Allow everything (the header's button, a task's card): the switch scrolls into view and takes focus once the drawer drew it,
  // after the drawer's own first focus. The switch's input is the kit Switch's own focusable element. A browser page only: the
  // terminal has no animation frame and no DOM focus (its drawer opens at the section, the switch in its list).
  useEffect(() => {
    if (focus !== 'allow-everything' || active !== 'behaviour') return undefined;
    if (hostEnv().browserPage !== true) {
      onFocused?.();
      return undefined;
    }
    const id = requestAnimationFrame(() => {
      const row = hostEnv().browserPage ? document.querySelector<HTMLElement>('#bot-set-behaviour [data-setting="allow-everything"]') : null;
      const input = row?.querySelector<HTMLElement>('input, [role="switch"]');
      if (!input) return;
      input.focus({ preventScroll: true });
      row?.scrollIntoView?.({ block: 'nearest' });
      onFocused?.();
    });
    return () => cancelAnimationFrame(id);
  }, [focus, active, onFocused]);
  // The computers its tasks may use: those already allowed when it opened, in their order (running or not, listed or not, so each can be unticked), then the other running
  // ones, then any ticked since that stopped or left the list meanwhile (a ticked computer never vanishes from under its tick). Rows already shown never move while ticking.
  const [openAllowed] = useState<string[]>(bot.allowedComputers ?? []);
  const asChoice = useComputerChoice();
  const stateWord = useComputerStateWord();
  const stateWords = useComputerStateWords(computers.map((c) => botComputerChoice(asChoice, c).shown));
  const computerRow = (id: string): PickerItem => {
    const c = computers.find((x) => x.id === id);
    if (!c) return { id, label: maskId(id) };
    const { place, shown } = botComputerChoice(asChoice, c);
    return { id, label: c.name, lead: <ComputerLetter name={c.name} color={c.color} />, ...(place ? { note: flagged(c.flag, place) } : {}), ...(shown ? { aside: <ComputerStatePill state={shown} id={c.id} columnLabels={stateWords} />, keywords: [stateWord(shown)] } : {}) };
  };
  const runningNow = computers.filter((c) => c.state === 'running' && !openAllowed.includes(c.id));
  const computerItems: PickerItem[] = [
    ...openAllowed.map(computerRow),
    ...runningNow.map((c) => computerRow(c.id)),
    ...allowed.filter((id) => !openAllowed.includes(id) && !runningNow.some((c) => c.id === id)).map(computerRow),
  ];
  // Restricted with nothing ticked would send an empty list, which means any computer: not sendable.
  const noComputer = !anyComputer && allowed.length === 0;
  // The fence every save of this form sends (expect_uid + expect_revision): the Bot's uid and revision as this form read them, held here and never read from the live Bot per
  // save. It follows the Bot's own revision while the form agrees with it, and the revision a save of this form answered (so a second edit before the refresh, or the retry of a
  // half-saved section, is based on our own write). Another writer's change moves the revision on, so a save of these edits is refused (Discard shows the new list), never an
  // overwrite. It lives only in this form's state: a different Bot under the same address (deleted and created again) remounts the form (its key has the uid) and drops it,
  // and an answer arriving late from the earlier Bot lands on the form that no longer exists.
  const [fence, setFence] = useState({ uid: bot.uid, revision: seed ? seed.revision : bot.guardrailRevision });
  const computersBlocked = active === 'guardrails' && noComputer;
  // What a save sends for the rules: each line trimmed, blanks dropped (so the form agrees with the Bot once that is saved). The stored
  // list is read the same way: rules set through the API with padded or blank lines (the agent trims and drops them at use) are no edit.
  const linesOf = (lines: readonly string[]): string[] => lines.map((l) => l.trim()).filter((l) => l !== '');
  // Both count only while helpers may run on an ordinary model (form.llm): their fields are not drawn otherwise, so an edit there is no edit.
  // Helpers that follow the Bot have no routing of their own: going back to that takes it away (logic.ts FOLLOW_BOT).
  const routingEdited = workersForm.follow !== true && workersForm.llm && routingDirty(routingForm, helpersBase.routingSet);
  const agentsEdited = workersForm.llm && agentsDirty(anyAgent, agents, helpersBase.allowedAgents);
  const helpersDirty = routingEdited || agentsEdited;
  // Restricted with no agent ticked would send an empty list, which means any agent: not sendable (as Guardrails' computers).
  const routingStop = routingEdited ? routingProblem(routingForm) : undefined;
  const agentsStop = agentsEdited && !anyAgent && agents.length === 0;
  const rulesList = linesOf(rules.split('\n'));
  // Each section's edits: what that section's Save sends (submit). The drawer's close guard counts every section's (`dirty`);
  // a section's Save is offered only for its own, so an edit elsewhere never makes an untouched section's Save send.
  // An agent update can change what it accepts while this draft is open.
  const savedFiles = fileBase && bot.files ? { ...fileBase, supported_kinds: bot.files.supported_kinds } : fileBase;
  const filesPatch = filePolicyPatch(fileForm, savedFiles);
  const keepsLimit = useKeepsDayLimit(bot);
  const limitEdited = keepsLimit && !Object.is(dayLimit, bot.dayLimit ?? null);
  const editedIn: Record<Exclude<Page, 'model'>, boolean> = {
    behaviour: name !== bot.name || role !== bot.role || instructions !== bot.instructions || yolo !== bot.yolo,
    advanced: programEdited,
    guardrails:
      rulesList.join('\n') !== linesOf(bot.guardrails).join('\n') ||
      check !== bot.guardrailCheck ||
      limitEdited ||
      anyComputer !== (bot.allowedComputers === null) ||
      (!anyComputer && allowed.join(',') !== (bot.allowedComputers ?? []).join(',')),
    files: filesPatch !== undefined,
    voice: voiceDirty(voiceForm, bot.speech.config),
    workers: workersDirty(workersForm, workersBase) || helpersDirty,
  };
  const dirty = editedIn.behaviour || editedIn.guardrails || editedIn.voice || editedIn.files || editedIn.workers || editedIn.advanced;
  // A returned draft (a trip to the AI page and back) stands at the revision it left at, even where its text matches the Bot now: until this form's own save
  // answers, or Reload, the fence keeps that revision and a newer Bot shows Changed elsewhere, so nothing done meanwhile is overwritten unseen.
  const [draftHeld, setDraftHeld] = useState(seed !== null);
  useEffect(() => {
    // The revision only goes up (a different Bot remounts the form): a save of this form that answered a newer revision than the Bot has been read at yet is not rolled back by the clean form.
    if (!dirty && !draftHeld) setFence((f) => (bot.guardrailRevision <= f.revision ? f : { ...f, revision: bot.guardrailRevision }));
  }, [dirty, draftHeld, bot.guardrailRevision]);
  // The Bot's worker policy changed under a form with nothing to save in this section (another writer, or the refresh after this form's own save): the form and its baseline take it,
  // together with the revision the fence just followed. A form with edits keeps them and its older fence, so its save is refused as stale, never merged into another policy.
  const workersKey = JSON.stringify(bot.workers);
  const helpersKey = JSON.stringify(helpersOf(bot));
  // What was last looked at is the section's policy together with the revision it was read at: an older read judged and ignored does not hide a newer read of the same policy.
  const workersRead = `${bot.guardrailRevision}:${workersKey}:${helpersKey}`;
  const workersSeen = useRef(workersRead);
  const sectionEdited = workersDirty(workersForm, workersBase) || helpersDirty;
  useEffect(() => {
    if (workersSeen.current === workersRead) return;
    // A form with edits in the section has not taken this policy yet: it is tried again when the form is clean (the edits undone), so a baseline never stays behind a policy
    // the fence has moved past, and an edit to Routing or the agents is never hidden by a newer worker policy taken under it.
    if (sectionEdited) return;
    workersSeen.current = workersRead;
    if (bot.guardrailRevision <= workersRev) return;
    setWorkersRev(bot.guardrailRevision);
    if (JSON.stringify(workersBase) !== workersKey) {
      setWorkersBase(bot.workers);
      setWorkersForm(workersFormOf(bot.workers));
      setWorkersResets((n) => n + 1);
    }
    if (JSON.stringify(helpersBase) !== helpersKey) {
      const h = helpersOf(bot);
      setHelpersBase(h);
      setRoutingForm(routingFormOf(h.routingSet));
      setAnyAgent(h.allowedAgents === null);
      setAgents(h.allowedAgents ?? []);
    }
  }, [workersRead, workersKey, helpersKey, sectionEdited, workersBase, helpersBase, workersRev, bot]);
  // The Bot's plan or its model changed under this form (another writer, or the refresh after this form's own save): the form and its
  // baseline take it. A pick whose save has not been answered (`runsEdited`) stays shown until a read of the Bot holds it.
  const leadKey = JSON.stringify(bot.lead ?? null);
  const runsEdited = leadDirty(leadForm, leadBase);
  useEffect(() => {
    if ((runsEdited && leadDirty(leadForm, bot.lead)) || ownSaves > 0 || bot.guardrailRevision < leadRev) return;
    if (bot.guardrailRevision > leadRev) setLeadRev(bot.guardrailRevision);
    if (JSON.stringify(leadBase ?? null) === leadKey) return;
    setLeadBase(bot.lead);
    setLeadForm(leadFormOf(bot.lead));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leadKey stands for bot.lead
  }, [leadKey, runsEdited, ownSaves, bot.guardrailRevision, leadRev]);
  // So does the ordinary model (it is saved at the pick, so it is no edit): taken from each newer read of the Bot, never while a save of
  // this form is on its way or may have gone through, and never from a read older than what this form's own save answered.
  const modelRead = `${bot.guardrailRevision}:${bot.model}:${bot.effort ?? ''}`;
  const modelSeen = useRef(modelRead);
  useEffect(() => {
    if (modelSeen.current === modelRead || ownSaves > 0 || save.outcome === 'pending' || bot.guardrailRevision < fence.revision) return;
    modelSeen.current = modelRead;
    setModel(bot.model);
    setLevel(bot.effort ?? '');
  }, [modelRead, ownSaves, save.outcome, bot.guardrailRevision, bot.model, bot.effort, fence.revision]);
  // A save of this form answered a revision: the Bot holds our write at that revision, and it only ever goes up.
  const follow = (revision: number | undefined) => {
    if (revision === undefined) return;
    setFence((f) => (revision > f.revision ? { ...f, revision } : f));
    setDraftHeld(false);
  };
  // The settings for programs after a save: what the Bot is read to hold counts, not what was sent. Where the two differ, the read
  // values are shown and the group says so; a field changed again meanwhile stays.
  useEffect(() => {
    if (!programSent || bot.guardrailRevision < programSent.revision) return;
    setProgramSent(null);
    if (Object.keys(programPatch(programSent.form, bot)).length === 0) return;
    setProgramDiffers(true);
    setProgram((now) => (now === programSent.form ? programFormOf(bot) : now));
  }, [programSent, bot]);
  // A Runs on save whose answer was lost and that a read-back then proved (Check again): the Bot holds the draft at the proving read's
  // revision. The draft becomes the baseline and the fence follows that revision, so it is neither an unsaved edit nor Changed elsewhere,
  // and the next save is fenced by the Bot's revision now. Only a draft the view holds exactly is reconciled.
  useEffect(() => {
    if (!save.proved || savedFrom !== 'runs' || !bot.lead || !runsEdited || leadDirty(leadForm, bot.lead)) return;
    setLeadBase(bot.lead);
    setLeadRev((n) => Math.max(n, bot.guardrailRevision));
    follow(bot.guardrailRevision);
    setRunsSaved(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leadKey stands for bot.lead; follow only sets state
  }, [save.proved, savedFrom, leadKey, runsEdited, bot.guardrailRevision]);
  useEffect(() => {
    const proved = !!bot.files && savedFrom === 'files' && save.proved && filePolicyPatch(fileForm, bot.files) === undefined;
    const clean = !editedIn.files && bot.guardrailRevision >= fileRevision;
    if ((proved || clean) && bot.files !== fileBase) {
      setFileBase(bot.files);
      setFileForm(bot.files);
      setFileRevision(bot.guardrailRevision);
      if (proved) {
        setFence((f) => ({ ...f, revision: Math.max(f.revision, bot.guardrailRevision) }));
        setDraftHeld(false);
      }
    }
  }, [bot.files, bot.guardrailRevision, fileBase, fileForm, fileRevision, editedIn.files, save.proved, savedFrom]);
  // Model saves on the pick: it has no footer.
  const multi = active !== 'model';
  const sectionDirty = active !== 'model' && editedIn[active];
  const filesBlocked = active === 'files' && (!editable || !fence.uid || !Number.isSafeInteger(fence.revision) || fence.revision < 0 || !bot.files || !filePolicyOf(fileForm) || !fileForm || !fileLimitsFit(fileForm));
  const limitBlocked = active === 'guardrails' && limitEdited && limitProblem(dayLimit);
  const voiceBlocked = active === 'voice' && voiceProblem(voiceForm) !== undefined;
  // Behaviour sends the role and the instructions with every save: what the Bot's agent would refuse in them (too long, a
  // control or invisible character) is said at its field, and Save waits on it.
  const roleLong = active === 'behaviour' && roleTooLong(role);
  const instrProblem = active === 'behaviour' ? instructionsProblem(instructions) : null;
  const behaviourBlocked = roleLong || instrProblem !== null;
  const programBlocked = active === 'advanced' && programProblem(program, bot) !== undefined;
  // A plan's model is sent only to an agent that lists bot_backend (an older one would drop it), from a view this Hub could read.
  const { cap: leadCap, retry: leadCapRetry } = useLeadCap(parseBotKey(bot.key)?.computerId);
  // So are the levels: the Bot's own, and one for helpers that follow it.
  const levelOwn = useBotEffortCap(parseBotKey(bot.key)?.computerId);
  const levelAlone = useHelperLevelCap(parseBotKey(bot.key)?.computerId, bot.workers.follows === true);
  const workersBlocked = active === 'workers' && (workersProblem(workersForm) !== undefined || !bot.workers.known || routingStop !== undefined || agentsStop);
  // Changed elsewhere: a save was refused as stale, or a newer revision of the Bot arrived under unsaved edits (its save could only be refused, so the
  // band with Reload shows now, not after a Save; Reload takes the Bot as it is and drops the edits). A form with no edits follows the Bot on its own.
  // While this form's own save runs, the newer revision may be that save's own write, so only a refusal shows the band until it answers.
  // The agent's refusals of this form's fence are read by their code (never the message): 412 revision_mismatch is a write since this form's read
  // (Changed elsewhere: a Try again would send the same old revision and be refused again, so Reload is the way on); 412 bot_changed is another Bot
  // under this id (the Bot this form read is gone: back to the list). Guardrails' rules write reports them in its answer (its mode PATCH went through).
  type FenceRefusal = 'revision_mismatch' | 'bot_changed';
  const fenceCode = (code: string | undefined): FenceRefusal | undefined => (code === 'revision_mismatch' || code === 'bot_changed' ? code : undefined);
  const saveRefusal = save.outcome === 'failed' ? fenceCode(save.code) : undefined;
  const rulesAnswer = saveRules.outcome === 'done' ? saveRules.data?.rules : undefined;
  const rulesRefusal: FenceRefusal | undefined =
    saveRules.outcome === 'failed' ? fenceCode(saveRules.code) : rulesAnswer === 'stale' ? 'revision_mismatch' : rulesAnswer === 'gone' ? 'bot_changed' : undefined;
  // The two saves (save, saveRules) keep their outcomes side by side: a refusal belongs to the save that answered it, and only the save started last
  // (lastSave, held by SettingsDrawer) speaks for the form, so an older refusal of the other one never hides a later outcome (a failure, or one that may have gone through).
  const refusal = lastSave === 'rules' ? rulesRefusal : lastSave === 'save' ? saveRefusal : undefined;
  const gone = refusal === 'bot_changed';
  const stale = !gone && (save.outcome === 'stale' || refusal === 'revision_mismatch' || (ownSaves === 0 && (dirty || draftHeld) && bot.guardrailRevision > fence.revision));
  const go = useGo();

  /** The helpers follow the Bot again: their routing went with that save. */
  const noRouting = () => {
    const off = routingSetOf({ mode: 'off' });
    setHelpersBase((h) => ({ ...h, routingSet: off }));
    setRoutingForm(routingFormOf(off));
  };

  // Behaviour saves its fields; Guardrails saves the mode and computers, then the rules (two routes). A save whose PATCH went through but whose rules did not leaves the Bot at
  // the revision that PATCH answered, which the fence follows: the retry (the same PATCH again, then the rules) is based on it, so another writer's change since is a refusal.
  const submit = () => {
    if (gone || computersBlocked || limitBlocked || voiceBlocked || filesBlocked || workersBlocked || behaviourBlocked || programBlocked || !sectionDirty) return;
    setSavedFrom(active);
    onSaveStart(active === 'guardrails' ? 'rules' : 'save', active, active === 'behaviour' ? yolo !== bot.yolo : undefined);
    if (active === 'behaviour') {
      own(save.run({ patch: { name, role, instructions, ...(bot.yoloUnknown && !yolo ? {} : { yolo }) }, uid: fence.uid, revision: fence.revision }).then((r) => follow(r.data?.revision)));
    } else if (active === 'advanced') {
      own(save.run({ patch: programPatch(program, bot), uid: fence.uid, revision: fence.revision }).then((r) => {
        follow(r.data?.revision);
        if (r.data?.revision !== undefined) setProgramSent({ form: program, revision: r.data.revision });
      }));
    } else if (active === 'workers')
      own(save.run({ patch: { ...workersPatch(workersForm, workersBase), ...(routingEdited ? { routing: routingBody(routingForm) } : {}), ...(agentsEdited ? { allowed_agents: anyAgent ? [] : agents } : {}) }, uid: fence.uid, revision: fence.revision }).then((r) => {
        follow(r.data?.revision);
        // A level their model does not have: the choice goes back to the one that worked with that model, else to the model's own setting.
        if (r.outcome === 'failed' && levelRefusal(r.code, r.details) !== undefined) {
          const was = workersFormOf(workersBase);
          setWorkersForm((f) => ({ ...f, hThinking: f.hModel === was.hModel ? was.hThinking : '', effort: f.model === was.model && f.agent === was.agent ? was.effort : '' }));
        }
        // Saved: the Bot holds the policy the form stands for (the agent moves a Claude Code default itself when Claude Code is taken away), so the form and its baseline hold it too.
        if (r.outcome === 'done') {
          setWorkersBase(workersAfter(workersForm, workersBase));
          setWorkersRev((n) => Math.max(n, r.data?.revision ?? n));
          setWorkersForm((f) => workersFormOf(workersAfter(f, workersBase)));
          // What was sent is what the Bot holds (off drops the tiers): the edits read as saved, and going back to the earlier value is an edit again.
          setHelpersBase((h) => ({
            routingSet: routingEdited ? routingSetOf(routingBody(routingForm)) : h.routingSet,
            allowedAgents: agentsEdited ? (anyAgent ? null : [...agents]) : h.allowedAgents,
          }));
          if (workersForm.follow === true && workersBase.follows !== true) noRouting();
        }
      }));
    else if (active === 'files' && filesPatch) {
      own(save.run({ patch: { files: filesPatch }, uid: fence.uid, revision: fence.revision }).then((r) => {
        if (r.outcome !== 'done') return;
        const saved = r.data?.files ?? fileForm;
        setFileBase(saved);
        setFileForm(saved);
        setFileRevision(r.data?.revision ?? fence.revision + 1);
        follow(r.data?.revision);
      }));
    } else if (active === 'voice') own(save.run({ patch: { speech: speechPatch(voiceForm, bot.speech.config) }, uid: fence.uid, revision: fence.revision }).then((r) => follow(r.data?.revision)));
    else
      own(
        saveRules
          .run({ patch: { guardrail_check: check, allowed_computers: anyComputer ? [] : allowed, ...(limitEdited ? { day_limit_usd: dayLimit } : {}) }, rules: rulesList, uid: fence.uid, revision: fence.revision })
          .then((r) => follow(r.data?.revision)),
      );
  };
  // A save the agent answered without keeping the Runs on fields it sent (an agent older than its capability read said) is no save.
  const runsIgnored = savedFrom === 'runs' && save.outcome === 'done' && save.data?.leadIgnored === true;
  const shown: Pick<Change<unknown, never>, 'outcome' | 'code' | 'readBack'> = active === 'guardrails' && saveRules.outcome !== 'idle' ? saveRules : save;
  // The footer says the shown save's outcome, except a fence refusal (a band says it) and while a band stands; one that may have gone through always shows, with its check.
  const shownOutcome = outcomeOf(shown);
  const shownRefused = shown === saveRules ? rulesRefusal !== undefined : saveRefusal !== undefined;
  // A settled outcome belongs to the section whose Save made it (savedFrom); one that may have gone through always shows.
  const shownHere = shown === saveRules || savedFrom === active;
  const footerOutcome = shownOutcome?.kind === 'pending' || (shownHere && !(stale || gone || shownRefused)) ? shownOutcome : undefined;
  /** Discard in the footer: the shown section's own fields go back to what the Bot holds. What is edited in another section stays (with
   *  the fence it was read at); with nothing else edited the whole form is read again. */
  const discard = () => {
    if (!Object.entries(editedIn).some(([id, edited]) => edited && id !== active)) return onReload();
    if (active === 'behaviour') {
      setName(bot.name);
      setRole(bot.role);
      setInstructions(bot.instructions);
      setYolo(bot.yolo);
    } else if (active === 'advanced') {
      setProgram(programFormOf(bot));
      setProgramDiffers(false);
    } else if (active === 'guardrails') {
      setRules(bot.guardrails.join('\n'));
      setCheck(bot.guardrailCheck);
      setAnyComputer(bot.allowedComputers === null);
      setAllowed(bot.allowedComputers ?? []);
      setDayLimit(bot.dayLimit ?? null);
    } else if (active === 'voice') setVoiceForm(voiceFormOf(bot.speech.config));
    else if (active === 'files') setFileForm(fileBase);
    else if (active === 'workers') {
      setWorkersForm(workersFormOf(workersBase));
      setRoutingForm(routingFormOf(helpersBase.routingSet));
      setAnyAgent(helpersBase.allowedAgents === null);
      setAgents(helpersBase.allowedAgents ?? []);
      setWorkersResets((n) => n + 1);
    }
    // What the footer says of this section's refused save goes with the values it refused.
    if (footerOutcome?.kind === 'failed') (active === 'guardrails' && saveRules.outcome !== 'idle' ? saveRules : save).reset();
  };
  // A Behaviour save the agent refused for its instructions (400 bad_request, details.field: a tag it does not take) names them.
  const behaviourRefusal = active === 'behaviour' && savedFrom === 'behaviour' && save.outcome === 'failed' && !saveRefusal && save.code === 'bad_request' && save.details?.field === 'instructions' ? t('behaviour.refusedInstructions') : undefined;
  // One refused for a number of the settings for programs names that field, in their group.
  const programRefused = savedFrom === 'advanced' && save.outcome === 'failed' && !saveRefusal && (save.details?.field === 'wait_seconds' || save.details?.field === 'realtime_max_items') ? save.details.field : undefined;
  const limitRefused = saveRules.outcome === 'failed' && !rulesRefusal && saveRules.details?.field === 'day_limit_usd';
  // A refused voice save says which setting the agent did not take (from its code and details, never its text).
  const refusalKey = active === 'voice' && savedFrom === 'voice' && save.outcome === 'failed' && !saveRefusal ? voiceRefusalKey(save.code, save.details) : undefined;
  const voiceRefusal = active === 'voice' && savedFrom === 'voice' && save.outcome === 'failed' && !saveRefusal ? (refusalKey ? t(refusalKey as 'voice.refused.generic') : t('voice.refused.generic')) : undefined;
  // A refused Helpers save says which choice the agent did not take (from its code and details, never its text).
  const routingRefused = active === 'workers' && savedFrom === 'workers' && save.outcome === 'failed' && !saveRefusal ? routingRefusal(save.code, save.details) : undefined;
  const workersRefusal = active === 'workers' && savedFrom === 'workers' && save.outcome === 'failed' && !saveRefusal && !routingRefused ? levelRefusal(save.code, save.details) ?? t((workersRefusalKey(save.code, save.details, formAgentOf(workersForm)) ?? 'workers.refused.generic') as 'workers.refused.generic') : undefined;
  // A refused model save says what the agent did not take (from its code and details, never its text); an answer that kept nothing of it is no save.
  const modelRefusal = active !== 'model' ? undefined
    : runsIgnored ? t('model.ignored')
    : save.outcome !== 'failed' || saveRefusal || (savedFrom !== 'runs' && savedFrom !== 'model') ? undefined
    : sideSave && save.code === 'model_unavailable' ? t('newBot.model.refusedSmall')
    : save.code === 'model_unavailable' && (savedFrom === 'model' || save.details?.field === 'model') ? t('model.refused')
    : levelRefusal(save.code, save.details) ?? (savedFrom === 'runs' ? t(leadRefusalKey(save.code, save.details)) : t('settings.failed'));
  // The backend the Bot switches to when its conversation restarts (the view's word), or the Claude model it switches to (a model-only
  // save while a Claude Code conversation runs another one it reported), else a change this form just saved that differs from what the
  // current conversation runs (a save back to what it runs waits for nothing).
  // All judged on the acknowledged choice (the baseline: what the Bot holds, or this form's own save before the view has caught up),
  // with the current conversation's own fields from the view: a lagging view never offers a restart the save made needless.
  const ack: BotView = leadBase && bot.lead ? { ...bot, lead: { ...leadBase, sessionBackend: bot.lead.sessionBackend } } : bot;
  const waiting = leadWaiting(ack);
  const agentWaiting = waiting === null ? leadAgentWaiting(ack) : null;
  const modelWaiting = waiting === null && agentWaiting === null ? leadModelWaiting(ack) : null;
  const ownSaved = runsSaved && (save.outcome === 'done' || save.proved === true);
  const appliesNext = waiting === null && agentWaiting === null && modelWaiting === null && ownSaved && !runsIgnored && leadBase !== undefined && (leadDiffersFromNow(ack, leadBase) || (runsCleared && leadNow(ack) === 'acp'));
  // An ordinary model saved while the conversation runs another ordinary one waits too; so does one this form just saved while the
  // conversation has not said its own.
  const savedModel = modelSaved ? model : bot.model;
  const savedSpec = useBotModelSpec(bot.key, { model: savedModel });
  const ordinary = ordinaryRestart(ack, savedSpec);
  const ordinaryWaits = ordinary === 'waits' || (ordinary === 'cant_tell' && modelSaved && !sideSave && save.outcome === 'done');
  // A restart while a save is running or may have gone through could start the conversation before the choice lands: it waits for that save.
  const restartHeld = save.running || save.outcome === 'pending' || ownSaves > 0;
  const rulesState = active === 'guardrails' && saveRules.outcome === 'done' ? saveRules.data?.rules : undefined;
  /** "Check the rules" after a save that may have gone through: the rules the Bot holds are shown by Discard's own way, so what is edited
   *  in another section stays. Not before the Bot was read again since that save: it would still show the rules from before it. */
  const canCheckRules = rulesState === 'unknown' && bot.guardrailRevision >= fence.revision;

  const botAt = parseBotKey(bot.key);
  const botComputer = botAt?.computerId;
  const modelNames = { free: providers.FREE_NAME, any: t('model.anyName') };
  // The plans are read in the realm the Bot lives in, with the models.
  const helperHeld = [workersForm.hModel, routingForm.light.model, routingForm.heavy.model];
  const mc = useBotChooser(botComputer, computers, models, model, modelNames, null, botAt?.realm ?? null, helperHeld);
  // The helper and tier lists offer what the Bot's computer can run now (its catalogue and readiness, as the Model section
  // judges), never the unscoped models read: a model that needs a key is not offered; a held one stays.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the held specs are the deps
  const helperModels = useMemo(() => helperOptions(mc.catalogue.evidence, helperHeld, modelNames), [mc.catalogue.evidence, helperHeld.join('\n'), modelNames.any]);
  const aiPage = usePageLink('ai');
  const saveBusy = save.running || save.outcome === 'pending';
  // The trip to the AI page carries the text fields and the fence's revision; the other sections are asked about.
  const unsaved = (): string[] => [
    ...(yolo !== bot.yolo ? [t('behaviour.title')] : []),
    ...(programEdited ? [t('program.page')] : []),
    ...(voiceDirty(voiceForm, bot.speech.config) ? [t('voice.title')] : []),
    ...(workersDirty(workersForm, workersBase) || helpersDirty ? [t('workers.title')] : []),
    ...(check !== bot.guardrailCheck || anyComputer !== (bot.allowedComputers === null) || (!anyComputer && allowed.join(',') !== (bot.allowedComputers ?? []).join(',')) ? [t('guard.title')] : []),
    // Files edits do not travel with the trip either: the person is asked about them like the others.
    ...(editedIn.files ? [t('files.title')] : []),
  ];
  const leave =
    aiPage && botComputer
      ? {
          origin: { page: 'bots' as const, href: helperReads ? links.settings(bot.key).replace('settings=model', 'settings=workers') : links.settings(bot.key), label: title, focus: helperReads ? 'helpers-mc-h' : 'set-mc-h' },
          draft: () => ({ kind: 'settings' as const, botKey: bot.key, uid: fence.uid, revision: fence.revision, name, role, instructions, rules }),
          blocked: saveBusy || saveRules.running || saveRules.outcome === 'pending' ? t('model.wait') : null,
          unsaved,
          to: aiLinks.handoff,
        }
      : null;
  /** Wait for the Bot's computer's models (a read that settles after now; `again`: Try again, a new read), then judge the
   *  pick `c` again and save it. */
  // The read's scope (account, realm, the computer's address, generation): a waiting pick belongs to the one it was made in.
  const sc = mc.catalogue.scope;
  const scopeNow = sc ? `${sc.account}|${sc.realm}|${sc.computer}|${sc.gen}|${sc.boot}` : '';
  const waitPick = (c: Choice, again: boolean, withLevel: string) => {
    setWhy(null);
    const floor = (mc.catalogue.settledSeq ?? 0) + 1;
    let seq = floor;
    if (again) {
      // Wait for the read this press asked for, not one already running (it may answer first).
      const f = mc.catalogue.pressRetry();
      seq = typeof f === 'number' ? Math.max(f, floor) : floor;
    } else if (!mc.catalogue.reading) mc.catalogue.retry();
    setPickWait({ c, level: withLevel, seq, fence: { uid: fence.uid, revision: fence.revision }, scope: scopeNow });
  };
  /** A pick: judged against the newest evidence for the Bot's computer, then saved at once; not ok saves nothing. Not read
   *  yet (and the computer has an address): the pick waits for the read; `settled`: the call the wait makes, never waits. */
  const pickModel = (c: Choice, settled = false, on: { uid: string; revision: number } = fence, withLevel: string = level) => {
    const spec = specOf(c);
    setPickWait(null);
    if (gone || save.outcome === 'pending' || closing.current) return;
    // A plan's model asks nothing of the models read: the list signed it in and switched it on before it handed it over.
    const to = plan.leadOfSpec(spec);
    const onPlan = to.backend === 'acp';
    const v = onPlan ? { ok: true as const, readiness: c.kind === 'model' ? c.readiness : ('unknown' as const) } : mc.judge(c, spec);
    if (!v.ok) {
      if (v.why === 'unread' && mc.computer && !settled) return waitPick(c, false, withLevel);
      return setWhy({ why: v.why === 'unread' && mc.computer ? 'lost' : v.why, spec, c, level: withLevel });
    }
    setWhy(null);
    // Who answers, and with what: only the keys that change are sent, in the one fenced PATCH. An ordinary model that is the one kept
    // for titles already is no change of `model`; a plan's model leaves that one as it is.
    const next: LeadForm = onPlan ? { backend: 'acp', model: to.model, ...(to.agent ? { agent: to.agent } : {}) } : { ...leadForm, backend: 'llm' };
    const base = leadBase;
    const lead = leadPatch(next, base);
    const switches = Object.keys(lead).length > 0;
    if ((switches || onPlan) && (leadCap !== true || !editable || !bot.lead)) return;
    if (!switches && (onPlan || spec === model)) return;
    const was = { model, leadForm, level };
    const called = nameOfModel(mc.catalogue.evidence, spec, '');
    // The level pressed with it, else the one in use, where the new model takes it; else the model's own setting.
    const nextLevel = levelOwn ? levelPressed(mc.catalogue.evidence, spec, WORKER_EFFORTS.find((e) => e === withLevel) ?? '') : level;
    setLeadForm(next);
    setLevel(nextLevel);
    if (!onPlan) setModel(spec);
    setSavedAs(v.readiness);
    setRefusedOld(null);
    setSideSave(false);
    const owner = switches ? 'runs' : 'model';
    setSavedFrom(owner);
    onSaveStart('save', owner);
    setModelSaved(false);
    setRunsSaved(false);
    setRunsCleared(false);
    own(
      save.run({ patch: { ...(onPlan || spec === model ? {} : { model: spec }), ...lead, ...(nextLevel === level ? {} : { effort: nextLevel }) }, uid: on.uid, revision: on.revision }).then((r) => {
        const kept = r.outcome === 'done' && !r.data?.leadIgnored;
        setModelSaved(kept);
        // Another model for a Bot, once it is saved, is a choice: the next new thing starts with it (kit lastModel).
        if (kept) choseModel(spec, nextLevel, called);
        if (switches && base && kept) {
          // Saved: the Bot holds the choice (from its next conversation). Every PATCH moves the revision up, so a read older than the
          // answered one is a refresh sent before it landed and never rolls the form back.
          const after = leadAfter(next, base);
          setLeadBase(after);
          setLeadForm(leadFormOf(after));
          setLeadRev((n) => Math.max(n, r.data?.revision ?? on.revision + 1));
          setRunsSaved(true);
          setRunsCleared(after.backend === 'acp' && after.delegatedModel === '' && base.delegatedModel.trim() !== '');
        }
        follow(r.data?.revision);
        if (r.outcome === 'failed' && r.code === 'delegated_version_unsupported') setRefusedOld({ spec, level: nextLevel });
        // A definite refusal, nothing sent, or an answer that kept nothing of it: the list shows the model the Bot still holds again, so
        // picking the refused one sends it again. One that may have gone through (pending) keeps the pick: it is not known to have failed.
        if (r.outcome === 'failed' || r.outcome === 'not_sent' || (r.outcome === 'done' && !kept)) {
          setLeadForm(was.leadForm);
          setLevel(was.level);
          setModel((m) => (m === spec ? was.model : m));
        }
      }),
    );
  };
  /** Use it anyway: the person's word for a model nobody could check, on the evidence shown now. */
  const takeAnyway = (spec: string, withLevel: string) => {
    const e = mc.catalogue.evidence;
    if (e) pickModel({ kind: 'model', spec, readiness: 'unknown', consent: true, scope: e.scope, seq: e.seq }, false, fence, withLevel);
  };
  /** One thing beside the model that answers: its own save at the pick, which touches nothing else. `show` draws it, `back` undoes that
   *  when the save did not go through. */
  const pickBeside = (patch: SettingsPatch, show: () => void, back: () => void) => {
    if (gone || saveBusy || closing.current) return;
    setPickWait(null);
    setWhy(null);
    show();
    setSavedAs('ready');
    setSideSave(true);
    setSavedFrom('model');
    onSaveStart('save', 'model');
    setModelSaved(false);
    own(
      save.run({ patch, uid: fence.uid, revision: fence.revision }).then((r) => {
        setModelSaved(r.outcome === 'done');
        follow(r.data?.revision);
        if (r.outcome === 'failed' || r.outcome === 'not_sent') back();
      }),
    );
  };
  /** The model for titles and quick checks beside a plan's model. */
  const pickSmall = (spec: string) => {
    const was = model;
    if (spec !== was) pickBeside({ model: spec }, () => setModel(spec), () => setModel((m) => (m === spec ? was : m)));
  };
  /** How hard the Bot itself thinks, from its next message. */
  const pickLevel = (to: ThinkingLevel) => {
    const was = level;
    const next = WORKER_EFFORTS.find((e) => e === to);
    if (next !== undefined && next !== was) pickBeside({ effort: next }, () => setLevel(next), () => setLevel((l) => (l === next ? was : l)));
  };

  // A waiting pick, once its read settled: judged again and saved, while the Model section shows. A read that ended with
  // nothing settled says so (Try again); a computer with no address says it is not ready.
  const settledSeq = mc.catalogue.settledSeq ?? 0;
  useEffect(() => {
    if (!pickWait) return;
    // Another section, a gone Bot, a close, a save whose outcome is unknown, or another computer address or account: the
    // pick is over (nothing is sent; pick again).
    if (active !== 'model' || gone || closing.current || save.outcome === 'pending' || pickWait.scope !== scopeNow) {
      setPickWait(null);
      return;
    }
    const c = pickWait.c;
    if (settledSeq < pickWait.seq) {
      if (mc.catalogue.reading && mc.computer) return;
      setPickWait(null);
      setWhy({ why: mc.computer ? 'lost' : 'unread', spec: specOf(c), c, level: pickWait.level });
      return;
    }
    pickModel(c, true, pickWait.fence, pickWait.level);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the wait or the read moves
  }, [pickWait, active, gone, settledSeq, mc.catalogue.reading, mc.computer, save.outcome, scopeNow]);
  // "Not ready" lasts only while the computer has no address.
  useEffect(() => {
    if (why?.why === 'unread' && mc.computer) setWhy(null);
  }, [why, mc.computer]);

  // A section reports its saved setting, never a draft or the optimistic pick in the list.
  const heldModel = savedModel;
  const specFor = (l: Lead | LeadForm | undefined, ordinary: string) => {
    if (l?.backend !== 'acp') return ordinary;
    const f = 'delegatedModel' in l ? leadFormOf(l) : l;
    return plan.specOfLead({ backend: 'acp', model: f.model, ...(f.agent ? { agent: f.agent } : {}) }, ordinary);
  };
  // The levels of the model shown as chosen; none on an agent without a level for the Bot itself.
  const levels = levelOwn ? modelLevels(mc.catalogue.evidence, specFor(leadForm, model)) : [];
  // The one name of the model that answers, a plan's or an ordinary one.
  const nameFor = (spec: string) => (spec === '' ? t('newBot.model.inherit') : plan.planModelOf(spec) ? nameOfModel(mc.catalogue.evidence, spec, modelNames.any) : labelOf(spec, models, modelNames));
  const heldSpec = specFor(leadBase, heldModel);
  const modelLabel = nameFor(heldSpec);
  // What new helpers run on now, as saved: the Bot's own model while they follow it, a model per task, or the one chosen for them ('' = the
  // AI page's default). A combined model answers for the Bot alone.
  const combined = isCombined(heldSpec);
  const botModel = heldSpec === '' ? '' : modelLabel;
  const following = workersBase.follows === true && !combined;
  const perTask = !following && helpersBase.routingSet.mode === 'auto' && workersBase.backend === 'llm';
  const helpersOwn = following || perTask || helpersSpec(workersBase) === '' ? '' : nameFor(helpersSpec(workersBase));
  const helpersValue = following ? t('helpers.whose.same') : perTask ? t('helpers.nowRouting') : helpersOwn === '' ? t('helpers.aiPage') : helpersOwn;
  const ruleCount = bot.guardrails.length;
  // The model kept for titles and quick checks: what the computer can run now, and the one it holds.
  const smallModels = useMemo(() => helperOptions(mc.catalogue.evidence, model, modelNames), [mc.catalogue.evidence, model, modelNames.any]); // eslint-disable-line react-hooks/exhaustive-deps -- the names are the page's own words
  const ruleWords = ruleCount === 0 ? t('guard.rail.none') : bot.guardrailCheck === 'off' ? t('guard.rail.off') : t('guard.rail.rules', { count: ruleCount });
  const summaries: Record<Page, string> = {
    model: modelLabel,
    // Whether it asks first, as saved and across its open tasks.
    behaviour: t(autoState === 'on' ? 'behaviour.rail.on' : autoState === 'off' ? 'bot.autoApproveOff' : autoState === 'unknown' ? 'behaviour.rail.unknown' : 'behaviour.rail.mixed'),
    advanced: t('program.rail'),
    voice: t(bot.speech.config ? 'voice.rail.custom' : 'voice.rail.default'),
    files: !bot.files ? t('about.runs.unknown') : t(bot.files.accept_owner ? 'files.rail.on' : 'files.rail.off'),
    workers: !workersBase.known ? t('about.workers.unknown') : following ? t('helpers.same') : perTask ? t('helpers.nowRouting') : helpersOwn === '' ? t('helpers.aiPage') : helpersOwn,
    guardrails: bot.dayLimit == null ? ruleWords : t('guard.rail.limit', { rules: ruleWords, amount: shortDollars(bot.dayLimit) }),
  };
  const icons = { model: 'ai', behaviour: 'message', voice: 'play', files: 'paperclip', workers: 'bot', guardrails: 'lock', advanced: 'link' } as const;
  const sectionState = (id: Page) => {
    const write = id === 'guardrails' && (saveRules.running || saveRules.outcome === 'pending') ? saveRules : savedFrom === id || (id === 'model' && savedFrom === 'runs') ? save : null;
    if (write?.running) return t('ui.saving');
    if (write?.outcome === 'pending') return t('settings.unconfirmed');
    if (id !== 'model' && editedIn[id]) return t('settings.unsaved');
    return undefined;
  };

  return (
    <RailDrawer sign="bot" overlayId="bots-settings-drawer" resizeKey="bots-settings"
      isOpen
      onOpenChange={(o) => {
        if (o) return;
        closing.current = true;
        setPickWait(null);
        onClose();
      }}
      title={title}
      // An em space: a plain one is no clear distance before the sign, and this one is left out where the line wraps.
      subtitle={<>{t('settings.desc')}{mc.name ? <>{'\u2003'}<SignText sign={{ pixel: 'computer' }}>{mc.name}</SignText></> : null}</>}
      dirty={dirty}
      {...(save.running || saveRules.running ? {} : { guardParams: ['settings'] })}
      sections={PAGES.filter((id) => id !== 'files' || bot.files !== undefined || active === 'files').map((id) => ({
        id, label: t(LABEL[id]), icon: icons[id], summary: stale || gone ? undefined : summaries[id], state: sectionState(id),
      }))}
      active={active}
      onSelect={onSection}
      railLabel={t('settings.rail')}
      footer={
        multi && (sectionDirty || footerOutcome !== undefined || save.running || saveRules.running) ? (
          <FormFooter
            dirty={sectionDirty}
            submitDisabled={gone || computersBlocked || limitBlocked || voiceBlocked || filesBlocked || workersBlocked || behaviourBlocked || programBlocked}
            reason={behaviourBlocked ? t('behaviour.fix') : filesBlocked ? t('files.fix') : undefined}
            failedDetail={behaviourRefusal}
            busy={save.running || saveRules.running}
            outcome={footerOutcome}
            onCheck={() => shown.readBack()}
            // Not while the Bot still reads as it was before this form's own save: the old values would come back as new edits.
            onDiscard={bot.guardrailRevision < fence.revision ? undefined : discard}
            onSubmit={submit}
          />
        ) : undefined
      }
    >
      <div className={s.settingsBody}>
        {(rulesState === 'failed' || rulesState === 'too_long' || rulesState === 'unknown') && <OutcomeBanner kind={rulesState === 'unknown' ? 'pending' : 'failed'} title={t(`settings.rules.${rulesState}.title`)} body={canCheckRules ? <>{t('settings.rules.unknown.body')} <TextButton onPress={discard}>{t('settings.reload')}</TextButton></> : t(`settings.rules.${rulesState}.body`)} />}
        {(stale || gone) && (
          <OutcomeBanner
            /* noDetails: the agent's 412 bot_changed carries no details; its code is the whole fact */
            kind={gone ? 'failed' : 'stale'}
            title={gone ? t('bot.gone') : t('settings.stale')}
            body={gone ? <>{t('bot.goneBody')} <TextButton onPress={() => go(links.list, { gone: true })}>{t('bot.backToList')}</TextButton></> : <TextButton onPress={onReload}>{t('settings.reload')}</TextButton>}
          />
        )}

        {active === 'model' && (
          <AnatomySection
            id="bot-set-model"
            title={t('model.title')}
            // The level counts sooner than the model: said where one can be picked.
            description={t(levels.length > 0 ? 'model.explainerLevel' : 'model.explainer')}
            notices={
              // One lasting line: a view the Hub cannot read, or a saved choice that waits for the Bot's next conversation (the view's
              // word, or this form's own save), with the pane's restart as the way there.
              !bot.lead || waiting !== null || agentWaiting !== null || modelWaiting !== null || appliesNext || ordinaryWaits ? (
                <Band
                  size="table"
                  /* noDetails: nothing failed; the line says what the view holds or what waits for the next conversation */
                  actions={
                    bot.lead && onRestart && editable ? (
                      <Button variant="secondary" size="sm" onPress={onRestart} isDisabled={restartHeld || dirty} disabledReason={dirty ? t('settings.unsaved') /* the restart closes Settings, and they would be gone */ : undefined}>
                        {t('conv.reset')}
                      </Button>
                    ) : undefined
                  }
                >
                  {!bot.lead ? t('runs.unread') : t('model.next', { model: modelLabel })}
                </Band>
              ) : undefined
            }
          >
            <RunsOnCapFailed cap={leadCap} computer={mc.name} computerId={botComputer} onRetry={leadCapRetry} />
            <ModelSettings
              chooser={mc}
              value={specFor(leadForm, model)}
              names={modelNames}
              realm={botAt?.realm ?? 'global'}
              // A Bot this Hub cannot read, or may not change, is offered no plan: its choice could not be saved.
              cap={bot.lead && editable ? leadCap : false}
              fixed={!bot.lead || !editable}
              onPick={(c, l) => pickModel(c, false, fence, l)}
              refusedOld={refusedOld}
              isDisabled={saveBusy || gone}
              leave={leave}
              restore={seed && !tripTaken ? (restore ?? null) : null}
              onWindow={(on) => { if (!on) setTripTaken(true); }}
              small={{ value: model, options: smallModels, onPick: pickSmall }}
              think={levelOwn ? { levels, value: level, onPick: pickLevel, isDisabled: !editable || saveBusy || gone } : null}
              // What the helpers use is said here and changed in one place, on Helpers.
              follow={workersBase.known && (
                <SettingRow label={t('helpers.whose')} actions={<TextButton onPress={() => onSection('workers')}>{t('model.helpersLink')}</TextButton>}>{helpersValue}</SettingRow>
              )}
            />
            {pickWait ? (
              <Band tone="neutral" size="table" /* noDetails: nothing failed; the pick waits on the computer's model read */>
                <Spinner /> {t('model.pickWaiting', { computer: mc.name })}
              </Band>
            ) : (
              why ? (
                <Band
                  tone="warn"
                  size="table"
                  /* noDetails: the pick was judged here and not sent, so there is no rejection; the person must choose again (a read that ended with no answer has none either: Try again reads again) */
                  actions={
                    why.why === 'lost' ? (
                      <Button variant="secondary" size="sm" busy={mc.catalogue.retrying} onPress={() => waitPick(why.c, true, why.level)}>
                        {t('action.tryAgain')}
                      </Button>
                    ) : why.why === 'needs_consent' && mc.catalogue.evidence ? (
                      <Button variant="secondary" size="sm" onPress={() => takeAnyway(why.spec, why.level)}>
                        {t('model.useAnyway')}
                      </Button>
                    ) : undefined
                  }
                >
                  {why.why === 'lost' ? t('model.why.lost', { computer: mc.name }) : whyText(t, why.why, nameFor(why.spec), mc.name)}
                </Band>
              ) : (
                // The Bot's computer has no address yet: nothing can be read; said here as what it means for this Bot.
                botComputer &&
                !mc.computer && (
                  <Band tone="warn" size="table" /* noDetails: nothing was read or sent; the computer has no address yet */>
                    {t('model.why.notReady', { computer: mc.name })}
                  </Band>
                )
              )
            )}
            <div className={s.inlineOutcome}>
              {modelSaved && save.outcome === 'done' && (
                <Outcome
                  outcome="done"
                  doneText={savedAs === 'inherited' ? t('model.saved.inherit') : savedAs === 'unknown' ? t('model.saved.unknown', { computer: mc.name }) : t('model.saved')}
                  variant="block"
                />
              )}
              {save.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('settings.maybe')} body={t('settings.maybeBody')} attempt={heldAttempt(save)} onCheck={() => save.readBack()} onDismiss={() => { save.dismiss(); setLeadForm(leadFormOf(leadBase)); setModel(bot.model); setLevel(bot.effort ?? ''); }} />}
              {modelRefusal !== undefined && <OutcomeBanner kind="failed" title={modelRefusal} {...(runsIgnored ? { body: <TooOldAnswer computerId={botComputer ?? ''} name={mc.name} /> } : {})} />}
            </div>
            <Why question={t('model.whyQ')} faq={{ item: byId.models, label: t('model.more') }}>
              {t('model.whyA')}
            </Why>
          </AnatomySection>
        )}

        {active === 'behaviour' && (
          <AnatomySection id="bot-set-behaviour" title={t('behaviour.title')} description={t('behaviour.desc')}>
            <SettingsForm>
              {/* Who it is first, as everybody writes that; then when it asks. The header's button and a task's card land on Allow everything. */}
              <SettingGroup variant="field" title={t('behaviour.identity')}>
                <SettingRow below label={t('behaviour.name')} help={t('behaviour.name.help')}>
                  {(ids) => <TextField aria-describedby={ids.helpId} aria-label={t('behaviour.name')} value={name} onChange={setName} />}
                </SettingRow>
                <SettingRow below label={t('behaviour.role')} help={t('behaviour.roleHelp')}>
                  {(ids) => <TextField aria-label={t('behaviour.role')} aria-describedby={ids.helpId} value={role} onChange={setRole} errorMessage={roleLong ? t('behaviour.roleLong') : undefined} />}
                </SettingRow>
                <SettingRow below label={t('behaviour.instructions')} help={t('behaviour.instructionsHelp')}>
                  {(ids) => <TextField aria-label={t('behaviour.instructions')} aria-describedby={ids.helpId} multiline rows={4} placeholder={t('behaviour.instructionsEx')} value={instructions} onChange={setInstructions} errorMessage={instrProblem ? t(`behaviour.instr.${instrProblem}`) : undefined} />}
                </SettingRow>
              </SettingGroup>
              <SettingGroup variant="field" title={t('behaviour.access')}>
                {/* In full view, never behind the tip: what the choice does now, with what runs unasked either way. The tip has what
                    neither choice changes. */}
                {/* The row itself carries the name it is found by. */}
                <SettingSwitch data-setting="allow-everything" label={t('behaviour.yolo')} help={yolo ? t('allow.settingOn') : bot.yoloUnknown ? t('allow.unread') : t('allow.settingOff')}
                  info={t('allow.scope')} isSelected={yolo} onChange={(on) => (on ? setAskYolo(true) : setYolo(false))}
                  {...(yoloNote ? { detail: yoloNote } : {})} />
                {/* A rule forbids, for one kind of step, what the switch above cannot single out. */}
                <SettingRow label={t('behaviour.never')} help={t('behaviour.neverHelp')} actions={<Button size="sm" variant="secondary" chip={false} onPress={() => onSection('guardrails')}>{t('behaviour.neverOpen')}</Button>} />
              </SettingGroup>
            </SettingsForm>
          </AnatomySection>
        )}

        {active === 'advanced' && (
          <AnatomySection id="bot-set-programs" title={t('program.page')} description={t('program.pageDesc')}>
            <SettingsForm>
              <ProgramSettings bot={bot} form={program} onChange={(f) => { setProgramDiffers(false); setProgram(f); }} isDisabled={!editable} refused={programRefused} differs={programDiffers} />
            </SettingsForm>
          </AnatomySection>
        )}

        {active === 'workers' && (
          <AnatomySection
            id="bot-set-workers"
            title={t('workers.title')}
            description={t('workers.desc')}
            notices={!bot.workers.known ? <Band size="table"><TooOldLine computerId={botComputer ?? ''} name={mc.name}>{t('workers.needsUpdate')}</TooOldLine></Band> : undefined}
          >
            <WorkersSettings
              key={workersResets}
              bot={{ spec: heldSpec, model: botModel, combined }}
              chooser={mc}
              names={modelNames}
              realm={botAt?.realm ?? 'global'}
              cap={bot.lead && editable ? leadCap : false}
              leave={leave}
              base={workersBase}
              levelAlone={levelAlone}
              form={workersForm}
              onChange={setWorkersForm}
              disabled={!editable || !bot.workers.known || saveBusy}
              refusal={workersRefusal}
              refusedField={workersRefusal && typeof save.details?.field === 'string' ? save.details.field : undefined}
              models={helperModels}
              routing={routingForm}
              onRouting={setRoutingForm}
              routingProblem={routingRefused ?? (routingStop ? { tier: routingStop.tier, field: routingStop.why } : undefined)}
              // A failed read names no agent even when an earlier read succeeded (the query keeps its last data through a failed refetch).
              agents={{ agents: helperAgents.isError ? null : helperAgents.data, anyAgent, onAnyAgent: setAnyAgent, picked: agents, onPicked: setAgents, elsewhere }}
              plans={claudeSet.isError ? null : claudeSet.data}
            />
          </AnatomySection>
        )}

        {active === 'guardrails' && (
          <AnatomySection
            id="bot-set-guard"
            title={t('guard.title')}
            description={t('guard.desc')}
            notices={!editable ? <Band size="table"><TooOldLine computerId={botComputer ?? ''} name={mc.name}>{t('guard.needsUpdate')}</TooOldLine></Band> : undefined}
          >
            <SettingsForm>
              <SettingGroup variant="field" title={t('guard.bounds')}>
                <SettingRow below label={t('guard.rules')} help={t('guard.rulesHelp')}>
                  {(ids) => <TextField aria-label={t('guard.rules')} aria-describedby={ids.helpId} multiline rows={4} placeholder={t('guard.rulesEx')} value={rules} onChange={setRules} isDisabled={!editable} {...(rulesState === 'too_long' ? { errorMessage: t('guard.rulesTooLong') } : {})} />}
                </SettingRow>
                {/* The three checks side by side (they fit a terminal row too); the help says what the chosen one does, and Off asks to confirm first. */}
                <SettingRow label={t('guard.mode')} help={t(`guard.mode.${check}.help`)}>
                  {(ids) => (
                    <SegmentedControl<Check>
                      label={t('guard.mode')}
                      aria-describedby={ids.helpId}
                      isDisabled={!editable}
                      value={check}
                      onChange={(c) => (c === 'off' ? setConfirmOff(true) : setCheck(c))}
                      items={(['strict', 'lenient', 'off'] as const).map((c) => ({ id: c, label: t(`guard.mode.${c}`) }))}
                    />
                  )}
                </SettingRow>
              </SettingGroup>
              {keepsLimit && <SpendLimit bot={bot} limit={dayLimit} onChange={setDayLimit} isDisabled={!editable} refused={limitRefused} />}
              <SettingGroup variant="field" title={t('guard.devices')}>
                <SettingSwitch label={t('guard.anyComputer')} help={t('guard.computersHelp')} isSelected={anyComputer} onChange={setAnyComputer} />
                {!anyComputer && (
                  <SettingRow below dependent label={t('guard.computersLabel')}>
                    <Band tone="warn" /* noDetails: nothing was sent; the list needs one pick before Save can send it */ attach={<PickerPanel label={t('guard.computersLabel')} mode="multi" items={computerItems} value={allowed} onChange={setAllowed} emptyText={t('guard.noComputers')} />}>
                      {allowed.length === 0 ? t('guard.pickOne') : undefined}
                    </Band>
                  </SettingRow>
                )}
              </SettingGroup>
            </SettingsForm>
          </AnatomySection>
        )}

        {active === 'voice' && (
          <AnatomySection
            id="bot-set-voice"
            title={t('voice.title')}
            description={t('voice.desc')}
            notices={!editable ? <Band size="table"><TooOldLine computerId={botComputer ?? ''} name={mc.name}>{t('voice.needsUpdate')}</TooOldLine></Band> : undefined}
          >
            <SettingsForm>
              <VoiceSettings bot={bot} form={voiceForm} onChange={setVoiceForm} disabled={!editable} refusal={voiceRefusal} />
            </SettingsForm>
          </AnatomySection>
        )}

        {active === 'files' && (
          <AnatomySection id="bot-set-files" title={t('files.title')} description={t('files.settingsHelp')}>
            <SettingsForm>
              {bot.fileUsage && <FileUsageFacts usage={bot.fileUsage} />}
              {fileForm && bot.files
                ? <FilesSettings policy={fileForm} saved={savedFiles} onChange={setFileForm} disabled={!editable || save.running || save.outcome === 'pending'} />
                : <Band size="table">{t('files.settingsUnavailable')}</Band>}
            </SettingsForm>
          </AnatomySection>
        )}

      </div>

      <ConfirmDialog sign="shield"
        overlayId="bots-settings-autoapprove"
        isOpen={askYolo && active === 'behaviour' && !gone && !yolo}
        onOpenChange={setAskYolo}
        title={t('allow.confirmTitle')}
        body={t('allow.confirmBody')}
        // The switch only changes the form: the change is made by Save (the first line says so).
        consequences={allowConfirmLines(t, 'save')}
        confirmLabel={t('allow.confirmDraft')}
        onConfirm={() => {
          setYolo(true);
          setAskYolo(false);
        }}
      />
      <ConfirmDialog sign="shield"
        overlayId="bots-settings-guard-off"
        isOpen={confirmOff && active === 'guardrails' && editable && !gone && check !== 'off'}
        onOpenChange={setConfirmOff}
        title={t('guard.offTitle')}
        body={t('guard.offBody')}
        confirmLabel={t('guard.offConfirm')}
        tone="danger"
        onConfirm={() => {
          setCheck('off');
          setConfirmOff(false);
        }}
      />
    </RailDrawer>
  );
}
