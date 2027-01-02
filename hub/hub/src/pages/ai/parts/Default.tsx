// "Default model": the AI helper's model and the Bots' model, each a setting row with Change. Change opens
// the shared model chooser (a drawer: it works the same on a phone) then an impact dialog; the save is read back
// before it is called saved, and a lost answer reads "may have gone through" with Check again (a read, never a resend).
//
// Model picker (AI Default):
//   - The chooser reads the catalogue through the page's own bundle reader while Change or its impact dialog is open
//     (useModelCatalogue: setup attempts, settling and scope fences live there), so Confirm judges against the same
//     evidence the chooser showed, at its newest.
//   - The Bots row lists ensembles (purpose bot); the helper row does not (purpose default). Hoody Decide is never
//     offered (it is the checker's, not a model to run).
//   - A needs-setup pick sets up inline, in the chooser. "Set up on the AI page" and the Other ways stay on this page
//     (the Connect drawer, the Claude Code section): there is no trip to take.
//   - Confirm judges (providers.judge) before it sends, against the newest evidence of today's scope: the chooser's
//     own reads or the page bundle, whichever answered last (the two refresh on their own timers). The chooser shows
//     that same evidence, so a model Confirm refused is never offered as ready again (setup attempts stay the hook's). A model that turned
//     unknown since the pick reopens the chooser to be chosen again (consent is per pick); one that now needs setup
//     reopens it too; gone, refused, or another computer or realm says so on the row. Nothing is sent unless the
//     judgement passes. A save of an unknown-readiness pick keeps that caveat in its outcome.
//   - Names and tags come from `m.named`, which holds the ensembles a Bots default may name.
//
//   - How hard the model of new chats thinks stands right under it, with only the levels it takes: Claude's own stored level
//     while Claude is the default, else the level of the agent new chats start with (the row its own page has). A Bot's level is
//     set on the Bot. While chats run on another plan the model here is not theirs, so neither is a level.
//
// A save whose outcome is unknown is held by core (../modelHold.ts), keyed by the computer,
// the realm and the agent, never kept in this component: leaving Settings and coming back (or the agent's own page, which holds
// the same way) shows it again with Check again, and the row's Change stays off until a read-back shows the model or the
// person stops tracking it after the banner's warning. Its readiness caveat is kept with the hold.
import { ModelField, type PickModel } from '../../../kit/pick';
import { Button, ConfirmDialog, ErrorState, formatDateTime, PanelSummary, ProviderMark, SettingGroup, SettingRow, Skeleton, SpeedBars, Stack, StatusPill, Tag, ThinkLevelRow, catalogueLevels, followPageLink, grokWords, levelFor, madeDefault, useGo, useModelCatalogue, usePageLink, useSearchParam, useStrings } from '@kit';
import { agent, hostEnv, plan, providers, type HandoffDest } from '@core';
import { ChooseRealm } from '@app/PickRealm';
import n from '../models/now.module.css';
import calmStrings from '../calm.strings.en.json';
import { PlanScreen } from '../../board/links';
import { links as botLinks } from '../../bots/links';
import { checkClaude, heldOnRow, sendClaude, stopClaude, useHeldClaude, type HeldClaude } from '../claudeHold';
import { planLevels, planNameOf, planSpecOf } from '../planDefault';
import { claudePlanOf, evidenceOfAi } from './model';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AgentEffortRow, effortApi } from '../agents/Effort';
import { sendEffort, useHeldEffort } from '../agents/effortHold';
import { isLevel, useEffortName, type Level } from '../agents/modelLevels';
import { useToolsAt } from '../agents/toolsData';
import thinkStrings from '@kit/agent/ThinkLevel.strings.en.json';
import agentStrings from '../agents/strings.en.json';
import { chooserApi } from '../data';
import { DECIDE, FREE, impactOf, isGrok, modelLabel, names, tagOf } from '../logic';
import { checkHeld, sendHeld, stopHeld, useHeldModel, type HeldModel, type ModelAt } from '../modelHold';
import { onlyOn, shownComputer } from '../shownGate';
import strings from '../strings.en.json';
import { useAi } from './ctx';
import { failedUi, pendingUi, type Ui } from './outcome';
import { Point, Points } from './raw';
import s from './parts.module.css';

type Part = 'helper' | 'bots';
/** A plan's sender as the agent's settings name it: nothing for Claude's. */
const whose = (member: plan.PlanMember): { agent?: typeof plan.AGY } => (member === plan.AGY ? { agent: plan.AGY } : {});
const markOf = (member: plan.PlanMember | undefined): string => (member === plan.AGY ? 'google' : 'claude');
type Choice = providers.Choice;
/** Why the chooser reopened after Confirm judged the pick (the drawer says it above the chooser). */
type Again = { model: string; why: 'unknown' | 'setup' };
/** One row's outcome: saved (its words carry the readiness caveat when readiness was unknown), refused or not sent, or the
 *  note of a Check again that did not find the held model yet (`still`). An unknown outcome itself is core's hold. */
