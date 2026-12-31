// ModelBox: the model where the person types, changed in place by the Hub's one model list (kit/pick ModelField).
//   - ChatModelBox: a chat that runs. The change goes through the same two hooks as Details, Session (useLiveSession, useAgentSettings):
//     sent once, "done" only when the chat read back shows it, one unproven change at a time. Nothing is read before the first press.
//       - While the agent works or asks, a pick is taken all the same and sent when the chat can take it.
//       - A chat keeps the program that runs it. Models of another one stand there like all others and lead to a new chat with one press;
//         onto a Hoody model or a provider's key the conversation comes along where the agent can copy it (`useCarry`), and the list says
//         whether it does.
//   - StartModelBox: a chat not started yet. What it runs on is the host's.
import { plan, providers, useCore, type agent, type Target } from '@core';
import { choseModel, modelName, ModelInstead, TextButton, useModelCatalogue, type InsteadOf, useShellData, useStrings, type RateLimitReading, type ThinkingLevel, type TurnItems } from '@kit';
import { StartModelPick } from '@kit/agent/StartModel';
import { rateLimitPercent, rateLimitViewAt } from '@kit/agent/rateLimit';
import { rateLimitResetText } from '@kit/agent/RateLimitChip';
import { useAgentSettings } from '@kit/agent/useAgentSettings';
import { useLiveSession } from '@kit/agent/useLiveSession';
import { ModelField, type ModelPlan, type PickModel } from '@kit/pick';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { pickModel } from '../modelPick';
import strings from './ModelBox.strings.en.json';
import s from './ModelBox.module.css';

/** What is left of the plan this chat runs on, for its provider's button and its rows. */
function leftOf(reading: RateLimitReading | null | undefined): Pick<ModelPlan, 'left' | 'resets'> {
  const now = Date.now();
  const v = rateLimitViewAt(reading ?? null, now);
  if (!v?.governing.hasUtilization) return {};
  const resets = rateLimitResetText(v.governing.resetsAt, now);
  return { left: Math.max(0, 100 - rateLimitPercent(v.governing)), ...(resets ? { resets } : {}) };
}

export interface Started { spec: string; name: string; level: ThinkingLevel | null }
/** What each chat was started with in the panel, by its id: said until the computer's own read of the chat says it. */
export const startedWith = new Map<string, Started>();

type Program = 'hoody' | plan.PlanMember;
const programOf = (spec: string): Program => plan.planModelOf(spec)?.member ?? 'hoody';
const PROVIDER: Readonly<Record<Program, string>> = { hoody: 'Hoody', claude: 'Claude', antigravity: 'Google' };
/** The agent that runs the chat, by its own name. */
const AGENT: Readonly<Record<Program, string>> = { hoody: 'Hoody', claude: 'Claude Code', antigravity: 'Antigravity' };

/** What a new chat starts on: the model's spec, the program that runs it, and the level pressed with it. */
export interface StartPick { spec: string; runsWith: Program; level: agent.Effort | '' }

interface Wanted { spec: string; level: agent.Effort | '' }
const effortOf = (l: ThinkingLevel): agent.Effort | '' => (l === 'off' || l === 'on' ? '' : l);

/** A copy of a chat that is being made for a picked model: from which chat, and what it is to run on. */
let copying: (Wanted & { from: string; at: number }) | null = null;
const COPY_MS = 5 * 60_000;
/** What a copied chat is to run on, by its id, until its box has seen to it. */
const copied = new Map<string, Wanted>();
/** The host opens the copy `sid` of `from`: it goes on with the model that was picked for it. */
export function copyOpened(from: string, sid: string): void {
  if (copying && copying.from === from && Date.now() - copying.at < COPY_MS) copied.set(sid, { spec: copying.spec, level: copying.level });
  copying = null;
}
const noItems = (): TurnItems => ({ items: [] });

export interface ChatModelBoxProps {
  target: Target;
  session: string;
  /** The chat's realm as its link names it. */
  realm: string;
  /** The model in use as the page names it, and its spec; '' while it is not read. */
  name: string;
  spec: string;
  /** Whose plan the chat runs on; null: Hoody's own agent. */
  member: plan.PlanMember | null;
  /** An approval or a question waits. */
  waits: boolean;
  reading?: RateLimitReading | null;
  /** The host does not know the chat's model: it is read here at once. */
  eager?: boolean;
  /** The host opens the list too ("Use another model"). */
  list?: { isOpen: boolean; onOpenChange: (open: boolean) => void } | undefined;
  /** The chat's model was changed here: the page reads it again. */
  onChanged?: () => void;
  /** Another program's model was picked: what the new chat starts on. */
  onNewChat: (pick: StartPick) => void;
  /** Copies the whole conversation onto a Hoody model (kit continueOnHoodyItems); absent where the agent can't. Its host calls `copyOpened`. */
  useCarry?: (() => TurnItems) | undefined;
}

