// SessionTab: Details → Session. One started conversation's settings, split into live and fixed settings:
//   - "This chat": model, agent, how hard it thinks and reply length. Each changes only while the chat is idle. While
//     it works or waits for a person the tab shows the current values and one reason; a change the agent refuses as busy
//     (409 gate_parked / turn_in_flight) changed nothing and says so.
//   - "Fixed when it started": computer, realm, folder, what it runs with, folder access and tool mode, read-only.
// A model switch changes only this chat: the agent file is left alone. A pressed model is
// sent at once, as in the message box. A Claude Code or Antigravity chat applies it from its next turn, and chooses only among its own agent's models and efforts as the computer lists them (GET
// /acp/agents), never the catalogue's. An answer that says it also rewrote the agent's default (scope "agent") is said once, plainly.
// Every change is sent once and is "Saved" only when the conversation read back shows it; a lost answer reads "may
// have gone through" with Check again, never a resend. The two hooks behind the tab (model/agent, effort/reply
// length) share one lock: while either sends, reads or holds an unsettled change, nothing else is sent or checked, and a
// catalogue Retry pressed meanwhile runs once the live hook is done. The lock is a synchronous claim taken before any
// write, Check again or catalogue Retry starts, so two started in one batch never both go.
// Approvals are ApprovalSection's, on a third hook under the same lock: while it
// sends, reads or holds an unsettled change the others wait, and it waits for them.
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { agent, plan, providers, type Target } from '@core';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { Facts } from '../data/Display';
import { Outcome } from '../forms/Outcome';
import { Select, type Option } from '../forms/more';
import { SubSection } from '../layouts/anatomy/Section';
import { Row } from '../layouts/Stack';
import type { FaqItem } from '../layouts/Faq';
import { ModelField, type ModelFieldProps, type PickModel } from '../pick';
import pickStrings from '../pick/strings.en.json';
import { usePagesOf } from '../pick/usePagesOf';
import { choseModel } from '../pickers/lastModel';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import { useWanted } from '../pickers/useModelDetails';
import { useModelCatalogue } from '../pickers/useModelCatalogue';
import { usePickerFocus } from '../pickers/pickerFocus.web';
import { ErrorState } from '../states/States';
import { useStopQuestion } from '../states/stopQuestion';
import stateStrings from '../states/strings.en.json';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStrings } from '../strings';
import { ApprovalSection } from './ApprovalSection';
import type { Action, Capability } from './capability';
import { useAgentSettings, type FieldState } from './useAgentSettings';
import { useApproval, type ApprovalData } from './useApproval';
import { levelRefusal } from './levelRefusal';
import { useLacksLine } from './ThinkLevel';
import { catalogueLevels } from './useChatThinking';
import { useLiveSession, type LiveChangeState } from './useLiveSession';
import { useWhy } from './why';
import strings from './SessionTab.strings.en.json';
import s from './AgentSettings.module.css';

const RULES = providers.rulesFor('agent', { plans: true });

export interface SessionTabProps {
  /** The computer whose agent runs the chat. */
  target: Target | null;
  /** The started conversation. */
  session: string;
  /** The computer's name as the header shows it. */
  computer: string;
  /** The realm's name as the header shows it (default: the realm the agent reports). */
  realm?: string;
  /** The chat's realm as its link names it (the wire value): with the computer and the chat it names an unproven change, which a renamed realm label must not hide. */
  realmId: string;
  /** Focus the existing picker when its conversation asks to switch models. */
  modelFocus?: number;
  /** Ensembles run here. */
  fusion?: boolean;
  /** Claude Code models are offered here. */
  claudeCode?: boolean;
  /** What the list does with models this chat's own program can't run: they stand there too, and lead to a new chat (ask/panel ModelBox
   *  useOtherPrograms, as in the message box). Absent: only the chat's own models are listed. */
  other?: Pick<ModelFieldProps, 'adjust' | 'left'> & { elsewhere: NonNullable<ModelFieldProps['elsewhere']> };
  /**
   * The agents this chat may switch to, from the caller's own listAgents read of the chat's realm (core agent
   * agentNamesOf). null: that read failed; absent: not offered, so the agent shows but cannot be changed here.
   */
  agents?: readonly string[] | null;
  /** Reads that list again: Try again beside "couldn't be read". */
  onAgentsRetry?: () => void;
  /** Opens the place where an agent is made (the New agent action under the agent picker). Absent: not offered (no place
   *  can make one in this chat's realm). */
  onNewAgent?: () => void;
  /** The page FAQ's question about Strict approvals: the approvals' Strict Why ends with its link. Absent: no Why. */
  strictFaq?: FaqItem;
  /** The open chat's capability table (its conversation source), when the page has one. Only its `asleep` answer is used: the agent
   *  refuses every live-only change of a chat asleep on the computer, so the live controls and Auto-approve are disabled with that
   *  reason (a message wakes the chat). Every other answer is the tab's own read (busy, policy), as without it. */
  chat?: { can(a: Action): Capability };
  /** The page's own approvals read of this chat (its useApproval), when it shows the approval mode elsewhere too: the tab then
   *  shows and changes that one, so both always show the same state. Absent: the tab reads its own. */
  approval?: ApprovalData;
  /** The host's switch of Auto-approve (the active source's setAutoApprove): a host that guards its sends puts back an On it did
   *  not make itself, so the switch goes through it when there is one. False: it sent nothing. */
  setYolo?: (want: boolean) => boolean;
  /** The host's own sections of this chat's settings, drawn last in the tab, also when the conversation read fails (a `pane` slot:
   *  sections, bands, outcomes, facts). */
  extra?: ReactNode;
}

