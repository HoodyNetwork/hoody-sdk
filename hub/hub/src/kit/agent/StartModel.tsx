// Model and thinking level for the next start: the model chosen last anywhere in the Hub (pickers/lastModel). A plan being connected is a
// tentative choice until sign-in finishes. Only a choice is saved. A computer's default stays live. Where the chosen model can't run,
// another one stands in and a line says so (ModelInstead).
import { agent, alive, plan, providers, useCore } from '@core';
import { useEffect, useMemo, useState } from 'react';
import { TextButton } from '../controls/Link';
import { Beside } from '../overlays/Drawer.shared';
import { ModelField, type ModelFieldProps } from '../pick/ModelField';
import { KEY_PROVIDER, planPressed } from '../pick/modelEvidence';
import type { PickModel } from '../pick/ModelPick';
import { PickField } from '../pick/PickField';
import listStrings from '../pick/strings.en.json';
import { planRead } from '../pickers/planName';
import { RowNote } from '../data/Display';
import { Row, Stack } from '../layouts/Stack';
import { useModelCatalogue } from '../pickers/useModelCatalogue';
import { modelName } from '../pickers/planRows';
import { usePlanNaming } from '../pickers/usePlanNaming';
import { usePlanStep } from '../pickers/usePlanStep';
import { planSaw, usePlanSeen } from '../pickers/usePlanSeen';
import { startPlan, usePlanJob, usePlanView } from '../pickers/PlanSignIn';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import { useStrings } from '../strings';
import strings from '../pickers/ModelChooser.strings.en.json';
import { ChatModelDrawer, type ChatModelDrawerProps, type ConnectAt, planStands } from './ChatModelDrawer';
import type { StartAt, StartOpts } from './conversationsActive';
import pickStrings from '../pickers/ModelPick.strings.en.json';
import sessionStrings from './SessionTab.strings.en.json';
import viewStrings from './SessionView.strings.en.json';
import thinkStrings from './ThinkLevel.strings.en.json';
import { modelLevels } from './useChatThinking';
import { choseModel, lastName, modelOff, useLastModel, type ModelOff } from '../pickers/lastModel';
import { ModelInstead, type InsteadOf } from './ModelInstead';

type Picked = { model: string; effort?: agent.Effort; name?: string };
/** How long a list may stay out before the wait is said. */
export const LATE_MS = 5_000;

/** What a start is sent with: the model, and only a level that model has. */
export type StartChoice = { pick: Picked; opts: Pick<StartOpts, 'model' | 'effort' | 'claude' | 'antigravity'> };
type Send = (now: StartChoice) => void;
type Options = {
  place: 'scripts' | 'board' | 'github' | 'workflow' | 'hooks';
  /** What it starts on without a choice; null: the computer decides. Absent: Hoody Free. */
  start?: string | null;
  /** The model the agent that does it has of its own: it stays that until another is pressed here. */
  own?: string;
  busy?: boolean;
  block?: (spec: string, version: unknown) => string | { waiting: string } | null;
};

type Report = { scope: string; version: unknown; claude: plan.ClaudeCode; agy: plan.Antigravity };