export const RULES = providers.rulesFor('agent', { plans: true });

/** What the model list of a running chat says of models its own program can't run, and what is left of its plan: the same in the message
 *  box and in Details, Session. */
export function useOtherPrograms({ session, member, reading, useCarry, onNewChat, computer }: Pick<ChatModelBoxProps, 'session' | 'member' | 'reading' | 'useCarry' | 'onNewChat'> & { computer?: string }) {
  const t = useStrings(strings);
  const { account } = useCore();
  const home: Program = member ?? 'hoody';
  const adjust = useCallback((models: PickModel[]) => models.map((m) => (programOf(m.spec) === home ? m : { ...m, elsewhere: true })), [home]);
  const useItems = useCarry ?? noItems;
  const carry = useItems().items.find((i) => i.id === 'fork-hoody' && !i.isDisabled);
  const comes = (to: string) => home !== 'hoody' && programOf(to) === 'hoody' && carry !== undefined;
  const goOn = (to: string, l: ThinkingLevel) => {
    const level = effortOf(l);
    if (comes(to)) {
      copying = { spec: to, level, from: session, at: Date.now() };
      carry?.onAction?.();
      return;
    }
    if (account) pickModel(account, to, level, '', computer);
    onNewChat({ spec: to, runsWith: programOf(to), level });
  };
  const left = useMemo(() => (home === 'hoody' ? undefined : { [home === 'antigravity' ? 'google' : home]: leftOf(reading) }), [home, reading]);
  return { adjust, left, elsewhere: { why: (to: string) => t(comes(to) ? 'box.comes' : 'box.fresh', { name: AGENT[home] }), go: (to: string) => t('box.goOn', { name: to }), onGo: goOn } };
}

