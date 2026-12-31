// One request of a Bot's task, answered in a place of another page (a Feed): the very card of the Bot's Messages (TaskAskCard.tsx), for a
// page that knows the task and its request but not the Bot's list of tasks. It reads, allows and denies nothing by itself.
import { useCallback, useMemo, useState } from 'react';
import type { Answer, GateView } from '@kit';
import { taskHome, useComputers, type Delegate, type TaskAsk as Ask } from '../data';
import { KeptAnswer } from './GateCard';
import { TaskAskCard } from './TaskAskCard';
import { useOnline } from './useBotActivity';

export interface TaskAskProps {
  /** The Bot (computer, realm, id). */
  botKey: string;
  botName: string;
  /** The id of the Bot's computer. */
  computer: string;
  /** The task's conversation and its title. */
  session: string;
  title: string;
  ask: Ask;
  /** Opens the Bot, where the same request waits. */
  onOpen: () => void;
  /** The conversation is read and this request no longer waits there. */
  onGone: () => void;
}

const nothing = (): void => {};

export function TaskAsk({ botKey, botName, computer: id, session, title, ask, onOpen, onGone }: TaskAskProps) {
  // The conversation needs its computer's address, which this read gives.
  const { data: computers } = useComputers();
  const online = useOnline();
  const home = taskHome(botKey, computers?.find((c) => c.id === id));
  const task = useMemo<Delegate>(() => ({ sessionId: session, title, state: 'waiting', computerId: id, model: '', waitingOn: ask.summary, startedAt: '', asks: [ask] }), [session, title, id, ask]);
  // An answer that was written for a question somebody else had answered already: it is shown, never lost.
  const [unused, setUnused] = useState<{ gate: GateView; answer: Answer } | null>(null);
  const onNotUsed = useCallback((gate: GateView, answer: Answer): void => setUnused({ gate, answer }), []);
  // The same home while nothing of it changes: a new one would open the conversation anew.
  const at = home?.at;
  const known = JSON.stringify([home?.computer, home?.realm, at?.project, at?.id, at?.server]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `known` names every part of it
  const held = useMemo(() => home, [known]);
  return (
    <>
      {unused && <KeptAnswer gate={unused.gate} answer={unused.answer} onClose={() => setUnused(null)} />}
      <TaskAskCard
        key={`${session}:${ask.id}`}
        task={task} ask={ask} botName={botName}
        /* It stands where a question stood: a press meant for that one must not allow anything. */
        after
        home={held} readOnly={!online} asked={0}
        onOpen={onOpen} onGone={onGone} onReady={nothing} onShows={nothing} onNotUsed={onNotUsed}
      />
    </>
  );
}
