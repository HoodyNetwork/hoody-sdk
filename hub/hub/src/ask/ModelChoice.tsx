// The panel's model. All of it over the kit's one model list (kit/pick) and its one window for sign-ins and keys (ChatModelDrawer):
//   - PanelModel: the model a NEW conversation of the panel runs on, changed in place. The pick is modelPick.ts; none picked, the
//     computer's default answers. An open conversation keeps its model.
//   - PanelBrain: the same in the message box, for the open conversation its own model (panel/ModelBox).
//   - PanelThink: how hard it thinks, in the message box: for a new conversation held beside the model (modelPick.ts), for an open one the
//     conversation's own setting (kit useChatThinking), as on the AI page.
//   - PlanRow: a message that was not sent because nobody is signed in to the person's own plan: one sentence, one button. The
//     button opens the sign-in's window (kit PlanWindow), and once it is done, or another model is picked, the message goes again with
//     one press. Edit brings its words back to the box.
// Opening either changes nothing on the computer: a plan is switched on or signed in only by a press.
import { plan, providers, type agent } from '@core';
import { ChatModelDrawer, PlanWindow, Stack, TextButton, ThinkLevel, cx, modelLevels, modelName, planStands, startPlan, useChatThinking, useModelCatalogue, usePlanJob, usePlanStep, usePlanView, useStrings, type ChatThinking, type ThinkingLevel } from '@kit';
import { lazyPanel } from '@kit/lazyPanel';
import { StartModelPick } from '@kit/agent/StartModel';
import type { ConnectAt } from '@kit/agent/ChatModelDrawer';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';
import type * as C from './conv';
import { targetOf, type AskEngine, type PlansNow, type Snapshot } from './engine';
import { capOn } from './logic';
import { cannotRun, chosenModel, pickedHere, pickedLevel, pickedModel, pickModel, pickStandInLevel, subscribePick } from './modelPick';
import { plainName } from '@kit/agent/slim/plainName';
import { lastName, modelOff } from '@kit/pickers/lastModel';
import { ChatModelBox, InsteadSaid, StartModelBox, startedWith, type Started } from './panel/ModelBox';
import { useAskCarry } from './turnMenu';
import strings from './strings.en.json';
import s from './Ask.module.css';

/** The sign-in's terminal (its details). The panel loads without the Board's parts: they come when the details are opened. */
const PlanScreen = lazyPanel(() => import('../pages/board/links'), 'PlanScreen');

const useEngineTarget =(eng: AskEngine) => {
  const { project, computer, server } = eng.slot;
  return useMemo(() => targetOf(project, computer, server), [project, computer, server]);
};

const levelOf = (l: ThinkingLevel): agent.Effort | '' => (l === 'off' || l === 'on' ? '' : l);

/** The conversation's one realm, as the engine sends in it. */
const realmOf = (eng: AskEngine): string => eng.realmUsed || eng.slot.realm;

/** What a new conversation runs on, read while `on`: the pick, else the computer's default (by name where that is a plan). */
function usePanelModel(eng: AskEngine, on: boolean) {
  const t = useStrings(strings);
  const { account, computer } = eng.slot;
  const target = useEngineTarget(eng);
  const realm = realmOf(eng);
  const readPicked = () => pickedModel(account, computer), readChosen = () => chosenModel(account, computer);
  const picked = useSyncExternalStore(subscribePick, readPicked, readPicked);
  const chosen = useSyncExternalStore(subscribePick, readChosen, readChosen);
  const [plans, setPlans] = useState<PlansNow | null>(null);
  const own = plans?.own ?? '';
  // Under All realms the agent is asked nothing until the chat has its realm (engine newHere), and then in that one.
  const reads = on && realm !== 'all';
  const mc = useModelCatalogue(reads ? target : null,{ claude: true, realm, wanted: chosen ? [chosen.spec] : own ? [own] : [] });
  const read = useCallback(() => { void eng.plans().then(setPlans); }, [eng]);
  useEffect(() => { if (reads) read(); }, [reads, realm, read]);
  const off = chosen && !pickedHere(computer, chosen.spec) ? modelOff(mc.evidence, chosen.spec) : null;
  const offSpec = off && chosen ? chosen.spec : null;
  // Only what was read says anything: until then the engine keeps what it knew.
  const asked = mc.evidence !== null;
  useEffect(() => { if (asked) cannotRun(computer, offSpec); }, [asked, computer, offSpec]);
  const value = picked ?? (plans?.def ? plan.planSpec(plans.def, '') : '');
  const google = plan.planModelOf(value)?.member === 'antigravity' ? plan.planModelOf(value)!.model : null;
  // Nothing picked: the computer's default by its own name, and its words only while that is not known.
  const name = value === '' ? (own ? plainName(modelName(mc.evidence, own, own)) : t('ask.modelDefault'))
    : google !== null ? plan.planModelName(value, plans?.agy.info?.models?.find((m) => m.id === google)?.label ?? '') : modelName(mc.evidence, value, t('ask.modelDefault'));
  const instead = off && chosen && picked !== chosen.spec ? { model: lastName(chosen), spec: chosen.spec, why: off } : null;
  return { target, realm, reads, mc, plans, read, value, own, name, instead };
}