type RowUi = { spec: string; out: Ui; still?: string; unknown?: boolean };

/**
 * The newest accepted evidence of today's scope: the chooser's own (`mine`) or the page bundle's, whichever answered
 * last. A tie keeps the chooser's. Evidence of another scope never counts; with none of today's, the chooser's stands
 * (judge then says unread or scope). The page bundle reads no Claude Code part: the chooser's stays with it. Only an
 * answered page read counts: a failed one holds no newer facts about any model.
 */
function newestEvidence(mine: providers.Evidence | null, page: providers.Evidence | null, now: providers.Scope | null): providers.Evidence | null {
  const here = (e: providers.Evidence | null): e is providers.Evidence => !!e && e.catalogue.state !== 'loading' && providers.sameScope(e.scope, now);
  if (!here(page) || page.catalogue.state !== 'ok') return mine;
  if (here(mine) && mine.at >= page.at) return mine;
  return { ...page, claude: here(mine) ? mine.claude : null };
}

/** The chooser's rules for one row: its purpose, the current spec usable after a settled catalogue failure, and never
 *  Hoody Decide. Confirm judges with the same object. */
function rulesOf(part: Part, current: string, plans: boolean): providers.JudgeRules {
  const r = providers.rulesFor(part === 'bots' ? 'bot' : 'default', { fallback: current ? [current] : [], plans });
  // `plans`: Claude's and Google's own models are in the list like any other.
  return { ...r, eligible: (spec, ev) => spec !== DECIDE && r.eligible(spec, ev) };
}

/** The row that says how a model's last change ended: a list of its own in a browser. A terminal draws the row alone: the frame of an empty
 *  list stood there as a gap. */
function Said({ label, children }: { label: string; children: ReactNode }) {
  return hostEnv().browserPage === true ? <SettingGroup label={label}>{children}</SettingGroup> : <>{children}</>;
}

/** Choose the default models and keep each change on its own row. */
export function DefaultSection() {
  return <DefaultRows />;
}

