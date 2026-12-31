// A task's approval or question among the Bot's messages: the very card of the task's own conversation (kit SourceGate), so it is
// answered once and goes in both places. Its conversation is held (the kit's active source, shared with the task's drawer) only
// while this card is the one on screen. Until it is read, and when it cannot be, the card shows what the task's row says and answers
// nothing. Who may allow and what is the conversation's own word, as in the drawer: a task shown from an out-of-date list is read only.
import {
  ChatLinkHost, DecidedLine, GateAllowAll, GateAsker, GateCard as KitGateCard, GatePlace, SourceGate, useActiveConversationHold, useGateArm, useGo, useStrings,
  type ActiveSource, type Answer, type BotHome, type ConvRef, type GateAskerView, type GateView,
} from '@kit';
import { forwardRef, useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { useBoardAdd } from '../../board/useBoardAdd';
import { useTaskComputer, type Delegate, type TaskAsk } from '../data';
import { gateViewOf } from '../model-adapters';
import strings from '../strings.en.json';
import { cannotRead, conversationSaysState } from '../task.logic';
import { askGate, gateFor } from '../waits';
import { useReadOnlySource } from './readOnlySource';
import { taskTitle } from './taskWords';
import s from './pane.module.css';

/** The kit's providers under plain names the page-anatomy walk reads as providers (as TaskView's). */
const AllowAllProvider = GateAllowAll.Provider;
const AskerProvider = GateAsker.Provider;

const nothing = () => {};

export interface TaskAskCardProps {
  task: Delegate;
  ask: TaskAsk;
  /** The Bot, by the name its messages carry. */
  botName: string;
  place?: GateAskerView['place'] | undefined;
  /** Another request stood in this place before, the Bot's own or a task's: a press meant for that one can still come. */
  after: boolean;
  /** The task's conversation's place (the Bot's computer and realm); null until known. */
  home: BotHome | null;
  /** The task is shown from a list whose last refresh failed: its card answers nothing. */
  readOnly: boolean;
  /** Opens the Bot's Allow everything setting; undefined: not on offer (as in the task's drawer). */
  allowAll?: (() => void) | undefined;
  /** Opens the task itself. */
  onOpen: () => void;
  /** The conversation is read and this request no longer waits there: the list is to be read again. */
  onGone: () => void;
  /** The card that can be answered is drawn, or it is known that there is none: the keyboard may go to it. */
  onReady: () => void;
  /** The request this card shows now: the conversation may have gone on to the task's next one before the list names it. */
  onShows: (id: string) => void;
  /** An answer the person wrote for a question that had already taken another one. */
  onNotUsed: (gate: GateView, answer: Answer) => void;
  asked: number;
}

export const TaskAskCard = forwardRef<HTMLDivElement, TaskAskCardProps>(function TaskAskCard(p, ref) {
  const t = useStrings(strings);
  const go = useGo();
  const { home, task } = p;
  const runs = useTaskComputer(task.computerId, home?.at);
  const boardAdd = useBoardAdd(runs);
  const conv = useMemo<ConvRef | null>(() => (home?.at ? { computer: home.computer, realm: home.realm, sid: task.sessionId } : null), [home, task.sessionId]);
  const { source, opening } = useActiveConversationHold(conv, home?.at ?? null);
  const none = !source && !opening;
  const { onReady } = p;
  useEffect(() => { if (none) onReady(); }, [none, onReady]);
  const asker: GateAskerView = { name: p.botName, task: taskTitle(task, t), why: t('allow.taskWhy'), ...(p.place ? { place: p.place } : {}) };
  // The row's own words, while nothing can be answered here.
  const row = (words: string, way?: () => void) => (
    <KitGateCard gate={gateViewOf(askGate(p.ask))} pending={false} unknown={false} typing onDecide={nothing} onAnswer={nothing} onCheck={nothing}
      unavailable={words} passing={!way} asked={p.asked} {...(way ? { hold: { text: words, take: { label: t('task.ask.open'), busy: false, onPress: way } } } : {})} />
  );
  return (
    <div ref={ref} className={s.gate} data-gate-wrap="" data-gate-waits="" data-task-ask={task.sessionId}>
      <AskerProvider value={asker}>
        {source && home?.at ? (
          <ChatLinkHost value={{ chat: home.at, runs, realm: home.realm, openHub: go, boardAdd }}>
            <AllowAllProvider value={p.allowAll && !p.readOnly ? { label: t('allow.cardAll'), onPress: p.allowAll } : null}>
              <Live {...p} source={source} opening={row(t('task.view.openingChat'))} lost={row(t('task.view.noLive'), p.onOpen)} />
            </AllowAllProvider>
          </ChatLinkHost>
        ) : opening ? row(t('task.view.openingChat')) : row(t('task.view.noLive'), p.onOpen)}
      </AskerProvider>
    </div>
  );
});

function Live({ source: held, task, ask, readOnly, asked, place, after, onGone, onReady, onShows, onNotUsed, opening, lost }: TaskAskCardProps & { source: ActiveSource; opening: ReactNode; lost: ReactNode }) {
  const { source } = useReadOnlySource(held, readOnly);
  useEffect(() => { source.watch('stream', 'focused'); }, [source]);
  const snap = useSyncExternalStore(useCallback((fn: () => void) => source.subscribe(fn), [source]), source.snapshot);
  const g = gateFor(snap.gates, ask, task);
  // The guard is this card's own, not the page's: its moment starts when the request can be answered here, and the conversation may
  // open long after the page named the request.
  const armed = useGateArm(g ? `${g.ref.id}:${g.ref.generation}` : '', { after });
  // The request was seen here, or the conversation is read and does not name it: answered, here or elsewhere.
  // One card for all of a task's requests (its conversation stays held while they change): seen belongs to the request.
  const seen = useRef('');
  const read = conversationSaysState(snap);
  const gone = !g && (seen.current === ask.id || read);
  useEffect(() => { if (g) seen.current = ask.id; }, [g, ask.id]);
  const shows = g?.ref.id ?? '';
  useEffect(() => { if (shows) onShows(shows); }, [shows, onShows]);
  // The conversation cannot be read now: said, with the way to the task, never "opening" for good.
  const unread = !g && !gone && cannotRead(snap);
  const drawn = !!g || unread;
  useEffect(() => { if (drawn) onReady(); }, [drawn, onReady]);
  useEffect(() => { if (gone) onGone(); }, [gone, onGone]);
  if (g) {
    return (
      <SourceGate source={source} g={g} snap={snap} stopping={snap.activity?.phase === 'stopping'} canStop={false} typing armed={armed} asked={asked}
        onAnswer={(gate, a) => {
          void Promise.resolve(held.answer(gate.ref, a)).then((r) => { if (r?.k === 'refused' && r.code === 'decided_elsewhere') onNotUsed(gate.gate, a); });
        }} />
    );
  }
  if (unread) return lost;
  if (!gone) return opening;
  const last = seen.current === ask.id ? snap.blocks.findLast((b) => b.k === 'decided') : undefined;
  // The ways to the other requests stay, should the list go on naming this one.
  const line = <DecidedLine d={last?.k === 'decided' ? last.d : { kind: 'elsewhere', tool: '', text: '' }} />;
  return place ? <><GatePlace place={place} />{line}</> : line;
}