type At = ReturnType<typeof usePanelModel>;
const inPlan = (plans: PlansNow | null, spec: string): plan.ClaudeCode | plan.Antigravity | null => {
  const member = plan.planModelOf(spec)?.member;
  return !plans || !member ? null : member === 'claude' ? plans.claude : plans.agy;
};

/** What the one model list needs of a new conversation of the panel. `onConnect`: a provider or a model that needs a sign-in or a key. */
function useStartField(eng: AskEngine, at: At, takes: boolean, level: ThinkingLevel, onConnect: (at: ConnectAt | null) => void): ComponentProps<typeof StartModelPick>['field'] {
  const { account, project, computer: id, server, name } = eng.slot;
  const computer = useMemo(() => ({ id, name, row: { id, project_id: project, ...(server ? { server_name: server } : {}) } }), [id, name, project, server]);
  const adjust = useCallback<NonNullable<ComponentProps<typeof StartModelPick>['field']['adjust']>>((models) => (takes ? models : models.map((m) => (plan.planModelOf(m.spec)?.member === 'antigravity' ? m : { ...m, levels: [] }))), [takes]);
  return {
    catalogue: at.reads ? at.mc : null, computer, realm: at.realm, adjust, level,
    // The computer's default stands there by name; a level pressed for it picks that model too, so what is shown is what is sent.
    value: at.value || at.own, name: at.name,
    onConnect: (provider, spec, l) => onConnect({ provider, spec, level: l }),
    onPick: (spec, l) => {
      pickModel(account, spec, levelOf(l), modelName(at.mc.evidence, spec, ''), id);
      // Its plan is not switched on or not signed in here: the window with the sign-in stands right there.
      if (['off', 'signedOut', 'tooOld'].includes(planStands(inPlan(at.plans, spec)))) onConnect(null);
    },
  };
}

/** Where the panel says what it works with: the model of new conversations, changed in place. The sign-in's window is the host's: what this
 *  stands in may close under it. */
export function PanelModel({ eng, snap, onConnect }: { eng: AskEngine; snap: Snapshot | null; onConnect: (at: ConnectAt | null) => void }) {
  const at = usePanelModel(eng, true);
  const takes = snap !== null && capOn(snap.version, providers.CAPS.sessionEffort);
  const start = useStartLevel(eng, { ...at, value: at.value || at.own }, takes);
  return <StartModelPick field={useStartField(eng, at, takes, start.value, onConnect)} />;
}

/** Model and thinking level in the message box, both changed in place: a new conversation's (its pick is modelPick.ts), or the open one's own
 *  settings. */
export function PanelBrain({ eng, snap }: { eng: AskEngine; snap: Snapshot }) {
  const target = useEngineTarget(eng);
  const kept = capOn(snap.version, providers.CAPS.sessionEffort);
  const sid = snap.conv.sid;
  const waits = snap.gates.length > 0;
  const last = useRef<Started | null>(null);
  if (sid && last.current && !startedWith.has(sid) && Object.values(snap.conv.users)[0]?.via === 'create') startedWith.set(sid, last.current);
  const began = sid ? startedWith.get(sid) : undefined;
  const useCarry = useAskCarry(eng, snap);
  return sid
    ? <><ChatModelBox target={target} session={sid} realm={realmOf(eng)} name="" spec="" member={null} waits={waits} eager useCarry={useCarry} onNewChat={() => eng.newConversation()} /><OpenThink target={target} session={sid} realm={realmOf(eng)} waits={waits} kept={kept} bare={false} began={began?.level ?? null} /></>
    : <StartBrain eng={eng} snap={snap} takes={kept} last={last} />;
}