function DefaultRows() {
  const t = useStrings(strings);
  const ta = useStrings(agentStrings);
  const thinking = useStrings(thinkStrings);
  const levelName = useEffortName();
  const { m, api, reload, connect, goto } = useAi();
  const go = useGo();
  const bots = usePageLink('bots');
  const tc = useStrings(calmStrings);
  const quota = m.realm && m.loads.claude === 'ok' ? m.antigravity?.info?.quota : undefined;
  const [pick, setPick] = useState<Part | null>(null);
  /** The row whose list was opened last, and the providers opened from it ("Use your own account" on the speed card). */
  const [readFor, setReadFor] = useState<Part | null>(null);
  const [begin, setBegin] = useState<{ part: Part; spec: string } | null>(null);
  const [again, setAgain] = useState<Again | null>(null);
  const [pickParam, setPickParam] = useSearchParam('pick');
  // ⌘K "Change the default model" lands here with ?pick=helper.
  useEffect(() => {
    if (pickParam !== 'helper' && pickParam !== 'bots') return;
    setPick(pickParam);
    // Kept once the list closes, as when it is opened by hand: the connect window behind it still reads this row's models.
    setReadFor(pickParam);
    setPickParam(undefined, { replace: true });
  }, [pickParam, setPickParam]);
  // `level`: the thinking level chosen for the new model in the confirm; absent: not touched, so none is sent.
  const [change, setChange] = useState<{ part: Part; spec: string; choice: Choice | null; level?: Level } | null>(null);
  const [busy, setBusy] = useState(false);
  const [ui, setUi] = useState<Partial<Record<Part | 'level', RowUi>>>({});
  // The level of Claude's that is on its way: the list shows it until the answer.
  const [levelSent, setLevelSent] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Ui | undefined>();
  // The held change whose Stop tracking warning is open (the page's own words).
  const [stopAsk, setStopAsk] = useState<{ stop: () => Promise<boolean> } | null>(null);
  const lastPart = useRef<Part>('helper');
  // "Use Hoody Free" on the summary lands here with ?pick=free: the same impact confirm as picking it by hand.
  useEffect(() => {
    if (pickParam !== 'free' || !m.models.some((x) => x.spec === FREE)) return;
    setDlg(undefined);
    lastPart.current = 'helper';
    setChange({ part: 'helper', spec: FREE, choice: null });
    setPickParam(undefined, { replace: true });
  }, [pickParam, setPickParam, m.models, setDlg]);
  const d = m.defaults;
  const load = m.loads.defaults;
  // Each row's held change (core's, any mount's): the helper's agent and the Bots' own.
  const holdAt = useMemo((): ModelAt | null => (m.computer && m.target && m.realm ? { project: m.target.project.id, computer: m.computer.id, realm: m.realm } : null), [m.computer, m.target, m.realm]);
  const helperHeld = useHeldModel(holdAt, d?.helper.agent ?? '');
  const botsHeld = useHeldModel(holdAt, 'bot');
  // A plan, Claude's or Google's, as the default (planDefault.ts): only where the agent says which of its models is stored.
  const stored = m.planDefault ?? null;
  const planOn = stored !== null && (stored.member === plan.AGY ? m.antigravity : m.claude)?.selected === true;
  const google = stored?.member === plan.AGY;
  const ownSpec = planSpecOf(stored, planOn);
  const claudeHeldNow = useHeldClaude(holdAt);
  const levelAt = useToolsAt();
  const effortHeld = useHeldEffort(holdAt, m.helperAgent?.name ?? '');
  // A level that was saved stays shown until the page's own read has it: the read before it would show the old one beside "Saved".
  useEffect(() => setLevelSent(null), [m.helperAgent?.effort, stored?.effort, ownSpec]);
  // Check again reads only from the computer this render shows (`on`), the one whose holds it draws.
  const on = shownComputer();
  // While a save runs, its row shows the dialog busy, not held.
  const heldOf = (p: Part): HeldModel | null => (busy && change?.part === p ? null : p === 'helper' ? helperHeld : botsHeld);
  // Read once a row's list, its connect window or the impact dialog was opened: a page nobody chooses on asks nothing.
  const part = pick ?? change?.part ?? readFor;
  const open = part !== null;
  const withPlans = part === 'helper' && stored !== null;
  const own = useModelCatalogue(open ? m.target : null, {
    // Read for every row: where a plan can't answer, the list says so instead of asking for a sign-in that is there.
    claude: !!m.realm,
    reads: (tg, ctx) => ({ catalogue: m.readerFor(tg, ctx), ...(m.realm ? { acp: () => onlyOn(api, on).acp(m.realm ?? '') } : {}) }),
  });
  const pageEv = useMemo(() => evidenceOfAi(m), [m]);
  const cat = useMemo(() => ({ ...own, evidence: newestEvidence(own.evidence, pageEv, own.scope) }), [own, pageEv]);
  const current = part && d ? (part === 'helper' ? ownSpec ?? d.helper.effective : d.bots.effective) : '';
  const rules = useMemo(() => (part ? rulesOf(part, current, withPlans) : null), [part, current, withPlans]);
  const chooserComputer = useMemo(() => {
    if (!m.computer || !m.target) return null;
    const c = m.target.container;
    return { id: m.computer.id, name: m.computer.name, row: { id: c.id, project_id: m.target.project.id, ...(c.server_name !== undefined ? { server_name: c.server_name } : {}) } };
  }, [m.computer, m.target]);

  if (load === 'loading') return <Skeleton variant="rows" rows={2} />;
  if (!m.realm) return <ChooseRealm title={t('def.chooseRealm')} body={t('def.chooseRealmBody')} />;
  if (load === 'error' || !d || !m.cat) return <ErrorState size="compact" title={t('def.loadFailed')} onRetry={reload} />;
  const nameOf = (spec: string): string => planNameOf(spec, stored) ?? modelLabel(m.named, spec);
  // While its own change is on its way the dialog shows it, not the row.
  const claudeHeld: HeldClaude | null = stored !== null && !busy && claudeHeldNow && heldOnRow(claudeHeldNow) ? claudeHeldNow : null;
  const chatsOn = planOn ? null : m.claude?.selected ? t('now.claude') : m.antigravity?.selected ? t('now.agy') : null;
  const computer = m.computer?.name || t('name.computer');
  const rows: Array<{ part: Part; label: string; hint: string; spec: string }> = [
    // Chats on the person's own plan (the switch in Claude's or Antigravity's section) do not use this model: said here, so the
    // row never reads as what a new chat runs on.
    { part: 'helper', label: t('def.helper'), hint: ownSpec !== null ? t(google ? 'def.googleHint' : 'def.claudeHint', { model: modelLabel(m.named, d.helper.effective), computer }) : chatsOn ? t('def.helperPlan', { name: chatsOn, computer }) : t('def.helperHint', { computer }), spec: ownSpec ?? d.helper.effective },
    { part: 'bots', label: t('def.bots'), hint: d.bots.model ? t('def.botsOwn') : ownSpec !== null ? t('def.botsStay') : t('def.botsFollow'), spec: d.bots.effective },
  ];
  const agentOf = (p: Part) => (p === 'helper' ? d.helper.agent : 'bot');

  const save = async () => {
    if (!change || !d || !rules) return;
    // The final action judges the pick against the newest evidence of today's scope.
    const ev = cat.evidence;
    const v = providers.judge(change.choice, change.spec, ev, cat.scope, rules);
    if (!v.ok) {
      const model = nameOf(change.spec);
      if (v.why === 'unread') return setDlg({ kind: 'failed', message: t('def.unread') });
      setChange(null);
      setDlg(undefined);
      if (v.why === 'needs_consent' || v.why === 'needs_setup') {
        // Back to the chooser for this row: a new pick (consent is per pick; setup is inline there). It shows the
        // evidence Confirm judged; when the page's read decided, the chooser's own reads catch up too.
        if (ev !== own.evidence) cat.retry();
        setAgain({ model, why: v.why === 'needs_consent' ? 'unknown' : 'setup' });
        setPick(change.part);
        return;
      }
      setUi((u) => ({ ...u, [change.part]: { spec: change.spec, out: { kind: 'failed', message: t(v.why === 'scope' ? 'def.scope' : 'def.cannot', { model }) } } }));
      return;
    }
    const unknown = v.readiness === 'unknown';
    if (!holdAt) return;
    const planPick = change.part === 'helper' ? plan.planModelOf(change.spec) : null;
    if (planPick) {
      await savePlan(change.spec, planPick, unknown, change.level);
      return;
    }
    // Off Claude: the level is the same agent's own, so it is sent only once Claude is no longer the default.
    const offPlan = async () => {
      if (!(await leavePlan(change.spec, unknown))) return;
      const out = await withLevel({ kind: 'done', message: savedText(change.spec, unknown) }, change.level);
      if (out.kind !== 'done') setUi((u) => ({ ...u, helper: { spec: change.spec, out } }));
      reload();
    };
    // Claude is the default and this very model does the other work already: only Claude goes.
    if (change.part === 'helper' && planOn && change.spec === d.helper.effective) return offPlan();
    setBusy(true);
    // The page's api sends to the computer shown at the call: sendHeld sends nothing if that moved during the lock wait,
    // and its read-back goes to that computer or nowhere.
    const r = await sendHeld(api, holdAt, agentOf(change.part), change.spec, unknown, { defaultAgent: d.helper.agent }, { followsShown: true, on });
    // The model is stored; new chats use it once Claude is no longer the default.
    const planLeaves = r.state === 'saved' && change.part === 'helper' && planOn;
    const saved: Ui | null = r.state !== 'saved' || planLeaves ? null : await withLevel({ kind: 'done', message: savedText(change.spec, unknown) }, change.level);
    setBusy(false);
    if (r.state === 'stale') return;
    if (planLeaves) return offPlan();
    if (saved) {
      madeDefault(holdAt.computer, change.part === 'bots', change.spec, nameOf(change.spec));
      setChange(null);
      setDlg(undefined);
      setUi((u) => ({ ...u, [change.part]: { spec: change.spec, out: saved, unknown } }));
      reload();
      return;
    }
    // The outcome belongs to the setting row: the dialog closes, the row says what happened. A refusal is
    // the row's; an answer that may have applied is core's hold, which the row reads (its readiness kept with it).
    const out: Ui | null = r.state === 'failed'
      ? failedUi(r.err, { provider: m.named.find((x) => x.spec === change.spec)?.providerLabel })
      : r.state === 'not_held' ? { kind: 'not_sent', message: t('def.notHeld') } : null;
    setChange(null);
    setDlg(undefined);
    setUi((u) => ({ ...u, [change.part]: out && out.kind !== 'pending' ? { spec: change.spec, out } : undefined }));
  };

  const savedText = (spec: string, unknown: boolean) =>
    unknown ? t('def.savedUnknown', { computer: m.computer?.name || t('name.computer') }) : t('def.saved', { model: nameOf(spec) });

  // A change of the realm's default agent (claudeHold.ts), its answer on the helper's row. `kept`: what the row says when the
  // default did not change. The page reads again whatever came of it, so the row shows what is stored. `level`: only the level
  // changed; its answer stands on the level's own row, with these words when it is saved.
  const sendDefault = async (spec: string, unknown: boolean, sent: Parameters<typeof sendClaude>[2], kept: string, level?: string) => {
    if (!holdAt) return false;
    setBusy(true);
    const r = await sendClaude(api, holdAt, sent, on);
    setBusy(false);
    if (r.state === 'stale') return false;
    // Set on purpose, so new things on this computer start with it until another is chosen (kit lastModel). A level alone is no choice.
    if (r.state === 'saved' && level === undefined) madeDefault(holdAt.computer, false, spec, nameOf(spec));
    const out: Ui | null = r.state === 'saved'
      ? { kind: 'done', message: level ?? savedText(spec, unknown) }
      : r.state === 'kept' ? { kind: 'failed', message: kept }
        : r.state === 'failed' ? (sent.kind === 'backend' ? { kind: 'failed', message: kept } : failedUi(r.err))
          : r.state === 'not_held' || r.state === 'held' ? { kind: 'not_sent', message: sent.kind === 'backend' ? kept : t('def.notHeld') } : null;
    setChange(null);
    setDlg(undefined);
    const row = out && out.kind !== 'pending' ? { spec, out, ...(r.state === 'saved' ? { unknown } : {}) } : undefined;
    setUi((u) => (level === undefined ? { ...u, helper: row, level: undefined } : { ...u, level: row }));
    reload();
    return r.state === 'saved';
  };
  // The stored effort is the default agent's own: it goes along only from one model of a plan to another of the same, and only to
  // a model that takes it; any other starts on its own setting, as the row under it then shows. A level chosen in the confirm wins.
  const savePlan = (spec: string, to: { member: plan.PlanMember; model: string }, unknown: boolean, picked?: Level) => {
    const same = planOn && stored.member === to.member;
    return sendDefault(spec, unknown, { kind: 'model', v: to.model, on: same, effort: picked ?? (same ? levelFor(stored.effort, planLevels(stored, spec)) : ''), ...whose(to.member) },
      t(to.member === plan.AGY ? 'def.googleKept' : 'def.claudeKept', { model: nameOf(ownSpec ?? d.helper.effective) }));
  };
  const saveLevel = async (effort: string) => {
    if (stored === null || ownSpec === null) return;
    setLevelSent(effort);
    setUi((u) => ({ ...u, level: undefined }));
    const saved = await sendDefault(ownSpec, false, { kind: 'model', v: stored.model, on: true, effort, ...whose(stored.member) }, t('def.notHeld'), ta('effort.saved', { name: nameOf(ownSpec), effort: levelName(effort) }));
    if (!saved) setLevelSent(null);
  };
  const leavePlan = (spec: string, unknown: boolean) => sendDefault(spec, unknown, { kind: 'backend', v: '' }, t(google ? 'def.hoodyKeptGoogle' : 'def.hoodyKept', { model: nameOf(spec) }));
  // The level of the agent new chats start with, for any model but a plan's own (its level goes with the model). An answer that may
  // have applied is core's hold, which the row under the model reads.
  const sendAgentLevel = async (effort: Level): Promise<Ui | null> => {
    if (!levelAt || !holdAt || !m.helperAgent) return { kind: 'not_sent', message: t('def.notHeld') };
    const r = await sendEffort(effortApi(levelAt), holdAt, m.helperAgent.name, effort);
    if (r.state === 'stale') return null;
    if (r.state === 'saved') return { kind: 'done', message: ta('effort.saved', { name: nameOf(d.helper.effective), effort: levelName(effort) }) };
    return r.state === 'failed' ? failedUi(r.err) : r.state === 'not_confirmed' ? pendingUi() : { kind: 'not_sent', message: t('def.notHeld') };
  };
  /** How a saved model ends once the level chosen with it was sent too: the model stays saved, whatever becomes of the level. */
  const withLevel = async (saved: Ui, picked: Level | undefined): Promise<Ui> => {
    if (picked === undefined || picked === m.helperAgent?.effort) return saved;
    const r = await sendAgentLevel(picked);
    return r && (r.kind === 'failed' || r.kind === 'not_sent') ? { kind: 'failed', message: tc('level.kept', { saved: saved.message ?? '', why: r.message ?? '' }) } : saved;
  };
  const pickLevel = async (effort: Level) => {
    if (ownSpec !== null) return saveLevel(effort);
    setLevelSent(effort);
    setUi((u) => ({ ...u, level: undefined }));
    setBusy(true);
    const out = await sendAgentLevel(effort);
    setBusy(false);
    if (out?.kind !== 'done') setLevelSent(null);
    setUi((u) => ({ ...u, level: out ? { spec: d.helper.effective, out } : undefined }));
    reload();
  };
  // Check again of such a change: one read, nothing sent.
  const checkDefault = async (h: HeldClaude): Promise<boolean> => {
    if (!m.realm) return false;
    const r = await checkClaude(api, m.realm, h, on);
    if (r.state === 'saved') {
      setUi((u) => ({ ...u, helper: undefined }));
      reload();
      return true;
    }
    if (r.state === 'not_confirmed') setUi((u) => ({ ...u, helper: { spec: '', out: { kind: 'pending' }, still: h.id } }));
    return false;
  };

  // Check again reads the held change's model back (a read, never a resend); core lets the hold go once the list shows it.
  const check = async (part: Part): Promise<boolean> => {
    const h = heldOf(part);
    if (!h || !holdAt) return false;
    const r = await checkHeld(api, holdAt, agentOf(part), h, { on });
    if (r.state === 'saved') {
      setChange(null);
      setDlg(undefined);
      // Claude is still the default: the model is stored, but new chats do not use it yet (as in save()).
      const planStays = part === 'helper' && planOn;
      setUi((u) => ({
        ...u,
        [part]: planStays
          ? { spec: h.model, out: { kind: 'failed', message: t(google ? 'def.hoodyKeptGoogle' : 'def.hoodyKept', { model: nameOf(h.model) }) } }
          : { spec: h.model, out: { kind: 'done', message: savedText(h.model, h.unknown) }, unknown: h.unknown },
      }));
      reload();
      return true;
    }
    if (r.state === 'not_confirmed') setUi((u) => ({ ...u, [part]: { spec: h.model, out: { kind: 'pending' }, still: h.id } }));
    return false;
  };

  const impact = change ? impactOf(change.part, d, m.bots) : null;
  const target = change ? m.named.find((x) => x.spec === change.spec) : undefined;
  const toPlan = change ? plan.planModelOf(change.spec)?.member ?? null : null;
  // Going on with the plan new chats use already: its level goes along.
  const samePlan = toPlan !== null && planOn && stored.member === toPlan;
  const levelNow = levelSent ?? stored?.effort ?? '';
  const planTakes = planLevels(stored, ownSpec ?? '');
  const storedLevel = ownSpec !== null ? stored?.effort : chatsOn === null ? m.helperAgent?.effort : undefined;
  const level = ownSpec !== null && stored !== null ? (
    <ThinkLevelRow
      label={ta('ov.effort')}
      help={ta('effort.help')}
      levels={planTakes}
      value={isLevel(levelNow) ? levelNow : ''}
      onPick={(to) => void saveLevel(to)}
      isDisabled={busy || claudeHeldNow !== null}
      ended={ui.level ? { outcome: ui.level.out, detail: ui.level.out.message } : {}}
    />
  ) : chatsOn === null && m.helperAgent ? (
    <AgentEffortRow agent={{ ...m.helperAgent, model: d.helper.effective }} onSaved={reload} />
  ) : null;
  /** The levels a model takes, as the chooser's own read says them; none while chats run on another plan, whose level is not set here. */
  const levelsIn = (spec: string): readonly agent.Effort[] => {
    if (plan.planModelOf(spec)) return planLevels(stored, spec);
    if (chatsOn !== null || !m.helperAgent || m.helperAgent.productOwned) return [];
    const read = cat.evidence?.catalogue.state === 'ok' ? cat.evidence.catalogue.value.cat : null;
    return catalogueLevels(read?.bySpec[spec] ? read : m.cat, spec);
  };
  const agentLevel = levelSent ?? (ownSpec !== null ? stored?.effort : m.helperAgent?.effort) ?? '';
  // In the list: the levels each model takes, and none while a level of before is still unsure.
  const seam = chooserApi(api);
  const withLevels = (models: PickModel[]) => models.map((x) => { const takes = effortHeld === null ? levelsIn(x.spec) : []; return takes.length > 0 ? { ...x, levels: takes } : x; });
  const tightest = quota?.length ? [...quota].sort((a, b) => a.remainingPct - b.remainingPct)[0] : undefined;
  const googleLeft = tightest ? { google: { left: tightest.remainingPct, resets: formatDateTime(tightest.resetsAt) } } : undefined;
  // In the confirm: the level the new model starts with.
  const nextTakes = change?.part === 'helper' ? levelsIn(change.spec) : [];
  const nextOwn = toPlan ? (samePlan ? levelFor(stored.effort, nextTakes) : '') : planOn ? '' : levelFor((planOn ? stored.effort : m.helperAgent?.effort) ?? '', nextTakes);
  const nextLevel = change && nextTakes.length > 0 && (
    <SettingGroup variant="field" label={ta('ov.effort')}>
      <ThinkLevelRow
        label={ta('ov.effort')}
        of={nameOf(change.spec)}
        help={tc('level.says', { model: nameOf(change.spec) })}
        levels={nextTakes}
        value={change.level ?? (isLevel(nextOwn) ? nextOwn : '')}
        onPick={(to) => { if (isLevel(to)) setChange((c) => (c ? { ...c, level: to } : c)); }}
        isDisabled={busy}
      />
    </SettingGroup>
  );
  const answers = rows.map((r) => {
    const model = m.named.find((x) => x.spec === r.spec);
    const planRow = !model && r.spec === ownSpec;
    const planUsed = (google ? m.antigravity : m.claude)?.inUse === true;
    const planName = tc(google ? 'now.google' : 'now.claude');
    const short = model?.ready === 'needs_key' || (planRow && !planUsed);
    const through = planRow
      ? planUsed ? tc('now.via', { account: planName, how: tc('now.pay.plan') }) : t('acc.setup')
      : !model ? ''
        : isGrok(m.accounts?.find((a) => a.id === model.providerId)) ? grokWords('mine')
        : model.ready === 'needs_key' || !(`now.pay.${model.pay}` in calmStrings) ? tagOf(model) || t('tag.unknown')
          : tc('now.via', { account: model.providerLabel, how: tc(`now.pay.${model.pay}` as 'now.pay.plan') });
    return { ...r, through, short };
  });
  const shared = answers.every((r) => !r.short && r.through === answers[0]?.through) ? answers[0]?.through : '';
  return (
    <div className={n.now}>
      <div className={n.answers}>
        {answers.map((r) => {
          const model1 = heldOf(r.part);
          const plan1 = r.part === 'helper' && !model1 ? claudeHeld : null;
          const held = model1 ?? plan1;
          // A held change shows over any earlier note of the row; a pending note without a hold is gone (settled elsewhere).
          const note = ui[r.part];
          const mine = held ? null : note && note.out.kind !== 'pending' ? note : null;
          const needsKey = r.part === 'helper' && m.problem?.kind === 'needs_key' ? m.problem : null;
          const canFree = needsKey !== null && m.models.some((x) => x.spec === FREE) && d.helper.effective !== FREE;
          const helpLine = needsKey
            ? t('now.needsKey', { provider: needsKey.provider, model: needsKey.model })
            : mine && mine.unknown && mine.out.kind === 'done' && mine.spec === r.spec
              ? `${r.hint} ${t('def.runsUnknown', { computer: m.computer?.name || t('name.computer') })}`
              : r.hint;
          // Chats on the person's own plan and the other work run on two models: which does what is always said.
          const hintStays = r.part === 'helper' ? ownSpec !== null || chatsOn !== null : ownSpec !== null && !d.bots.model;
          const help = helpLine !== r.hint || hintStays ? helpLine : '';
          return (
            <div key={r.part} className={n.line}>
              <div className={n.words}>
                <h3 className={n.for}>{tc(r.part === 'helper' ? 'now.chats' : 'now.bots')}</h3>
                <div className={n.name} data-def-change={r.part}>
                  <ModelField
                    label={r.label} name={nameOf(r.spec)} value={r.spec} catalogue={part === r.part ? cat : null} computer={chooserComputer} rules={rulesOf(r.part, r.spec, r.part === 'helper' && stored !== null)}
                    purpose={r.part === 'bots' ? 'bot' : 'default'} level={r.part === 'helper' && isLevel(agentLevel) ? agentLevel : ''} adjust={r.part === 'helper' ? withLevels : undefined}
                    offer={{ endpoint: true, claude: false }} hasClaudePlan={claudePlanOf(m)} planRealm={m.realm} {...(seam ? { api: seam } : {})} left={r.part === 'helper' ? googleLeft : undefined}
                    // With Claude's models in the list its sign-in stands in the connect window, and the choice goes on after it.
                    {...(r.part === 'helper' && stored !== null && m.realm ? { accountRealm: m.realm, planSignIn: { realm: m.realm, screen: PlanScreen } } : {})}
                    isDisabled={busy || held !== null || (r.part === 'helper' && stored !== null && claudeHeldNow !== null)}
                    isOpen={pick === r.part} begin={begin?.part === r.part ? begin : null}
                    said={again && pick === r.part ? t(again.why === 'unknown' ? 'def.askAgain' : 'def.setupNow', { model: again.model }) : undefined}
                    onOpenChange={(open) => {
                      if (open) { setReadFor(r.part); setUi((u) => ({ ...u, level: undefined })); } else setAgain(null);
                      setPick(open ? r.part : null);
                    }}
                    away={(dest: HandoffDest, provider?: string) => {
                      if (dest === 'claude') goto('claude');
                      else if (dest === 'endpoint') connect(undefined, { endpoint: true });
                      else connect(provider);
                    }}
                    // Nothing is saved here: another model opens the impact dialog, whose Save sends it (held). A level of the one in use is sent at once.
                    onPick={(c, to) => {
                      if (c.kind !== 'model') return;
                      if (c.spec === r.spec) { if (isLevel(to)) void pickLevel(to); return; }
                      setPick(null);
                      setAgain(null);
                      setDlg(undefined);
                      lastPart.current = r.part;
                      setChange({ part: r.part, spec: c.spec, choice: c, ...(to && isLevel(to) ? { level: to } : {}) });
                    }}
                  />
                  <SpeedBars spec={r.spec} onOwn={held === null ? () => { setReadFor(r.part); setBegin({ part: r.part, spec: '' }); } : undefined} />
                </div>
                {((!shared && r.through) || help) && (
                  <div className={n.explanation}>
                    {!shared && r.through && <span className={n.by} data-tone={r.short ? 'warn' : undefined}>{r.through}</span>}
                    {help && <span className={n.by}>{help}</span>}
                  </div>
                )}
                {needsKey && held === null && (
                  <div className={n.acts}>
                    <Button literal variant="primary" onPress={() => connect(needsKey.providerId ?? undefined)}>
                      {t('now.connect', { provider: needsKey.provider })}
                    </Button>
                    {canFree && (
                      <Button variant="secondary" onPress={() => setPickParam('free')}>
                        {t('now.useFree')}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            {/* How the last change ended: seen only while it has something to say. A browser hides the empty row (now.module.css, :has). A terminal
                does not know that rule: there it has no label, so nothing is drawn until there is an outcome. It stays mounted either way:
                a row that goes away while its change is held says that the change may have gone through. */}
            <div className={n.said}><Said label={r.label}><SettingRow
              label={hostEnv().browserPage === true ? r.label : ''}
              // The row's last change: held (may have gone through: Check again, and Stop tracking once no request of it may
              // still be out, after the page's own warning; the change may still go through later, even over a model chosen
              // next), else its own answer.
              outcome={held ? { kind: 'pending' } : mine?.out}
              // noDetails: an unknown answer has no rejection to show; the hold keeps only the model sent.
              detail={held ? (note?.still === held.id ? t('def.stillNot') : t('err.notConfirmed')) : mine?.out.message}
              onCheck={plan1 ? () => checkDefault(plan1) : held ? () => check(r.part) : undefined}
              onStop={held && !held.inFlight ? () => setStopAsk({ stop: () => (plan1 ? stopClaude(plan1) : model1 ? stopHeld(model1) : Promise.resolve(false)) }) : undefined}
            /></Said></div>
            {r.part === 'helper' && level && <div className={n.level}><SettingGroup label={ta('ov.effort')}>{level}</SettingGroup></div>}
            {/* A level sent from the list that was not saved, or may not have been: said here (a plan's own row says it itself). */}
            {r.part === 'helper' && ownSpec === null && ui.level && ui.level.out.kind !== 'done' && (
              <div className={n.said}><SettingGroup label={ta('ov.effort')}><SettingRow label={ta('ov.effort')} outcome={ui.level.out} detail={ui.level.out.message} /></SettingGroup></div>
            )}
            </div>
          );
        })}
        {shared && <div className={n.shared}>{shared}</div>}
        <div className={n.botsLevel}>
          <SettingGroup label={ta('ov.effort')}>
            <SettingRow
              label={ta('ov.effort')}
              help={tc('now.botsLevel')}
              actions={bots ? <Button variant="secondary" onPress={() => (bots.kind === 'hub' ? go(botLinks.list) : followPageLink(bots, go))}>{tc('now.botsLevel.go')}</Button> : undefined}
            />
          </SettingGroup>
        </div>
      </div>
      <ConfirmDialog sign="ai"
        overlayId="ai-default-model-impact"
        isOpen={change !== null}
        onOpenChange={(o) => {
          if (o || busy) return;
          const part = change?.part ?? lastPart.current;
          setChange(null);
          // The picker's own focus return can land after the dialog's: put focus on the row's Change button last. A web page
          // only: the terminal has no document to query (its dialogs return the focus themselves).
          if (hostEnv().browserPage !== true) return;
          for (const ms of [0, 150, 400]) window.setTimeout(() => document.querySelector<HTMLElement>(`[data-def-change="${part}"] button`)?.focus(), ms);
        }}
        title={t('impact.title', { model: change ? nameOf(change.spec) : '' })}
        confirmLabel={t('impact.save')}
        onConfirm={() => void save()}
        // The picker that opened this confirm closes with it: Escape returns to the row's Change button.
        returnFocus={() => (hostEnv().browserPage === true ? document.querySelector<HTMLElement>(`[data-def-change="${change?.part ?? lastPart.current}"] button`) : null)}
        busy={busy}
        typed
        outcome={dlg}
        onCheck={change && heldOf(change.part) ? () => check(change.part) : undefined}
        body={
          // One list of effects, as the disconnect dialog's.
          impact && change ? (
            <Stack>
            <PanelSummary
              tone="selection"
              label={t('impact.for', { what: t(change.part === 'bots' ? 'def.bots' : 'def.helper'), computer })}
              value={
                <span className={s.impactHead}>
                  {toPlan && <ProviderMark id={markOf(toPlan)} name={tc(toPlan === plan.AGY ? 'now.google' : 'now.claude')} size="sm" />}
                  {target && <ProviderMark id={target.providerId} name={target.providerLabel} size="sm" />}
                  <span>{nameOf(change.spec)}</span>
                </span>
              }
              beside={<SpeedBars spec={change.spec} />}
              meta={target ? { value: target.providerLabel } : undefined}
            >
              <Points className={s.list}>
                {toPlan ? (
                  <><Point>{t(toPlan === plan.AGY ? 'impact.google' : 'impact.claude')}</Point>{planOn && !samePlan && <Point>{t(google ? 'impact.googleOff' : 'impact.claudeOff')}</Point>}<Point>{t('impact.claudeRest', { computer })}</Point></>
                ) : (
                  <>
                    {change.part === 'helper' ? (
                      <><Point>{t('impact.helper')}</Point>{planOn && <Point>{t(google ? 'impact.googleOff' : 'impact.claudeOff')}</Point>}</>
                    ) : (
                      <Point>{t('impact.bots')}</Point>
                    )}
                    {impact.known && impact.follow && impact.follow.length > 0 && change.part === 'bots' && <Point>{t('impact.follow', { names: names(impact.follow) })}</Point>}
                    {impact.known && impact.own.length > 0 && <Point>{t('impact.own', { names: names(impact.own) })}</Point>}
                    {!impact.known && <Point>{t('impact.unknown')}</Point>}
                  </>
                )}
                {impact.agents.length > 0 && <Point>{t('impact.agents', { names: names(impact.agents) })}</Point>}
                {target && target.pay === 'own_key' && <Point>{t('impact.yourKey', { provider: target.providerLabel })}</Point>}
              </Points>
            </PanelSummary>
            {nextLevel}
            </Stack>
          ) : null
        }
      />
      <ConfirmDialog sign="ai"
        overlayId="ai-default-model-stop"
        isOpen={stopAsk !== null}
        onOpenChange={(o) => {
          if (!o) setStopAsk(null);
        }}
        tone="danger"
        title={t('def.stop.title')}
        body={t('def.stop.body')}
        confirmLabel={t('def.stop.confirm')}
        onConfirm={() => {
          const h = stopAsk;
          setStopAsk(null);
          if (h) void h.stop();
        }}
      />
    </div>
  );
}