export function useStartModel(at: StartAt | null, options: Options) {
  const t = useStrings(strings);
  const session = useStrings(sessionStrings);
  const words = useStrings(thinkStrings);
  const lists = useStrings(listStrings);
  const { account, gen } = useCore();
  const { id, project, server, name } = at?.computer ?? { id: '', project: '', name: '', server: undefined };
  const target = at && project && at.realm ? { project: { id: project }, container: { id, server_name: server } } : null;
  const realm = at?.realm ?? '';
  const part = id ? options.place + ':' + id : '';
  const scope = JSON.stringify([account, gen, project, part, server, realm]);
  const before = useLastModel(id || undefined);
  // What was pressed here: that model is what the person wants on this computer, whatever it still needs.
  const [pressed, setPressed] = useState<{ scope: string; model: string } | null>(null);
  const pressedHere = pressed?.scope === scope;
  const ownModel = pressedHere ? '' : options.own ?? '';
  const saved = useMemo<Picked | null>(() => (ownModel ? { model: ownModel }
    : before && { model: before.spec, ...(before.level ? { effort: before.level } : {}), ...(before.name ? { name: before.name } : {}) }), [ownModel, before]);
  const [drawer, setDrawer] = useState<{ scope: string; pending?: string; level?: ThinkingLevel; after?: Send; at?: ConnectAt; freed?: boolean; note?: string } | null>(null);
  const open = drawer?.scope === scope;
  // The list itself: its field opens it, and so does a line that says "Choose a model".
  const [listed, setListed] = useState(false);
  // A Send that waits for what its choice still needs: the computer's list, for a level that was saved.
  const [waiting, setWaiting] = useState<{ scope: string; send: Send; asked: boolean } | null>(null);
  const waits = waiting?.scope === scope;
  // Another computer or place ends what was pressed here, also when this one comes back.
  useEffect(() => () => { setDrawer(null); setWaiting(null); setListed(false); }, [scope]);
  const [last, setLast] = useState({ scope, saved });
  // Changes from other tabs take effect between requests, including a Send waiting for sign-in.
  const busy = options.busy || (open && !!drawer.after) || waits;
  const held = busy && last.scope === scope ? last.saved : saved;
  if (last.scope !== scope || last.saved !== held) setLast({ scope, saved: held });
  const start = options.start === undefined ? providers.FREE : options.start;
  const [report, setReport] = useState<Report | null>(null);
  const here = report?.scope === scope ? report : null;
  const mc = useModelCatalogue(target, {
    claude: true, realm, wanted: held ? [held.model] : start ? [start] : [],
    reads: (computer, ctx) => {
      const catalogue = providers.providersApi(computer, { ctx });
      const api = agent.agentApi(computer, realm);
      return { catalogue, acp: async () => {
        const [acp, v] = await Promise.all([api.acp(), catalogue.version()]);
        if (alive(ctx)) setReport({ scope, version: v.ok ? v.body : null, claude: plan.claudeOf(acp, null), agy: plan.agyOf(acp, null) });
        return acp;
      } };
    },
  });
  const save = (next: Picked) => {
    const name = modelName(mc.evidence, next.model, next.model);
    const kept = { ...next, ...(name !== next.model ? { name } : {}) };
    choseModel(next.model, next.effort, name);
    setPressed({ scope, model: next.model });
    // Picked here while a Send waits for the computer's list: that Send goes with it.
    if (waits) setLast({ scope, saved: kept });
  };
  const show = () => setDrawer({ scope });
  const pending = open ? drawer.pending : undefined;
  const block = (spec: string) => options.block?.(spec, here?.version);
  const seen = usePlanSeen(mc.evidence, target, realm, { read: mc.retry });
  const standing = (m: plan.PlanMember) => seen.done[m] ? 'ready' : planStands(here?.[m === 'claude' ? 'claude' : 'agy'] ?? null);
  // Chosen somewhere else, and it can't run here: another one stands in.
  const guest = held && held.model !== providers.FREE && !ownModel && !(pressedHere && pressed.model === held.model) ? held : null;
  const offOf = (spec: string): ModelOff | 'cant' | null => {
    // Only a reason in words says no: while the place still waits for the computer's answer nothing is said against it.
    if (typeof block(spec) === 'string') return 'cant';
    const p = plan.planModelOf(spec), at = p ? standing(p.member) : 'unknown';
    if (at === 'signedOut' || at === 'tooOld') return 'out';
    const says = modelOff(mc.evidence, spec);
    // Signed in, so only the model itself can be missing; a plan that is only switched off goes on with the press that sends.
    return p && at !== 'unknown' && says === 'out' ? null : says;
  };
  const off = guest && offOf(guest.model);
  const pick: Picked = held && !off ? held : { model: start ?? '' };
  const value = pending ?? pick.model;
  const blocked = block(value);
  const chosen = plan.planModelOf(pick.model);
  const selected = plan.planModelOf(value);
  const member = selected?.member ?? null;
  const stands = member ? standing(member) : 'ready';
  const job = usePlanJob(member ?? 'claude', member && open && !blocked ? target : null, realm);
  const view = usePlanView(job, member ? planSaw(mc.evidence, member) : null);
  const known = member !== null && planSaw(mc.evidence, member)?.can === true;
  const alone = !!pending && !blocked && selected?.model === '';
  const status = usePlanNaming(mc, alone ? value : null, stands === 'ready' && (view?.at !== 'done' || known));
  const step = usePlanStep({ member: open && !blocked ? member : null, view, known, models: alone && status !== 'named' && status !== 'none', read: mc.retry });
  const accept = (model: string, level: ThinkingLevel = '') => {
    const effort = level === '' || level === 'off' || level === 'on' ? undefined : level;
    if (model !== held?.model || effort) save({ model, ...(effort ? { effort } : {}) });
    setDrawer(null);
  };
  const choose = (spec: string, after?: Send, level: ThinkingLevel = '') => {
    if (block(spec)) return show();
    const p = plan.planModelOf(spec);
    if (p && target && standing(p.member) !== 'ready') {
      setDrawer({ scope, pending: spec, after, level });
      startPlan(plan.planJob({ target, realm }, p.member), false, mc.evidence?.from);
    } else if (p?.model === '' && !(pending === spec && status === 'none')) setDrawer({ scope, pending: spec });
    else accept(spec, level);
  };
  useEffect(() => {
    if (view?.at !== 'done' || !pending || blocked) return;
    mc.retry();
    if (!alone || drawer?.after) {
      accept(pending, drawer?.level);
      if (drawer?.after) setWaiting({ scope, send: drawer.after, asked: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for the sign-in that completed this press
  }, [view?.doneAt, pending]);
  // A press on the plan alone selects its first model once it names them; another one is a press in the list away.
  useEffect(() => {
    if (!alone || !member || status !== 'named') return;
    const first = plan.planStart(member, planRead(mc.evidence, member)?.models);
    if (first) { save({ model: first }); setDrawer(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once when the pressed plan names its models
  }, [alone, member, status, mc.evidence]);
  // Pressed while the computer could not run it yet (`freed`: its way out was taken): once it can, the press goes on by itself.
  const goesOn = open && drawer.freed === true && !!here?.version && !blocked;
  useEffect(() => {
    if (goesOn && pending) choose(pending, undefined, drawer?.level);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when nothing holds the pressed model any more
  }, [goesOn]);
  // It names none: its own choice is taken, as a second press on it did where the list stood in the same window.
  useEffect(() => {
    if (alone && pending && status === 'none') accept(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the wait for the names ended
  }, [alone, status]);
  const takes = providers.cap(providers.parseVersion(here?.version), providers.CAPS.sessionEffort);
  const levels = pick.model && pick.model !== providers.FREE && (takes || chosen?.member === 'antigravity') ? modelLevels(mc.evidence, pick.model) : [];
  const listState = mc.evidence?.catalogue.state;
  const planState = mc.evidence?.claude?.state;
  // A chosen model that the short list lacks is asked for by itself (useWanted): whether this computer has it is known with that answer.
  // The question is the catalogue's one, so nothing is asked twice; an answer that failed says nothing against the model.
  const cat = mc.evidence?.catalogue.state === 'ok' ? mc.evidence.catalogue.value.cat : null;
  const single = guest && cat && !off && !plan.planModelOf(guest.model) && providers.SPEC_RE.test(guest.model) && !cat.bySpec[guest.model] ? cat.model : undefined;
  const [told, setTold] = useState<{ by: unknown; spec: string } | null>(null);
  const askedFor = guest?.model ?? '';
  useEffect(() => {
    if (!single) return;
    let live = true;
    void single(askedFor).then(() => { if (live) setTold({ by: single, spec: askedFor }); });
    return () => { live = false; };
  }, [single, askedFor]);
  const asking = !!single && !(told?.by === single && told.spec === askedFor);
  const versionUnread = !here && planState !== 'failed';
  // Nothing is judged before it is read: a plan (it may be signed in), and a level that was saved.
  const unread = !!target && pick.model !== providers.FREE && ((!!chosen && versionUnread) || (!!guest && !off && (!mc.evidence || listState === 'loading' || asking))
    || (!chosen && !!pick.effort && (versionUnread || !mc.evidence || listState === 'loading')));
  // A list that was not read, or that does not have the model (its search or "All models" brought it), says nothing against the level:
  // it goes out as saved, and the agent judges it. A plan's levels
  // are read only with its own answer (not with a sign-in that ended after it).
  const planLevels = levels.length > 0 || (!!target && planState === 'ok' && planStands(here?.[chosen?.member === 'claude' ? 'claude' : 'agy'] ?? null) === 'ready');
  const catalogue = mc.evidence?.catalogue;
  const unlisted = catalogue?.state === 'ok' && pick.model !== providers.FREE && !catalogue.value.cat.bySpec[pick.model];
  const unjudged = chosen ? !planLevels : takes && (listState === 'failed' || unlisted);
  const effort = unjudged ? pick.effort : levels.find((l) => l === pick.effort);
  const lacks = !!pick.effort && !effort && !unread && (takes || !!chosen);
  const think = {
    of: 'start' as const, levels, value: pick.effort ?? '' as const,
    onPick: (level: ThinkingLevel) => {
      if (level !== 'off' && level !== 'on') save(level ? { model: pick.model, effort: level } : { model: pick.model });
    },
  };
  const ready = pick.model && mc.evidence && providers.readinessOf(mc.evidence, pick.model);
  const gone = held && ready === 'gone' && pick.model !== providers.FREE && !(chosen && standing(chosen.member) === 'signedOut');
  const tv = useStrings(viewStrings);
  const computerDefault = session('st.computerDefault', { computer: name?.trim() || tv('computer.thisStart') });
  const label = !pick.model ? computerDefault
    : (gone && held?.name) || modelName(mc.evidence, pick.model, pick.model);
  const restriction = block(pick.model);
  const why = typeof restriction === 'string' ? restriction : gone ? t('mc.gone', { model: label }) : '';
  const lacking = lacks && pick.effort ? words('tl.lacks', { level: words(`tl.${pick.effort}`) }) : '';
  // With levels to choose from, the level's own line says it, where there is one (`lacking` for the field, which has none).
  const lost = levels.length === 0 ? lacking : '';
  const model = chosen && !chosen.model ? '' : pick.model;
  const agy = agent.AGY_EFFORTS.find((l) => l === effort);
  const opts: Pick<StartOpts, 'model' | 'effort' | 'claude' | 'antigravity'> =
    !model && !chosen ? {} : chosen?.member === 'antigravity' ? { antigravity: { model, ...(agy ? { effort: agy } : {}) } }
      : { ...(chosen ? { claude: { model } } : { model }), ...(effort ? { effort } : {}) };
  // "Checking" is for a moment: after five seconds the wait is said, with a way to ask again.
  const reading = !!target && (versionUnread || !mc.evidence || listState === 'loading' || asking);
  const awaited = reading && (open || waits);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!awaited) return;
    const timer = setTimeout(() => setLate(true), LATE_MS);
    return () => { clearTimeout(timer); setLate(false); };
  }, [awaited, scope]);
  const now: StartChoice = { pick: { model: pick.model, ...(effort ? { effort } : {}), ...(pick.name ? { name: pick.name } : {}) }, opts };
  const request = (send: Send, signedIn = false) => {
    // Only another model helps: the list has them, the window of accounts does not.
    if (why) return setListed(true);
    if (restriction || (held && !chosen && ready === 'needs_key')) return show();
    if (unread) return setWaiting({ scope, send, asked: signedIn });
    if (!signedIn && chosen && target && standing(chosen.member) !== 'ready') return choose(pick.model, send);
    send(now);
  };
  useEffect(() => {
    if (!waits || unread || open) return;
    setWaiting(null);
    // The saved level is gone: the line says so, and the next press goes with the model's own setting.
    // Nor on a model that stands in for the one that was shown at that press: its line is read first.
    if (!lacks && !(guest && off)) request(waiting.send, waiting.asked);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the waiting Send can be judged
  }, [waits, unread, open]);
  // What this start can't take stays in the list: with its reason, and where something leads on, the way there.
  const adjust = (models: PickModel[]): PickModel[] => models.map((m) => {
    const own = plan.planModelOf(m.spec)?.member;
    const row = takes || own === 'antigravity' ? m : { ...m, levels: [] };
    const reason = block(m.spec);
    if (!reason) return row;
    return typeof reason === 'string' ? { ...row, disabledReason: reason } : { ...row, disabledReason: reason.waiting, way: { label: lists('model.how'), onPress: () => setDrawer({ scope, pending: m.spec, freed: true }) } };
  });
  const list: Omit<ChatModelDrawerProps, 'resizeKey'> = {
    overlayId: 'start.model', isOpen: open, onOpenChange: (v) => v ? show() : setDrawer(null),
    title: t('setup.chooseModel'), label: t('setup.chooseModel'), computer: { id, project, server, name }, target, realm,
    catalogue: mc, claude: here?.claude ?? null, agy: here?.agy ?? null, value, stands: blocked ? 'ready' : stands, step,
    signing: !!view && ['working', 'link', 'problem'].includes(view.at), onPick: (spec, level) => choose(spec, undefined, level), onReady: mc.retry,
    at: open ? drawer.at ?? null : null, ...(open && drawer.note ? { note: <RowNote>{drawer.note}</RowNote> } : {}), blocked: !blocked ? undefined : typeof blocked === 'string' ? blocked : blocked.waiting,
  };
  const field: StartField = {
    catalogue: mc, value: pick.model, level: pick.effort ?? '', adjust, realm, isOpen: listed, onOpenChange: setListed,
    computer: target ? { id, name, row: { id, project_id: project, ...(server ? { server_name: server } : {}) } } : null,
    ...(start === null ? { inherit: { label: computerDefault } } : {}),
    onConnect: (provider, spec, level) => {
      const own = planPressed(mc.evidence, provider, spec);
      // A plan this place can't use, whatever is done: its provider's key can, and the reason stands beside it.
      const no = own ? block(own) : null;
      if (own && typeof no === 'string') setDrawer({ scope, at: { provider: KEY_PROVIDER[plan.planModelOf(own)?.member === 'claude' ? 'claude' : 'google'], level, key: true }, note: no });
      else if (own && target) choose(own, undefined, level);
      else setDrawer({ scope, at: { provider, spec, level } });
    },
    onPick: (spec, level) => {
      const p = plan.planModelOf(spec);
      // Ready, or not known: chosen at once, with its level. A plan that can't answer goes through its sign-in first.
      if (block(spec) || (p && target && standing(p.member) !== 'ready')) return choose(spec, undefined, level);
      save(level && level !== 'off' && level !== 'on' ? { model: spec, effort: level } : { model: spec });
    },
  };
  const showList = () => setListed(true);
  const instead: InsteadOf | null = guest && off ? {
    model: guest.name || modelName(mc.evidence, guest.model, lastName({ spec: guest.model, at: 0 })), computer: name?.trim() || tv('computer.thisStart'), free: label, why: off,
    onPress: off === 'out' ? () => field.onConnect?.(plan.planModelOf(guest.model) ? undefined : providers.prefixOf(guest.model), guest.model, guest.effort ?? '') : showList,
  } : null;
  return { controls: { label, field, list, think, instead, show: showList, why: why || lost, lacking, reading: waits, late: late ? { retry: () => void mc.pressRetry(), busy: mc.retrying } : null }, show: showList, pick: now.pick, opts, request, version: here?.version };
}

/** What the one model list needs of a start. */
interface StartField extends Pick<ModelFieldProps, 'catalogue' | 'value' | 'name' | 'left' | 'level' | 'adjust' | 'computer' | 'inherit' | 'onConnect' | 'isOpen' | 'onOpenChange' | 'said' | 'placeholder'> {
  realm: string;
  onPick: (spec: string, level: ThinkingLevel) => void;
}
const START_RULES = providers.rulesFor('default', { plans: true, inherit: true });
/** Every computer has it, also where its list can't be read. */
const ALWAYS = [{ spec: providers.FREE, label: providers.FREE_NAME }];

/** The one model list for a chat not started yet. `size`: 'toolbar' in a message box, else a field in a form. */
export function StartModelPick({ field, size, label, levelBeside, isDisabled }: { field: StartField; size?: 'md' | 'toolbar'; label?: string; levelBeside?: boolean; isDisabled?: boolean }) {
  const t = useStrings(sessionStrings);
  const { realm, onPick, ...rest } = field;
  return (
    <ModelField
      {...rest} size={size ?? 'md'} label={label ?? t('st.model')} levels="own" families rules={START_RULES} purpose="default" planRealm={realm} defaultSpec={providers.FREE} fallback={ALWAYS}
      {...(levelBeside ? { levelBeside } : {})} {...(isDisabled ? { isDisabled } : {})}
      onPick={(c, level) => onPick(c.kind === 'model' ? c.spec : '', level)}
    />
  );
}

/** `labelled`: in a form whose other fields have their label above. */
/** `inBox`: the field itself stands in a message box (ask/panel StartModelBox); here is what belongs to it. */
export function StartModel({ state, labelled = false, inBox = false }: { state: ReturnType<typeof useStartModel>['controls']; labelled?: boolean; inBox?: boolean }) {
  const session = useStrings(sessionStrings);
  const pick = useStrings(pickStrings);
  const tt = useStrings(strings);
  const late = state.late && (
    <Row gap={2} wrap align="center">
      <RowNote><span role="status">{tt('read.timeout')}</span></RowNote>
      <TextButton busy={state.late.busy} onPress={state.late.retry}>{tt('read.retry')}</TextButton>
    </Row>
  );
  const says = (
    <>
      {!state.list.isOpen && late}
      {state.instead && !state.why && !state.list.isOpen && <RowNote><ModelInstead of={state.instead} /></RowNote>}
      {(state.why || state.lacking || (state.reading && !late)) && <RowNote><span role="status">{state.why || state.lacking || pick('fld.checking')}</span></RowNote>}
      <Beside><ChatModelDrawer resizeKey="start-model" {...state.list} after={(value) => <>{late}{state.list.after?.(value)}</>} /></Beside>
    </>
  );
  // Under a box each line is one of the page's own: a frame around them would keep its gap when there is nothing to say.
  if (inBox) return says;
  return (
    <Stack gap={2}>
      <PickField label={session('st.model')} labelHidden={!labelled}>{() => <StartModelPick field={state.field} />}</PickField>
      {says}
    </Stack>
  );
}