export function ChatModelBox({ target, session, realm, name: given, spec, member: plansGiven, waits, reading, eager = false, list, onChanged, onNewChat, useCarry }: ChatModelBoxProps) {
  const t = useStrings(strings);
  const began = spec ? undefined : startedWith.get(session);
  const shown = began?.spec ?? spec, name = began?.name ?? given;
  const plansOf = began ? plan.planModelOf(began.spec)?.member ?? null : plansGiven;
  const [asked, setAsked] = useState(eager || copied.has(session));
  /** Picked, and not sent yet: it goes as soon as the chat can take it. */
  const [next, setNext] = useState<Wanted | null>(() => copied.get(session) ?? null);
  const at = asked ? target : null;
  const { computers } = useShellData();
  const data = useAgentSettings(at, session, true, realm);
  // The level pressed together with another model: it goes once that model is proven.
  const wanted = useRef<{ spec: string; level: agent.Effort } | null>(null);
  const again = useRef(false);
  const lv = useLiveSession(at, session, () => { again.current = true; onChanged?.(); }, data.busyNoCat, realm);
  const shownFor = useRef(session);
  useEffect(() => {
    if (shownFor.current === session) return;
    shownFor.current = session;
    wanted.current = null; again.current = false; setNext(copied.get(session) ?? null); setAsked(eager || copied.has(session));
  }, [session, eager]);
  const listed = list?.isOpen === true;
  useEffect(() => { if (listed) setAsked(true); }, [listed]);
  const runs = lv.live?.fixed.backend;
  const member: plan.PlanMember | null = runs === 'claude_code' ? 'claude' : runs === 'antigravity' ? 'antigravity' : runs ? null : plansOf;
  const model = member === 'antigravity' ? lv.live?.agyModel ?? shown : lv.live?.model ?? shown;
  const home: Program = member ?? 'hoody';
  useEffect(() => {
    if (data.active() || lv.active()) return;
    if (again.current) { again.current = false; data.retry(); return; }
    const w = wanted.current;
    if (!w || data.settings === null || data.settingsError) return;
    if (w.spec !== model) { if (lv.change?.kind !== 'pending') wanted.current = null; return; }
    wanted.current = null;
    if (data.settings.effort !== w.level) data.save({ field: 'effort', value: w.level });
  }, [data, lv, model]);

  const busy = lv.live?.busy === true;
  const held = lv.running || lv.change?.kind === 'pending' || Object.values(data.fields).some((f) => f?.kind === 'pending' || f?.kind === 'running');
  const send = (w: Wanted) => {
    copied.delete(session);
    if (w.spec === model) {
      if ((data.settings?.effort ?? '') !== w.level) data.save({ field: 'effort', value: w.level });
      return;
    }
    wanted.current = w.level === '' ? null : { spec: w.spec, level: w.level };
    lv.save({ field: 'model', value: w.spec });
  };
  const can = lv.live !== null && data.settings !== null && !busy && !waits && !held && !lv.active() && !data.active();
  useEffect(() => {
    if (!next || !can) return;
    setNext(null);
    // Only what this chat's own program runs: a copy that was opened on another one keeps the model it has.
    if (programOf(next.spec) === home) send(next);
    else copied.delete(session);
  }, [next, can]); // eslint-disable-line react-hooks/exhaustive-deps -- once, as soon as the chat can take it

  const mc = useModelCatalogue(at, { claude: true, realm, wanted: model ? [model] : [] });
  const row = computers.find((c) => c.id === target.container.id);
  const { id } = target.container, project = target.project.id, server = target.container.server_name;
  const computer = useMemo(() => ({ id, name: row?.name ?? '', row: { id, project_id: project, ...(server ? { server_name: server } : {}) } }), [id, row?.name, project, server]);
  const other = useOtherPrograms({ session, member, reading, useCarry, onNewChat, computer: id });
  const value = next?.spec ?? model;
  // No model by name: the plan it runs on is known all the same, and once the chat was read, that it runs on the plan's own choice.
  const nameless = member === null ? t('box.model') : lv.live !== null && !model ? t('box.default', { name: PROVIDER[home] }) : PROVIDER[home];
  return (
    <span className={s.box} data-model-box="" data-busy={lv.running || undefined}>
      <ModelField
        size="toolbar" label={t('box.model')} placeholder={name || nameless} {...(next ? {} : { name })}
        catalogue={at ? mc : null} computer={computer} rules={RULES} purpose="default" levels="own" families planSignIn={{ realm }} {...other}
        value={value} level={next?.level ?? data.settings?.effort ?? ''} levelBeside
        said={waits ? t('box.waits') : busy ? t('box.busy') : undefined}
        onPick={(c, level) => {
          if (c.kind !== 'model') return;
          // Just connected in the window behind the list, and another program's: the new chat has it ready.
          if (programOf(c.spec) !== home) return other.elsewhere.onGo(c.spec, level);
          const w = { spec: c.spec, level: effortOf(level) };
          choseModel(w.spec, w.level, modelName(mc.evidence, w.spec, ''));
          if (can) send(w);
          else setNext(w);
        }}
        {...(list ? { isOpen: list.isOpen } : {})}
        onOpenChange={(open) => { if (open) setAsked(true); list?.onOpenChange(open); }}
      />
      <ModelSaid kind={next && (busy || waits) ? 'later' : lv.change?.kind} onCheck={() => void lv.check()} />
    </span>
  );
}

/** What became of a model change, over the message box: never silent, and gone once it is proven. */
function ModelSaid({ kind, onCheck }: { kind: string | undefined; onCheck: () => void }) {
  const t = useStrings(strings);
  if (kind === undefined || kind === 'done') return null;
  const words = kind === 'later' ? t('box.later') : kind === 'running' ? t('box.saving') : kind === 'pending' ? t('box.unproven') : kind === 'busy' ? t('box.refused') : t('box.failed');
  return <span className={s.said} role="status" data-bad={kind === 'running' || kind === 'later' ? undefined : ''}>{words}{kind === 'pending' && <TextButton onPress={onCheck}>{t('box.check')}</TextButton>}</span>;
}

/** The chosen model can't run here: said beside the box's model, with the way to repair it. */
export const InsteadSaid = ({ of }: { of: InsteadOf }) => <span className={s.said}><ModelInstead of={of} /></span>;

/** The model of a chat not started yet, in its message box; its level stands beside it. */
export function StartModelBox(p: Pick<ComponentProps<typeof StartModelPick>, 'field' | 'isDisabled'>) {
  const t = useStrings(strings);
  return <span className={s.box} data-model-box=""><StartModelPick {...p} size="toolbar" label={t('box.model')} levelBeside /></span>;
}
