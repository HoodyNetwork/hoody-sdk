// The panel's model. Three parts, all over the kit's own ones:
//   - PanelModel: the name of the model a NEW conversation of the panel runs on, and the one list behind it (ChatModelDrawer). The
//     pick is modelPick.ts; none picked, the computer's default answers. An open conversation keeps its model.
//   - PanelThink: how hard it thinks, in the message box: for a new conversation held beside the model (modelPick.ts), for an open one the
//     conversation's own setting (kit useChatThinking), as on the AI page.
//   - PlanRow: a message that was not sent because nobody is signed in to the person's own plan: one sentence, one button. The
//     sign-in stands right there (kit PlanSignIn), and once it is done, or another model is picked, the message goes again with
//     one press. Edit brings its words back to the box.
// Opening either changes nothing on the computer: a plan is switched on or signed in only by a press.
import { plan, providers, type agent } from '@core';
import { ChatModelDrawer, PlanSignIn, Stack, TextButton, ThinkLevel, cx, modelLevels, modelName, planStands, startPlan, useChatThinking, useModelCatalogue, usePlanJob, usePlanNaming, usePlanStep, usePlanView, useStrings, type ChatThinking, type ThinkingLevel } from '@kit';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';
import type * as C from './conv';
import { targetOf, type AskEngine, type PlansNow, type Snapshot } from './engine';
import { capOn } from './logic';
import { pickedLevel, pickedModel, pickLevel, pickModel, subscribePick } from './modelPick';
import strings from './strings.en.json';
import s from './Ask.module.css';

/** The sign-in's terminal (its details). The panel loads without the Board's parts: they come when the details are opened. */
const BoardScreen = lazy(() => import('../pages/board/links').then((m) => ({ default: m.PlanScreen })));
function PlanScreen(p: ComponentProps<typeof BoardScreen>) {
  return <Suspense fallback={null}><BoardScreen {...p} /></Suspense>;
}

const useEngineTarget =(eng: AskEngine) => {
  const { project, computer, server } = eng.slot;
  return useMemo(() => targetOf(project, computer, server), [project, computer, server]);
};

/** The conversation's one realm, as the engine sends in it. */
const realmOf = (eng: AskEngine): string => eng.realmUsed || eng.slot.realm;

/** What a new conversation runs on, read while `on`: the pick, else the computer's default (by name where that is a plan). */
function usePanelModel(eng: AskEngine, on: boolean) {
  const t = useStrings(strings);
  const { account } = eng.slot;
  const target = useEngineTarget(eng);
  const realm = realmOf(eng);
  const picked = useSyncExternalStore(subscribePick, () => pickedModel(account), () => pickedModel(account));
  const mc = useModelCatalogue(on ? target : null, { claude: true, realm });
  const [plans, setPlans] = useState<PlansNow | null>(null);
  const read = useCallback(() => { void eng.plans().then(setPlans); }, [eng]);
  useEffect(() => { if (on) read(); }, [on, read]);
  const value = picked ?? (plans?.def ? plan.planSpec(plans.def, '') : '');
  const google = plan.planModelOf(value)?.member === 'antigravity' ? plan.planModelOf(value)!.model : null;
  const name = value === '' ? t('ask.modelDefault')
    : google !== null ? plan.planModelName(value, plans?.agy.info?.models?.find((m) => m.id === google)?.label ?? '') : modelName(mc.evidence, value, t('ask.modelDefault'));
  return { target, realm, mc, plans, read, value, name };
}

/** Its name where the panel says what it works with; a press opens the list. */
export function PanelModel({ eng, onPress }: { eng: AskEngine; onPress: () => void }) {
  const t = useStrings(strings);
  const { name } = usePanelModel(eng, true);
  return <TextButton literal aria-label={t('ask.modelChange', { name })} onPress={onPress}><span className={s.modelName}>{name}</span></TextButton>;
}

