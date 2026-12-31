// What every form of the map is given, and the one place where a request is answered on it: the very cards of the Bot's Messages.
import type { ReactNode } from 'react';
import type { Answer, BotHome, GateView } from '@kit';
import type { LogRow } from '../data';
import { TaskAskCard } from '../parts/TaskAskCard';
import { taskWaitKey } from '../waits';
import { BOT_NODE, type BotMapData, type Held, type MapTask } from './read';

export interface BotMapProps {
  map: BotMapData;
  /** The Bot's messages as read, for a form that needs their times. */
  rows: readonly LogRow[] | undefined;
  /** Opens the Bot's Messages. */
  onBot: () => void;
  /** Opens a task's chat here; its address for a new tab. */
  onTask: (id: string) => void;
  hrefOf: (task: MapTask) => string;
  /** The Bot's own request, answered in place; null for none. */
  ownCard: ReactNode;
  /** The Bot's computer and realm, where the tasks' chats are. */
  home: BotHome | null;
  /** Shown from an old read, or offline: nothing is answered. */
  readOnly: boolean;
  allowAll?: (() => void) | undefined;
  /** The list is to be read again: a request was answered. */
  onRefresh: () => void;
  /** An answer was written for a question that had already taken another one: it is kept for the person. */
  onNotUsed: (key: string, view: GateView, answer: Answer) => void;
  /** The finished tasks: how many (undefined: not known), and the way to them. */
  finished: { count: number | undefined; onShow: () => void };
  /** Writes to a task; undefined while it can't. */
  onMessage?: ((id: string) => void) | undefined;
}

const nothing = (): void => {};

/** The card of the request held now. Draw one at a time: a task's card holds its chat open. */
export function AnswerHere({ held, p }: { held: Held; p: BotMapProps }) {
  if (held.at === BOT_NODE) return <>{p.ownCard}</>;
  const task = p.map.tasks.find((x) => x.id === held.at);
  const ask = task?.task.asks?.find((a) => a.id === held.ask);
  if (!task || !ask) return null;
  return (
    <TaskAskCard
      key={`${task.id}:${ask.id}`} task={task.task} ask={ask} botName={p.map.bot.name} after home={p.home} readOnly={p.readOnly} allowAll={p.allowAll}
      onOpen={() => p.onTask(task.id)} onGone={p.onRefresh} onReady={nothing} onShows={nothing} asked={0}
      onNotUsed={(view, answer) => p.onNotUsed(taskWaitKey(task.id, ask.id), view, answer)}
    />
  );
}