type T = (k: string, v?: Record<string, string>) => string;

const DIR_SCOPES = ['workspace', 'home', 'full'] as const as readonly string[];
const TOOL_MODES = ['standard', 'orchestrator'] as const as readonly string[];

// `other`: the other hook's operation runs, so Check again waits (shown as checking; it reads nothing meanwhile).
type Check = () => Promise<boolean> | undefined;
// The warned Stop tracking of an unsettled change (absent while it may not be asked: another operation runs).
type Stop = (() => void) | undefined;

/** A setting's line kept on its own (its outcome and Check again) where the tab draws no field for it: a labelled group
 *  with the setting's name. One element for every such line, so the tab keeps one site of each. */
function HeldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.field} role="group" aria-label={label}>
      <p className={s.help}>{label}</p>
      {children}
    </div>
  );
}

/** A quiet line under a field. One element for all of them, so the tab gains no raw site. */
function QuietLine({ children }: { children: ReactNode }) {
  return <p className={s.help}>{children}</p>;
}

function fieldOutcome(t: T, f: FieldState, check: Check, other: boolean, stop: Stop) {
  if (!f || f.kind === 'running') return null;
  return <Outcome outcome={{ kind: f.kind, code: f.code }} detail={f.kind === 'failed' ? levelRefusal(f.code, f.details) : undefined} doneText={t('st.saved')} onCheck={check} checking={other || undefined} {...(f.kind === 'pending' && stop ? { onStop: stop } : {})} />;
}

function liveOutcome(t: T, c: LiveChangeState, field: agent.LiveChange['field'], check: Check, other: boolean, agentName: string, stop: Stop) {
  if (!c || c.change.field !== field || c.kind === 'running') return null;
  if (c.kind === 'busy') {
    const words = c.code === 'gate_parked' && field === 'agent' ? t('st.deferred') : field === 'model' ? t('st.busyModel') : t('st.busyOther');
    return <Outcome outcome={{ kind: 'not_sent', code: c.code ?? 'turn_in_flight' }} detail={words} />;
  }
  // A saved switch whose answer said the agent's default was rewritten too (said once, plainly). Its persisted:false
  // means that default could not be written (the chat changed); with scope "session" it means the chat's own record
  // could not be saved, so the change may not last a restart.
  if (c.kind === 'done' && field === 'model' && (c.defaultChanged === true || c.persisted === false)) {
    const words = c.defaultChanged === true
      ? (c.persisted === false ? t('st.defaultNotSaved', { agent: agentName }) : t('st.defaultChanged', { agent: agentName }))
      : t('st.notPersisted');
    return <p className={s.help} role="status">{words}</p>;
  }
  return <Outcome outcome={{ kind: c.kind, code: c.code }} doneText={t('st.saved')} onCheck={check} checking={other || undefined} {...(c.kind === 'pending' && stop ? { onStop: stop } : {})} />;
}