/** How hard the model of the panel's conversation thinks: the open one's own setting, or what a new one starts with. */
export function PanelThink({ eng, snap }: { eng: AskEngine; snap: Snapshot }) {
  const target = useEngineTarget(eng);
  const kept = capOn(snap.version, providers.CAPS.sessionEffort);
  const sid = snap.conv.sid;
  return sid
    ? <OpenThink target={target} session={sid} realm={realmOf(eng)} waits={snap.gates.length > 0} kept={kept} />
    : <NewThink eng={eng} takes={kept} />;
}

function OpenThink(p: ChatThinking) {
  const { levels, value, runs, onPick, why, busy, failed, refused } = useChatThinking(p);
  return <ThinkLevel bare levels={levels} value={value} runs={runs} onPick={onPick} why={why} busy={busy} failed={failed} refused={refused} />;
}

/** What a new conversation starts with, held beside its model. `takes`: the agent takes a level with a new conversation on Claude or a
 *  Hoody model. Antigravity's own needs none. */
function useStartLevel(eng: AskEngine, { mc, plans, value }: Pick<ReturnType<typeof usePanelModel>, 'mc' | 'plans' | 'value'>, takes: boolean) {
  const { account } = eng.slot;
  const read = () => pickedLevel(account, value);
  const held = useSyncExternalStore(subscribePick, read, read);
  const levels: readonly agent.Effort[] = plan.planModelOf(value)?.member === 'antigravity' ? plans?.agy.info?.efforts ?? [] : takes ? modelLevels(mc.evidence, value) : [];
  const now: ThinkingLevel = levels.find((l) => l === held) ?? '';
  return { of: 'start' as const, levels, value: now, onPick: (l: ThinkingLevel) => { if (l !== 'off' && l !== 'on') pickLevel(account, value, l); } };
}

function NewThink({ eng, takes }: { eng: AskEngine; takes: boolean }) {
  return <ThinkLevel bare {...useStartLevel(eng, usePanelModel(eng, true), takes)} />;
}

