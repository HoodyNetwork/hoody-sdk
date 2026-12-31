// Talk: the reading column of the one chat, for a Bot and for an agent. It is the kit's one conversation view (kit/agent/SessionView): its
// scrolling, its place for a waiting request, its retry and its working line are the same for both. An agent's chat reads its live
// source; a Bot's has none that holds its messages, so its `Chat` is handed to the view as a read-only source, and what only the host
// can draw (who wrote, a task's report, the Bot's guarded approval) goes in by kit/agent/talkParts.ts. Nothing here sends or decides.
import { useMemo, type ReactNode } from 'react';
import type { CapFacts } from '../agent/capability';
import { can as capOf } from '../agent/capability';
import { SessionView, type SessionViewProps } from '../agent/SessionView';
import type { ConvActivity, ConversationSource, ConvBlock, ConvMeta, ConvSnapshot, GateEntry } from '../agent/source';
import { TalkPartsContext, type TalkParts } from '../agent/talkParts';
import { useSizeClass, type SizeClass } from '../agent/useSizeClass';
import { TaskRow } from './TaskRow';
import s from './chat.module.css';
import type { Chat, ChatDoing, TalkItem } from './shape';

const PHASE: Readonly<Record<Exclude<ChatDoing['phase'], 'writing'>, ConvActivity['phase']>> = {
  sending: 'sending', working: 'working', waiting: 'waiting', stopping: 'stopping', reconnecting: 'reconnecting', catchingUp: 'catching_up', lost: 'lost',
};

/** A task or a host's card stands in the list as a plain line (its title is what an export or a screen reader finds); `node` draws it. */
const blockOf = (i: TalkItem): ConvBlock => i.k === 'task' ? { k: 'line', key: i.key, text: i.title, tone: 'info' } : i.k === 'card' ? { k: 'line', key: i.key, text: '', tone: 'info' } : i;

const STATUS: Readonly<Record<Chat['state'], ConvMeta['status']>> = {
  loading: 'loading', idle: 'idle', working: 'running', needs: 'needs', failed: 'idle', paused: 'paused', closed: 'closed', off: 'idle', unreachable: 'unreachable',
};

/** Where it runs and how it stands, as the narrow head and the results of a turn read it. */
export function metaOf(chat: Pick<Chat, 'kind' | 'who' | 'place' | 'state'>): ConvMeta {
  const { place, who } = chat;
  return {
    computer: place.computer, realm: place.realm ?? '', status: STATUS[chat.state], ...(chat.kind === 'bot' ? { botName: who.name } : { agent: who.name }),
    ...(place.folder ? { folder: place.folder } : {}), ...(place.computerState ? { computerState: place.computerState } : {}),
  };
}

/** The chat as the view's snapshot. Read-only by its facts: no row offers an action the source could not take. */
export function snapshotOf(chat: Pick<Chat, 'kind' | 'who' | 'place' | 'state' | 'title' | 'talk' | 'asks' | 'queue' | 'doing' | 'edits' | 'editsMore'>): ConvSnapshot {
  const d = chat.doing, turn = d !== null && d.phase !== 'sending' && d.phase !== 'catchingUp' && d.phase !== 'lost';
  const facts: CapFacts = {
    mode: 'read', backend: 'bot', reach: chat.state === 'unreachable' || chat.state === 'off' ? 'unreachable' : 'ok',
    state: chat.state === 'loading' ? 'loading' : chat.state === 'closed' ? 'closed' : turn ? 'running' : 'idle',
    daemonPaused: false, approval: 'unknown', firstTurnStarted: chat.talk.length > 0, turn, gate: chat.asks[0]?.gate.kind ?? 'none', gateBlocked: false, decisionPending: false,
    queued: chat.queue.length > 0, children: false, shells: false, unsettledSends: 0, prereq: { journal: false, recovery: false, attachment: false, approver: 'notNeeded' },
  };
  return {
    facts, title: chat.title, gates: chat.asks, edits: [...chat.edits], ...(chat.editsMore ? { editsMore: chat.editsMore } : {}), meta: metaOf(chat),
    blocks: [...chat.talk.map(blockOf), ...chat.queue.map((q): ConvBlock => ({ k: 'user', key: q.key, text: q.text, at: 0, queued: true, ...(q.files ? { files: q.files } : {}), ...(q.note ? { note: q.note } : {}) }))],
    // (words being written show themselves: the column says so from the streaming answer)
    ...(d && d.phase !== 'writing' && chat.asks.length === 0 ? { activity: { phase: PHASE[d.phase], ...(d.now ? { step: { verb: d.now } } : {}) } } : {}),
  };
}

const never = () => () => undefined;

/** A read-only source over one chat. */
function sourceOver(chat: Chat): ConversationSource {
  const snap = snapshotOf(chat);
  return { kind: 'bot', ref: { bot: chat.key }, snapshot: () => snap, subscribe: never, watch: () => undefined, can: (a) => capOf(a, snap.facts) };
}

export interface TalkProps extends Omit<SessionViewProps, 'source' | 'botName' | 'size'> {
  chat: Chat;
  /** Absent: its own width decides (a page, a side panel, a tile). */
  size?: SizeClass;
  /** An agent's live source. Without it the talk shows `chat` alone and takes no decision by itself. */
  source?: ConversationSource;
  /** A Bot's guarded card for a request (pages/bots GateCard). An agent's requests are answered through its source. */
  gate?: (g: GateEntry) => ReactNode;
}

export function Talk({ chat, source, gate, size, ...view }: TalkProps) {
  const own = useMemo(() => sourceOver(chat), [chat]);
  const parts = useMemo<TalkParts>(() => {
    const by = new Map(chat.talk.flatMap((i) => (i.k === 'user' && i.from ? [[i.key, i.from] as const] : [])));
    const nodes = new Map<string, ReactNode>();
    for (const i of chat.talk) {
      if (i.k === 'task') nodes.set(i.key, <TaskRow task={i} />);
      else if (i.k === 'card') nodes.set(i.key, i.node);
    }
    return {
      ...(chat.kind === 'bot' ? { answerer: { name: chat.who.name, bot: true } } : {}),
      by: (key) => by.get(key), node: (key) => nodes.get(key), ...(gate ? { gate } : {}),
    };
  }, [chat, gate]);
  const [ref, measured] = useSizeClass<HTMLDivElement>('m');
  return (
    <div ref={ref} className={s.talk} data-chat-talk="">
      <TalkPartsContext.Provider value={parts}><SessionView {...view} size={size ?? measured} source={source ?? own} /></TalkPartsContext.Provider>
    </div>
  );
}