/** Edit the settings specific to the current chat. */
export function SessionTab(p: SessionTabProps) {
  const t = useStrings(strings) as T;
  const lacksLine = useLacksLine();
  const pages = usePagesOf();
  const data = useAgentSettings(p.target, p.session, p.claudeCode === true, p.realmId);
  // A catalogue Retry that could not run when pressed (see settingsRetry), and the same for the approvals' Retry.
  // 'saved': only a change was saved, so the list of models need not be fetched anew.
  const retryWanted = useRef<false | 'saved' | 'list'>(false);
  const apRetryWanted = useRef(false);
  const readAgain = () => {
    const list = retryWanted.current === 'list';
    retryWanted.current = false;
    if (list) data.retry(); else data.reread();
  };
  // A model or agent change can move the effort and reply length: read them again once it is saved.
  // That read also answers a catalogue Retry still waiting. While the settings hook still runs it waits the same way.
  const lv = useLiveSession(p.target, p.session, () => {
    if (data.active()) retryWanted.current ||= 'saved';
    else readAgain();
  }, data.busyNoCat, p.realmId);
  const live = lv.live;
  // The approvals are read and changed in the conversation's own realm, known once the conversation is read.
  const ownAp = useApproval(p.approval ? null : p.target, p.session, live?.fixed.realm ?? null, lv.running || data.busyNoCat);
  const ap = p.approval ?? ownAp;

  // One synchronous claim across the three hooks: their rendered flags lag a commit, so two writes started in one batch
  // would both pass them. Every write and Check again claims the tab first, and the claim is released once its hook
  // has rendered quiet. Taking it renders, so an operation its hook refused releases at once.
  type Who = 'live' | 'field' | 'ap';
  const claim = useRef<Who | null>(null);
  const [claims, bump] = useState(0);
  const quiet: Record<Who, boolean> = { live: !lv.running, field: !data.busyNoCat, ap: !ap.running };
  useEffect(() => {
    if (claim.current && quiet[claim.current]) claim.current = null;
  });
  const take = (who: Who): boolean => {
    if (claim.current && claim.current !== who) return false;
    if ((who !== 'live' && lv.active()) || (who !== 'ap' && ap.active())) return false;
    claim.current = who;
    bump((n) => n + 1);
    return true;
  };
  // The approvals' Retry claims too; refused, it is kept and runs once the others are done (below).
  const apRetry = () => {
    if (take('ap')) ap.retry();
    else apRetryWanted.current = true;
  };
  // Auto-approve goes through the host's switch when there is one (one shared attempt: its outcome shows here as any change's).
  const apSave = (c: agent.ApprovalChange) => { if (c.field === 'yolo' && p.setYolo) p.setYolo(c.value); else ap.save(c); };
  const apData = { ...ap, save: (c: agent.ApprovalChange) => void (take('ap') && apSave(c)), check: () => (take('ap') ? ap.check() : Promise.resolve(false)), retry: apRetry };
  const st = data.settings;
  const claude = live?.fixed.backend === 'claude_code';
  // An Antigravity chat: its model and effort switch only among Antigravity's own, as the computer's agent lists them.
  const agy = live?.fixed.backend === 'antigravity';
  // Both delegated agents apply a change from the chat's next turn.
  const delegated = claude || agy;
  const agentName = live?.agent ?? t('st.thatAgent');

  // A pressed model on its way to the chat (sendPicked below); it belongs to this conversation only, as do a waiting catalogue or approvals Retry.
  const [picked, setPicked] = useState<string | null>(null);
  const catalogue = useWanted(data.cat, delegated ? [] : [live?.model ?? '', picked ?? '']);
  const names = useMemo<agent.AgentNames>(
    () => ({ model: t('st.model'), provider: t('st.model'), claude: t('st.claude'), claudeDefault: t('st.claude') }),
    [t],
  );
  // Claude Code chats choose only among Claude Code models (never Claude's default: it is not a live switch); Hoody
  // chats among the catalogue.
  const choices = useMemo((): agent.AgentChoice[] | undefined => {
    // A Claude Code chat's models come from the computer's Claude read alone, whatever the Hoody catalogue does: until that read
    // answers there is nothing to show yet, and a slow or failed catalogue neither hides nor gates them.
    if (claude && p.claudeCode === true) {
      if (data.claude === null) return undefined;
    } else if (data.phase === 'loading' && !catalogue) return undefined;
    const all = agent.agentChoices({ cat: catalogue, claude: data.claude, names, fusion: p.fusion === true && !claude, claudeCode: p.claudeCode === true });
    // Named as every other list names them, also where the computer sent an id for a label.
    return claude ? all.filter((c) => c.source === 'claude_code' && c.spec !== agent.CLAUDE).map((c) => ({ ...c, label: plan.planModelName(c.spec, c.label) || c.label })) : all.filter((c) => c.source !== 'claude_code');
  }, [data.phase, catalogue, data.claude, names, p.fusion, p.claudeCode, claude]);

  // A Claude Code chat switches only among Claude Code models. Where the caller does not offer them (`claudeCode`), or the computer
  // lists none (no Claude Code routes, or the read failed), the section says so instead of a picker with nothing to pick, and a chat
  // that cannot use the Hoody catalogue is never offered it.
  // Three states of a Claude chat's list: unresolved (choices undefined: loading), listed, and empty. An empty one is confirmed
  // (the computer answered with no Claude Code model) or unreadable (the read failed): only the first says "lists none".
  const claudeNone = claude && p.claudeCode === true && data.claude !== null && (choices?.length ?? 0) === 0;
  const claudeUnread = claudeNone && data.claude?.state === 'unknown';
  const modelGated = claude && (p.claudeCode !== true || claudeNone);
  // An Antigravity chat's models: unresolved (the read is out), listed, or none to show. None is the agent's answer without them
  // (not read there yet, or Antigravity not listed) or an unreadable answer: only the second offers Try again.
  const agyModels = data.agy?.models ?? null;
  const agyUnread = agy && data.agy?.state === 'unknown';
  const agyNone = agy && data.agy !== null && (agyModels === null || agyModels.length === 0);
  // Try again reads the list once more: for an unreadable answer, and for one whose models are not read yet (null: the agent
  // fills its list in the background, so it may be there seconds later).
  const agyRetry = agyUnread || (agy && data.agy !== null && agyModels === null);
  // Claude Code applies a changed model, effort or agent from the chat's next turn; one made while it works waits for the reply to end.
  // A change the read-back does not show yet may be that (the effort read does not say whether the chat is working), so its unsettled
  // outcome says so beside the usual "may have gone through" and Check again.
  // A busy model switch is refused outright (409), so only an effort or agent change can be held: a model's unsettled outcome keeps
  // the plain "may have gone through".
  const claudeNote = (kind: string | undefined, field: agent.LiveChange['field'] | 'effort') =>
    !delegated ? null : kind === 'done' ? <p className={s.help} role="status">{t('st.nextTurn')}</p>
      : kind === 'pending' && field !== 'model' ? <p className={s.help} role="status">{t(agy ? 'st.heldAgy' : 'st.heldClaude')}</p> : null;

  const tp = useStrings(pickStrings);
  // The model whose provider is connected from the line of a refused change.
  const [begin, setBegin] = useState<{ spec: string } | null>(null);
  // The model the chat was on when a change was refused: once it is on another, that refusal's way on is over.
  const past = useRef(new WeakSet<object>());
  const stoodOn = useRef<{ change: object; model: string | null; over: boolean } | null>(null);
  // Handed to the field once: the window it opened is the field's own then, and never opens by itself again.
  useEffect(() => { if (begin) setBegin(null); }, [begin]);
  // The level that was pressed together with another model.
  const withModel = useRef<{ spec: string; effort: agent.Effort } | null>(null);
  // The whole list is read as it is opened first, not for every chat whose Details are looked at.
  const [asked, setAsked] = useState(false);
  const mc = useModelCatalogue(asked ? p.target : null, { claude: true, realm: p.realmId, wanted: live?.model ? [live.model] : [] });
  const { id: cid = '', server_name: server } = p.target?.container ?? {}, project = p.target?.project.id;
  const at = useMemo(() => (project === undefined ? null : { id: cid, name: p.computer, row: { id: cid, project_id: project, ...(server ? { server_name: server } : {}) } }), [cid, project, server, p.computer]);
  // The list is locked while the change is sent: focus goes back to the model picker, not to the page.
  const modelField = useRef<HTMLDivElement>(null);
  const refocusModel = useRef(false);
  // Where the focus is, asked of the host (the document on the web, the focus scope in the terminal).
  const focus = usePickerFocus(modelField);
  useEffect(() => {
    if (p.modelFocus) focus.toFirst(modelField.current, 'button');
  }, [focus, p.modelFocus]);

  // The computer as the hooks identify it: an equal target object is the same computer.
  const where = p.target ? `${p.target.project.id}|${p.target.container.id}|${p.target.container.server_name ?? ''}` : '';
  useEffect(() => {
    setPicked(null);
    setAsked(false);
    setBegin(null);
    withModel.current = null;
    retryWanted.current = false;
    apRetryWanted.current = false;
  }, [p.session, where]);

  // Nothing changes while the chat works or waits, while anything is being sent or read, or while a change is unsettled.
  const busyNow = live?.busy === true;
  // Asleep on the computer: the reason in words ('' when awake or not known).
  const why = useWhy();
  const asleepOf = (a: Action): string => { const c = p.chat?.can(a); return c && !c.ok && c.reason === 'asleep' ? why(c) : ''; };
  const asleep = asleepOf('setModel');
  const yoloAsleep = asleepOf('setYolo');
  const fieldsPending = Object.values(data.fields).some((f) => f?.kind === 'pending');
  const apHeld = ap.running || ap.change?.kind === 'pending';
  // `locked` (the reply-length and other field controls) waits on the whole settings hook, a catalogue read included: the hook runs one
  // operation at a time, and a field write or Check again would drop the catalogue's late answer. Every other read/write below
  // (the model of a Claude Code chat, Check again of a live change, the approvals, the other hooks' refreshes) waits only on
  // `busyNoCat`: the Hoody catalogue is a read of its own that none of them races.
  const locked = asleep !== '' || busyNow || lv.running || data.busy || lv.change?.kind === 'pending' || fieldsPending || apHeld || live === null;
  // A Claude Code chat's model does not depend on the Hoody catalogue: a catalogue read that is the only thing still running (slow or hung)
  // does not hold it, while any other read (Claude Code's own among them), a change in flight or an unsettled one still do (`busyNoCat`).
  const modelLocked = asleep !== '' || busyNow || lv.running || (delegated ? data.busyNoCat : data.busy) || lv.change?.kind === 'pending' || fieldsPending || apHeld || live === null;
  // The picker is disabled while the change is saving, so the focus waits for it to come back; a person who moved on keeps theirs.
  useEffect(() => {
    if (!refocusModel.current || picked !== null || modelLocked) return;
    refocusModel.current = false;
    if (!focus.fell()) return;
    modelField.current?.querySelector<HTMLElement>('button, input, [role="combobox"]')?.focus({ preventScroll: true });
  });
  // A pressed model is sent at once; one the list being read again brings, as soon as it stands there. A chat that began to work meanwhile,
  // or another change still unsettled, drops the press: nothing is ever sent later on its own. A Hoody chat's list has only the models that
  // answer now, so a model that a search or "All models" brought is sent all the same, as from the message box: the agent judges it.
  const awaitsList = useRef(false);
  useEffect(() => {
    if (picked === null) { awaitsList.current = false; return; }
    const unsettled = lv.change?.kind === 'pending' || fieldsPending || ap.change?.kind === 'pending' || ap.change?.kind === 'running';
    if (busyNow || asleep !== '' || unsettled || picked === (agy ? live?.agyModel : live?.model)) { setPicked(null); return; }
    const listed = agy ? agyModels?.some((m) => agent.agyLiveSpec(m.id) === picked) : choices?.some((c) => c.spec === picked && c.ready !== 'needs_key');
    const beyond = !delegated && awaitsList.current && !data.catalogueReading && !choices?.some((c) => c.spec === picked);
    if (listed || beyond) {
      if (modelLocked || !take('live')) return;
      refocusModel.current = true;
      setPicked(null);
      lv.save({ field: 'model', value: picked });
    } else if (data.catalogueReading) awaitsList.current = true;
    else if (awaitsList.current) setPicked(null);
  });
  const fieldLocked = (f: agent.Field) => locked || st === null || st[f] === null;
  // A chat that is not loaded on the computer reports no level; one that is pressed is sent all the same, as from the message box.
  const levelLocked = locked || st === null;
  // A change no read will ever prove (its request lost before the agent, or another value set since) would hold every
  // control of the conversation for good: its line carries the warned Stop tracking. The question is bound to the change
  // shown (useStopQuestion): a change that settled or was replaced meanwhile takes it along, and its confirm ends only
  // that change, then reads the conversation again. It is offered while nothing else runs (as Check again waits).
  const ts = useStrings(stateStrings);
  const fieldHeld = data.held;
  const liveHeld = lv.held;
  const fieldStopQ = useStopQuestion(fieldHeld, fieldHeld !== null && !data.busy && !lv.running && !ap.running);
  const liveStopQ = useStopQuestion(liveHeld, liveHeld !== null && !lv.running && !data.busyNoCat && !ap.running);
  const fieldStop: Stop = fieldHeld !== null && !data.busy && !lv.running && !ap.running
    ? () => fieldStopQ.ask(() => { if (data.stopTracking(fieldHeld)) settingsRetry(); })
    : undefined;
  const liveStop: Stop = liveHeld !== null && !lv.running && !data.busyNoCat && !ap.running
    ? () => liveStopQ.ask(() => { if (lv.stopTracking(liveHeld)) lv.retry(); })
    : undefined;
  const stopQuestions = (
    <>
      {fieldHeld !== null ? (
        <ConfirmDialog
          isOpen={fieldStopQ.open}
          onOpenChange={(o) => { if (!o) fieldStopQ.close(); }}
          title={ts('outcome.pending.dismissTitle')}
          body={ts('outcome.pending.dismissBody')}
          confirmLabel={ts('outcome.pending.dismissConfirm')}
          onConfirm={fieldStopQ.confirm}
        />
      ) : null}
      {liveHeld !== null ? (
        <ConfirmDialog
          isOpen={liveStopQ.open}
          onOpenChange={(o) => { if (!o) liveStopQ.close(); }}
          title={ts('outcome.pending.dismissTitle')}
          body={ts('outcome.pending.dismissBody')}
          confirmLabel={ts('outcome.pending.dismissConfirm')}
          onConfirm={liveStopQ.confirm}
        />
      ) : null}
    </>
  );
  // A Check again starts only while the other hook is quiet (a read racing a change could decide it on a stale read).
  const liveCheck: Check = () => (data.busyNoCat || ap.running || !take('live') ? undefined : lv.check());
  // A model or agent change's outcome line and its Claude Code note: the one source for the tab and for the failed read below.
  const liveLines = (field: agent.LiveChange['field']) => (
    <>
      {liveOutcome(t, lv.change, field, liveCheck, data.busyNoCat || ap.running, agentName, liveStop)}
      {claudeNote(lv.change?.change.field === field ? lv.change.kind : undefined, field)}
    </>
  );
  // A field's Check again waits for the whole settings hook (a catalogue read still out holds it) and shows as checking meanwhile (the `other`
  // flag of fieldOutcome, the same `data.busy` that stops data.check); it reads nothing and the press is not queued.
  const fieldCheck = (f: agent.Field): Check => () => (lv.running || ap.running || !take('field') ? undefined : data.check(f));
  // The approvals wait while either other hook runs or holds an unsettled change.
  const apWaiting = lv.running || data.busyNoCat || lv.change?.kind === 'pending' || fieldsPending;
  // The catalogue's Retry reads the settings too, so it takes the claim as the settings hook: while the live hook, an
  // approvals operation or the settings hook itself runs it waits, and runs once afterwards; once it runs, a write pressed
  // in the same batch waits. The hooks' synchronous `active()`, not their rendered flags: a hook may have started an
  // operation in this same commit.
  const settingsRetry = () => {
    if (!data.active() && take('field')) data.retry();
    else retryWanted.current = 'list';
  };
  useEffect(() => {
    if (retryWanted.current && !data.active() && take('field')) readAgain();
    if (apRetryWanted.current && take('ap')) {
      apRetryWanted.current = false;
      ap.retry();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- data.retry and ap.retry are this render's; they run each time the other hooks are done
  }, [lv.running, lv.ops, ap.running, ap.ops, data.busy, data.busyNoCat, claims]);

  // A field change whose outcome is unknown (an earlier visit's, kept by the settings hook) shows its line and Check again
  // whatever else the tab can draw: the fields lock while it is unknown, so its Check again (or, for a change no read
  // will prove, its warned Stop tracking) is the way on.
  const heldFieldLines = (f: 'effort' | 'verbosity') =>
    data.fields[f]?.kind === 'pending' ? (
      <HeldGroup label={t(f === 'effort' ? 'st.effort' : 'st.verbosity')}>
        {fieldOutcome(t, data.fields[f], fieldCheck(f), lv.running || ap.running || data.busy, fieldStop)}
        {f === 'effort' ? claudeNote(data.fields.effort?.kind, 'effort') : null}
      </HeldGroup>
    ) : null;

  // An Antigravity chat's model is its own spec (antigravity/<id>, or antigravity for its default), never a catalogue model.
  const model = agy ? (live?.agyModel ?? null) : (live?.model ?? null);
  // The model's own levels, as the message box offers them: none where it takes none or the computer does not list them.
  const efforts: readonly agent.Effort[] = claude ? agent.claudeLevels(data.claude, agent.claudeModelOf(model ?? '') ?? '') : agy ? (data.agy?.efforts ?? []) : catalogueLevels(catalogue, model ?? '');
  // A level pressed at another model goes once the chat runs on that model; it is dropped with the model.
  useEffect(() => {
    const w = withModel.current;
    if (!w || picked !== null || lv.running || data.busyNoCat || ap.running || st === null) return;
    if (w.spec === model && !levelLocked && !efforts.includes(w.effort)) return;
    if (w.spec !== model || levelLocked) { if (lv.change?.kind !== 'done') withModel.current = null; return; }
    if (!take('field')) return;
    withModel.current = null;
    if (st.effort !== w.effort) void data.save({ field: 'effort', value: w.effort });
  });

  // The conversation could not be read. A change of it still unproven (sent from an earlier visit) keeps its line beside the
  // error, under the field it changes: its Check again reads it once (and fills the tab when it answers), Try again reads the
  // conversation; neither sends anything. The host's own sections (`extra`) read their settings on their own, so they stay too,
  // with any unsettled change of theirs, under the same key in both branches, so moving between them never remounts them (their
  // reads and drafts are kept).
  if (!live && lv.phase === 'failed') {
    const changed = lv.change && lv.change.kind !== 'running' ? lv.change.change.field : null;
    return (
      <div className={s.stack}>
        <ErrorState size="sm" title={t('st.readFailed')} error={lv.liveError === true ? undefined : lv.liveError} onRetry={lv.retry} />
        {changed ? (
          <HeldGroup label={t(changed === 'model' ? 'st.model' : 'st.agent')}>{liveLines(changed)}</HeldGroup>
        ) : null}
        {heldFieldLines('effort')}
        {heldFieldLines('verbosity')}
        <Fragment key="extra">{p.extra}</Fragment>
        {stopQuestions}
      </div>
    );
  }

  // The model an Antigravity chat runs is named even when the computer doesn't list it.
  const agyName = agy && model ? agyModels?.find((m) => agent.agyLiveSpec(m.id) === model)?.label ?? (agent.agyLiveModelOf(model) || t('st.agyDefault')) : undefined;
  const modelNote = modelGated ? (claudeUnread ? t('st.modelClaudeUnread') : claudeNone ? t('st.modelClaudeNone') : t('st.modelClaudeGated'))
    : agyNone ? (agyUnread ? t('st.modelAgyUnread') : t('st.modelAgyNone')) : null;
  const choice = choices?.find((c) => c.spec === model);
  // The thinking the chat's create fixed wins over a live change (the agent's rule): the level shows, read-only, with why; a live
  // switch it would ignore is never offered (its read-back could never show it).
  const fixed = st?.fixedEffort;
  const effortShown = ((agy || agent.effortOffered(choice)) && efforts.length > 0) || fixed !== undefined;
  const effortOptions: Option<'' | agent.Effort>[] = [{ value: '', label: t('st.effort.default') }, ...efforts.map((e) => ({ value: e, label: t(`st.effort.${e}`) }))];
  if (fixed !== undefined && fixed !== 'unknown' && !efforts.includes(fixed)) effortOptions.push({ value: fixed, label: t(`st.effort.${fixed}`) });
  const verbosityOptions: Option<agent.Verbosity>[] = agent.VERBOSITY.map((v) => ({ value: v, label: t(`st.verbosity.${v}`) }));
  // The product's own agents are never offered, whatever the caller's list holds.
  const agentOptions: Option<string>[] = (p.agents ?? []).filter((n) => !agent.PRODUCT_AGENTS.includes(n)).map((n) => ({ value: n, label: n }));
  if (live?.agent && !agentOptions.some((o) => o.value === live.agent)) agentOptions.unshift({ value: live.agent, label: live.agent });

  // A level still set from another model does not count on this one: its own setting shows, and the line under it says which is set.
  const lacks = fixed === undefined && st ? lacksLine(efforts, st.effort, st.applied) : undefined;
  const effortValue = lacks ? st?.applied ?? '' : fixed ?? st?.effort;
  const effortLabel = effortOptions.find((o) => o.value === effortValue)?.label ?? t('st.unknown');
  const lengthLabel = verbosityOptions.find((o) => o.value === st?.verbosity)?.label ?? (st ? t('st.lengthUnknown') : t('st.unknown'));
  const currentModel = agy ? agyName : choice?.label;
  const fx = live?.fixed;
  // A value outside the known words is shown as the agent reported it.
  const word = (k: string, known: readonly string[], v: string | null | undefined) => (!v ? t('st.unknown') : known.includes(v) ? t(`${k}.${v}`) : v);
  // A realm id is shown masked (never a 24-hex id as text); `global` and the caller's name as they are.
  const realmFact = p.realm ? { value: p.realm, href: pages.realm({ id: p.realmId || undefined, name: p.realm }) } : fx?.realm && fx.realm !== 'global' ? { id: fx.realm } : { value: fx?.realm ?? t('st.unknown') };

  /** A press takes the tab's claim at once, as every other write does: pressed together with one of them, only the first is sent. */
  const pickModel = (spec: string) => {
    if (spec === model) setPicked(null);
    else if (take('live')) setPicked(spec);
  };
  /** The list reads the computer on its own, also later (a return to the page, a press that checks again). A model ready there which this
   *  tab's read does not have, or has without a sign-in, is picked, and the tab reads again: the pick then holds. */
  const pickRow = (spec: string, level: ThinkingLevel) => {
    const effort = level === '' ? '' : agent.EFFORTS.find((e) => e === level);
    if (spec === model) {
      setPicked(null);
      if (effort !== undefined && effort !== (st?.effort ?? '') && !levelLocked && take('field')) void data.save({ field: 'effort', value: effort });
      return;
    }
    withModel.current = effort ? { spec, effort } : null;
    choseModel(spec, effort ?? '', choices?.find((c) => c.spec === spec)?.label ?? '');
    pickModel(spec);
    const listed = agy ? agyModels?.some((m) => agent.agyLiveSpec(m.id) === spec) : choices?.some((c) => c.spec === spec && c.ready !== 'needs_key');
    if (!listed) settingsRetry();
  };
  // The level stands beside its model in that list; there is no second field for it then.
  const levelInRow = effortShown && fixed === undefined;
  // Only this chat's own models, where nobody takes the others further.
  const ownOnly = (models: PickModel[]) => models.filter((m) => (plan.planModelOf(m.spec)?.member ?? null) === (claude ? 'claude' : agy ? 'antigravity' : null));
  const others = p.other?.adjust ?? ownOnly;
  // Several models as one only where the host says that a chat runs them, and in a plan's chat, where a pick of one goes on in a new chat.
  // Refused, and its provider isn't connected: the line says so and leads there; once connected, the model is picked again by that window.
  const refused = lv.change?.kind === 'failed' && lv.change.change.field === 'model' ? lv.change.change.value : '';
  // Another change since, also one made in the message box, ends it too: the old refusal may be read again after that one.
  if (stoodOn.current && stoodOn.current.change !== lv.change) stoodOn.current.over = true;
  if (refused && lv.change && stoodOn.current?.change !== lv.change && !past.current.has(lv.change)) stoodOn.current = { change: lv.change, model, over: false };
  if (lv.change) past.current.add(lv.change);
  const stands = refused !== '' && stoodOn.current?.change === lv.change && !stoodOn.current?.over && stoodOn.current?.model === model;
  // The list's own read, where there is one: it is read again after a provider was connected.
  const known = mc.evidence?.catalogue.state === 'ok' ? mc.evidence.catalogue.value.cat : data.cat;
  const keyless = stands && !delegated && providers.catalogueReadiness(known, refused) === 'needs_key' ? known?.byPrefix[providers.prefixOf(refused)] : undefined;
  const adjust = (models: PickModel[]) => others(p.fusion === true || (delegated && p.other) ? models : models.filter((m) => m.source !== 'fusion' || m.spec === model));
  const picker = (
    <ModelField
      key={`${p.session}|${where}|${p.realmId}`}
      label={t('st.model')}
      value={picked ?? model ?? ''}
      {...(picked === null && currentModel ? { name: currentModel } : {})}
      placeholder={live ? t('st.unknown') : t('st.reading')}
      level={effortValue && effortValue !== 'unknown' ? effortValue : ''}
      {...(fixed === undefined ? { levels: 'own' as const } : {})}
      families
      catalogue={asked ? mc : null}
      computer={at}
      rules={RULES}
      purpose="default"
      {...(p.realmId ? { planSignIn: { realm: p.realmId } } : {})}
      {...p.other}
      adjust={adjust}
      begin={begin}
      isDisabled={modelLocked}
      onOpenChange={(open) => { if (open) setAsked(true); }}
      onPick={(c, level) => {
        if (c.kind !== 'model') return;
        if (p.other && !ownOnly([{ spec: c.spec } as PickModel]).length) p.other.elsewhere.onGo(c.spec, level);
        else pickRow(c.spec, level);
      }}
    />
  );

  return (
    <div className={s.stack} aria-label={t('st.title')} role="group">
      <SubSection title={t('st.live')} description={asleep || (!live ? t('st.reading') : busyNow ? t('st.liveBusy') : t('st.liveNow'))}>
        {busyNow && (
          <Facts layout="spec" columns={1} items={[
            { label: t('st.agent'), value: live?.agent ?? t('st.agentUnknown') },
            ...(effortShown ? [{ label: t('st.effort'), value: effortLabel }] : []),
            { label: t('st.verbosity'), value: lengthLabel },
          ]} />
        )}
        <div className={s.fields}>
          <div className={s.field} ref={modelField} data-model-field="">
            <p className={s.help} aria-hidden="true">{t('st.model')}</p>
            {picker}
            {/* A host that takes other programs' models on has a message box: a pick there waits for the end of the reply. */}
            {busyNow && p.other ? <QuietLine>{t('st.modelAtBox')}</QuietLine> : null}
            {/* The levels and the lock come from the tab's own read: its failure and Try again stay in sight. */}
            {data.phase === 'failed' && !delegated ? <ErrorState size="compact" title={t('st.modelsUnread')} error={data.catError} onRetry={settingsRetry} /> : null}
            {/* Why the delegated agent's model has no picker or nothing to pick (one line, with Try again for an unreadable list). */}
            {modelNote ? <QuietLine>{modelNote}</QuietLine> : null}
            {claudeUnread || agyRetry ? <Button size="sm" variant="secondary" isDisabled={data.claudeReading} onPress={data.retryClaude}>{t('st.modelClaudeRetry')}</Button> : null}
            {live && model === null ? <p className={s.help}>{t('st.modelUnknown')}</p> : null}
            {liveLines('model')}
            {keyless ? <QuietLine>{tp('model.notConnected', { name: keyless.label || keyless.id })}{' '}<TextButton isDisabled={modelLocked} onPress={() => { setAsked(true); setBegin({ spec: refused }); }}>{tp('model.connect')}</TextButton></QuietLine> : null}
          </div>

          <div className={s.field}>
            {!busyNow && <Select
              indicator="radio" letters={false}
              label={t('st.agent')}
              description={t('st.agentScope')}
              options={agentOptions}
              value={live?.agent ?? undefined}
              placeholder={t('st.agentUnknown')}
              onChange={(v) => v !== live?.agent && take('live') && lv.save({ field: 'agent', value: v })}
              isDisabled={locked || !p.agents}
            />}
            {/* Making an agent changes nothing in this chat, so it is offered whatever locks the picker (it leaves the chat). */}
            {!busyNow && p.onNewAgent ? (
              <Row gap={2} wrap>
                <TextButton icon="plus" onPress={p.onNewAgent}>{t('st.newAgent')}</TextButton>
              </Row>
            ) : null}
            {p.agents === null ? <p className={s.help}>{t('st.agentsFailed')}{p.onAgentsRetry ? <>{' '}<TextButton onPress={p.onAgentsRetry}>{t('st.modelClaudeRetry')}</TextButton></> : null}</p> : null}
            {liveLines('agent')}
          </div>

          {effortShown ? (
            <div className={s.field}>
              {levelInRow ? !busyNow && lacks && <QuietLine>{lacks}</QuietLine> : busyNow ? <QuietLine>{t('st.effortFixed')}</QuietLine> : <Select
                indicator="radio" letters={false}
                label={t('st.effort')}
                options={effortOptions}
                // What counts stands there while a level is set that does not; it is not the chosen one, so a press on it is a choice.
                value={lacks || effortValue === 'unknown' || effortValue === null ? undefined : effortValue}
                placeholder={effortLabel}
                onChange={(v) => take('field') && data.save({ field: 'effort', value: v })}
                isDisabled={fieldLocked('effort') || fixed !== undefined}
                description={fixed !== undefined ? t('st.effortFixed') : lacks ?? t('st.thinkingHelp')}
              />}
              {fieldOutcome(t, data.fields.effort, fieldCheck('effort'), lv.running || ap.running || data.busy, fieldStop)}
              {claudeNote(data.fields.effort?.kind, 'effort')}
            </div>
          ) : (
            // The model on now offers no effort (or the list did not come): an unknown effort change still shows with its Check again.
            heldFieldLines('effort')
          )}

          <div className={s.field}>
            {!busyNow && <Select
              indicator="radio" letters={false}
              label={t('st.verbosity')}
              description={st?.verbosity === null ? t('st.replyUnavailable') : t('st.replyHelp')}
              options={verbosityOptions}
              value={st?.verbosity ?? undefined}
              placeholder={lengthLabel}
              onChange={(v) => take('field') && data.save({ field: 'verbosity', value: v })}
              isDisabled={fieldLocked('verbosity')}
            />}
            {fieldOutcome(t, data.fields.verbosity, fieldCheck('verbosity'), lv.running || ap.running || data.busy, fieldStop)}
          </div>
        </div>
      </SubSection>

      <ApprovalSection sessionSummary={busyNow} data={apData} computer={p.computer} busy={live ? live.busy : null} waiting={apWaiting} {...(yoloAsleep ? { yoloWhy: yoloAsleep } : {})} {...(p.strictFaq ? { strictFaq: p.strictFaq } : {})} />

      <SubSection title={t('st.fixed')} description={t('st.fixedDesc')}>
        <Facts
          layout="spec"
          columns={1}
          label={t('st.fixed')}
          items={[
            { label: t('st.computer'), value: p.computer, href: pages.computer({ id: cid || undefined, name: p.computer }) },
            { label: t('st.realm'), ...realmFact },
            { label: t('st.folder'), value: fx?.folder ?? t('st.unknown'), mono: true },
            { label: t('st.backend'), value: fx ? t(`st.backend.${fx.backend}`) : t('st.unknown') },
            { label: t('st.dirScope'), value: word('st.dirScope', DIR_SCOPES, fx?.dirScope) },
            { label: t('st.toolMode'), value: word('st.toolMode', TOOL_MODES, fx?.toolMode) },
          ]}
        />
      </SubSection>
      <Fragment key="extra">{p.extra}</Fragment>
      {stopQuestions}
    </div>
  );
}