/** The list itself, over the panel. */
export function PanelModelDrawer({ eng, snap, open, onOpenChange: setOpen }: { eng: AskEngine; snap?: Snapshot | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useStrings(strings);
  const { account, name: computer, project, computer: id, server } = eng.slot;
  const { target, realm, mc, plans, read, value: inUse } = usePanelModel(eng, open);
  const think = useStartLevel(eng, { mc, plans, value: inUse }, snap != null && capOn(snap.version, providers.CAPS.sessionEffort));
  // The plan alone was pressed ("Claude"): the panel keeps the model it has until one of the plan's is picked.
  const [alone, setAlone] = useState('');
  useEffect(() => { if (!open) setAlone(''); }, [open]);
  const value = alone || inUse;
  const member = plan.planModelOf(value)?.member ?? null;
  const job = usePlanJob(member ?? 'claude', member && open ? target : null, realm);
  const of = (m: plan.PlanMember) => (m === 'claude' ? plans?.claude : plans?.agy) ?? null;
  const cc = member && of(member);
  const answersNow = cc ? plan.planAnswers(cc) : null;
  const view = usePlanView(job, plans && cc ? { from: plans.from, can: answersNow } : null);
  // Signed in here: that stands, whatever a read says that does not know of it yet.
  const doneAt = view?.at === 'done' ? view.doneAt : null;
  const stands = member === null || doneAt !== null ? 'ready' : planStands(of(member));
  const signing = view !== null && (view.at === 'working' || view.at === 'link' || view.at === 'problem');
  // The list closes by itself once the plan that was picked or signed in here can answer.
  const asked = useRef(false);
  const readAgain = () => { read(); mc.retry(); };
  // Both reads know of the plan: the one its state comes from, and the one its models come from.
  const known = member !== null && answersNow === true && mc.evidence !== null && providers.readinessOf(mc.evidence, plan.planSpec(member, '')) === 'ready';
  const naming = usePlanNaming(mc, alone || null, stands === 'ready' && (doneAt === null || known));
  // From the code sent until the models stand there.
  const step = usePlanStep({ member: open ? member : null, view, known, models: alone !== '' && naming !== 'named' && naming !== 'none', read: readAgain });
  useEffect(() => {
    if (doneAt === null || !asked.current) return;
    asked.current = false;
    if (alone === '') setOpen(false);
    readAgain();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per finished sign-in
  }, [doneAt]);
  const pick = (spec: string) => {
    const p = plan.planModelOf(spec);
    const ready = !p || (p.member === member ? stands : planStands(of(p.member))) === 'ready';
    // No model named: nothing is chosen yet. Pressed again once the plan names none, it is the plan's own choice.
    const only = p?.model === '' && !(ready && alone === spec && naming === 'none');
    setAlone(only ? spec : '');
    if (!only) pickModel(account, spec);
    if (ready) return only ? undefined : setOpen(false);
    asked.current = true;
    startPlan(plan.planJob({ target, realm }, p.member), false, plans?.from);
  };
  return (
    <ChatModelDrawer
      resizeKey="ask-model"
      overlayId="ask.model"
      isOpen={open}
      onOpenChange={setOpen}
      title={t('ask.modelTitle')}
      label={t('ask.tModel')}
      computer={{ id, name: computer, project, server }}
      target={target}
      realm={realm}
      catalogue={mc}
      claude={plans?.claude ?? null}
      agy={plans?.agy ?? null}
      value={value}
      picking={alone !== ''}
      status={naming}
      stands={stands}
      signing={signing}
      step={step}
      onPick={pick}
      onReady={readAgain}
      screen={PlanScreen}
      think={alone === '' ? think : null}
    />
  );
}

const OUT: Readonly<Record<string, plan.PlanMember>> = { 'ask.planOut.claude': 'claude', 'ask.planOut.antigravity': 'antigravity' };
/** The plan a Not sent message waits for, or null: nobody is signed in to it on this computer. */
export const waitsForPlan = (msg: C.UserMsg): plan.PlanMember | null => (msg.state === 'notSent' && msg.text ? OUT[msg.reason] ?? null : null);

export function PlanRow({ msg, eng, member, onEdit }: { msg: C.UserMsg; eng: AskEngine; member: plan.PlanMember; onEdit?: (uid: string) => void }) {
  const t = useStrings(strings);
  const target = useEngineTarget(eng);
  const job = usePlanJob(member, target, realmOf(eng));
  // A sign-in that was done before this message was written is not the one it waits for.
  const view = usePlanView(job, msg.at ?? null);
  const signedIn = view?.at === 'done';
  // Another model was picked since: the message goes to that one and waits for this plan no more. Not a start's row (New chat): it keeps
  // its own choices.
  const picked = useSyncExternalStore(subscribePick, () => pickedModel(eng.slot.account), () => pickedModel(eng.slot.account));
  const done = signedIn || (!eng.hasOwnChoices(msg.id) && picked !== null && plan.planModelOf(picked)?.member !== member);
  return (
    <Stack gap={2}>
      <p className={cx(s.userState, s.bad)}>
        <span>{t('ask.notSent')}</span>
        <span aria-hidden="true">·</span>
        {done ? <TextButton onPress={() => eng.resend(msg.id)}>{t('ask.sendAgain')}</TextButton> : <span>{t(msg.reason as 'ask.planOut.claude')}</span>}
        {/* Not a start's row: from the box its words would go without the choices it was started with (engine canTakeBack). */}
        {onEdit && !msg.ownChoices && <><span aria-hidden="true">·</span><TextButton onPress={() => onEdit(msg.id)}>{t('ask.attEdit')}</TextButton></>}
      </p>
      {!done && <PlanSignIn member={member} target={target} realm={realmOf(eng)} computer={eng.slot.name} screen={PlanScreen} />}
    </Stack>
  );
}