function StartBrain({ eng, snap, takes, last }: { eng: AskEngine; snap: Snapshot; takes: boolean; last: { current: Started | null } }) {
  const at = usePanelModel(eng, true);
  const [connect, setConnect] = useState<{ at: ConnectAt | null; open: boolean }>({ at: null, open: false });
  const think = useStartLevel(eng, { ...at, value: at.value || at.own }, takes);
  const shown = { spec: at.value || at.own, name: at.name, level: think.value };
  useEffect(() => { last.current = shown.spec ? shown : null; });
  const [listed, setListed] = useState(false);
  const field = useStartField(eng, at, takes, think.value, (to) => { if (at.reads) at.read(); setConnect({ at: to, open: true }); });
  const { instead } = at;
  return (
    <>
      <StartModelBox field={{ ...field, isOpen: listed, onOpenChange: setListed }} />
      <ThinkLevel always {...think} />
      {instead && <InsteadSaid of={{ ...instead, computer: eng.slot.name, free: at.name, onPress: () => {
        if (instead.why === 'gone') setListed(true);
        // A plan is picked, and its sign-in opens with it; a key's provider opens at that model.
        else if (plan.planModelOf(instead.spec)) field.onPick(instead.spec, '');
        else setConnect({ at: { provider: providers.prefixOf(instead.spec), spec: instead.spec }, open: true });
      } }} />}
      <PanelModelDrawer eng={eng} snap={snap} at={connect.at} open={connect.open} onOpenChange={(open) => setConnect((was) => ({ ...was, open }))} />
    </>
  );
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

function OpenThink({ bare = true, began = null, ...p }: ChatThinking & { bare?: boolean; began?: ThinkingLevel | null }) {
  const { levels, value, runs, onPick, why, busy, failed, refused } = useChatThinking(p);
  return <ThinkLevel always={!bare} bare={bare} levels={levels} value={value ?? began} runs={runs} onPick={onPick} why={why} busy={busy} failed={failed} refused={refused} />;
}

/** What a new conversation starts with, held beside its model. `takes`: the agent takes a level with a new conversation on Claude or a
 *  Hoody model. Antigravity's own needs none. */
function useStartLevel(eng: AskEngine, { mc, plans, value, instead }: Pick<At, 'mc' | 'plans' | 'value' | 'instead'>, takes: boolean) {
  const { account, computer } = eng.slot;
  const read = () => pickedLevel(account, value, computer);
  const held = useSyncExternalStore(subscribePick, read, read);
  const levels: readonly agent.Effort[] = plan.planModelOf(value)?.member === 'antigravity' ? plans?.agy.info?.efforts ?? [] : takes ? modelLevels(mc.evidence, value) : [];
  const now: ThinkingLevel = levels.find((l) => l === held) ?? '';
  return { of: 'start' as const, levels, value: now, onPick: (l: ThinkingLevel) => {
    if (!value || l === 'off' || l === 'on') return;
    if (instead) pickStandInLevel(computer, value, l);
    else pickModel(account, value, l, modelName(mc.evidence, value, ''), computer);
  } };
}

function NewThink({ eng, takes }: { eng: AskEngine; takes: boolean }) {
  return <ThinkLevel bare {...useStartLevel(eng, usePanelModel(eng, true), takes)} />;
}

/** The sign-in or the key a model of a new conversation needs, over the panel. `at`: what was pressed; null: the picked model's own plan. */
export function PanelModelDrawer({ eng, at, open, onOpenChange: setOpen }: { eng: AskEngine; snap?: Snapshot | null; at: ConnectAt | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useStrings(strings);
  const { account, name: computer, project, computer: id, server } = eng.slot;
  const { target, realm, mc, plans, read, value } = usePanelModel(eng, open);
  const member = plan.planModelOf(value)?.member ?? null;
  const job = usePlanJob(member ?? 'claude', member && open && !at ? target : null, realm);
  const cc = inPlan(plans, value);
  const answersNow = cc ? plan.planAnswers(cc) : null;
  const view = usePlanView(job, plans && cc ? { from: plans.from, can: answersNow } : null);
  // Signed in here: that stands, whatever a read says that does not know of it yet.
  const doneAt = view?.at === 'done' ? view.doneAt : null;
  const stands = member === null || doneAt !== null ? 'ready' : planStands(cc);
  const signing = view !== null && (view.at === 'working' || view.at === 'link' || view.at === 'problem');
  const readAgain = () => { read(); mc.retry(); };
  // Both reads know of the plan: the one its state comes from, and the one its models come from.
  const known = member !== null && answersNow === true && mc.evidence !== null && providers.readinessOf(mc.evidence, plan.planSpec(member, '')) === 'ready';
  // From the code sent until the models stand there.
  const step = usePlanStep({ member: open && !at ? member : null, view, known, models: false, read: readAgain });
  // The window closes by itself once the plan that was signed in to here can answer.
  const seen = useRef(doneAt);
  useEffect(() => {
    if (doneAt === null || seen.current === doneAt) return;
    seen.current = doneAt;
    if (open && !at) setOpen(false);
    readAgain();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per finished sign-in
  }, [doneAt]);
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
      at={at}
      stands={stands}
      signing={signing}
      step={step}
      onPick={(spec, l) => {
        pickModel(account, spec, levelOf(l), modelName(mc.evidence, spec, ''), id);
        const next = plan.planModelOf(spec);
        if (next && !['ready', 'unknown'].includes(planStands(inPlan(plans, spec)))) startPlan(plan.planJob({ target, realm }, next.member), false, plans?.from);
        setOpen(false);
        readAgain();
      }}
      onReady={readAgain}
      screen={PlanScreen}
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
      {!done && <PlanWindow member={member} target={target} realm={realmOf(eng)} computer={eng.slot.name} screen={PlanScreen} />}
    </Stack>
  );
}
