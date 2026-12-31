// agent.ts: an agent's conversation (kit/agent/source.ts) as the one chat shape. Pure: it reads the source's snapshot and its `can`, and
// what the host knows besides. The source, its engine and every guard stay as they are; this file never sends.
import type { Action, Capability } from '../agent/capability';
import type { RateLimitReading } from '../agent/rateLimit';
import type { ConversationSource, ConvSnapshot, ConvBlock } from '../agent/source';
import { turnPhase } from '../agent/turnPhase';
import { stoppedTurn } from './stopped.pure';
import { MAY, type Chat,type ChatAbility, type ChatCan, type ChatDo, type ChatDoing, type ChatHelper, type ChatModel, type ChatPlace, type ChatQueued, type ChatState, type ChatWho, type May, type TalkItem } from './shape';

/** Which of the source's actions stands behind an ability. The abilities missing here are the page's to say (AgentInput `page`). */
const ACTION: Readonly<Partial<Record<ChatAbility, Action>>> = {
  send: 'send', queue: 'followUp', steer: 'interruptSend', takeBack: 'withdraw', retry: 'retry', attach: 'attachImages', stop: 'stopTurn',
  switchModel: 'setModel', thinking: 'setEffort', helpers: 'setHelpers', permissions: 'setYolo', askFirst: 'setApproval', review: 'setAutoReview', verbosity: 'setVerbosity',
  rename: 'rename', close: 'close', remove: 'delete', compact: 'compact', fork: 'fork', trim: 'trim',
};
/** These reasons mean "this chat has no such thing", so nothing is drawn; every other reason is said. */
const HAS_NONE: ReadonlySet<string> = new Set(['unsupported', 'bot', 'read_only']);
/** These only say that the moment is another one's (nothing runs to stop; a turn runs, so a message is queued): nothing to explain. */
const NOT_NOW: ReadonlySet<string> = new Set(['no_turn', 'turn_running']);

export function agentCan(can: (a: Action) => Capability, why: (c: Capability) => string, page: ChatCan = {}): ChatCan {
  const out: Partial<Record<ChatAbility, May>> = {};
  for (const [ability, action] of Object.entries(ACTION) as [ChatAbility, Action][]) {
    const c = can(action);
    if (c.ok) out[ability] = MAY;
    else if (!HAS_NONE.has(c.reason)) out[ability] = { ok: false, why: NOT_NOW.has(c.reason) ? '' : why(c) };
  }
  // No rule of the source's stands behind these: every agent chat has them (CAN.md). What the page says wins: it knows the chat's plan,
  // its folder (`folder`, `changes`, `branch`, `mention`) and what the installed agent offers.
  return { ...out, slash: MAY, allowSession: MAY, usage: MAY, export: MAY, ...page };
}

const isQueued = (b: ConvBlock): b is Extract<ConvBlock, { k: 'user' }> => b.k === 'user' && b.queued === true;

export function agentTalk(blocks: readonly ConvBlock[]): { talk: TalkItem[]; queue: ChatQueued[] } {
  const talk: TalkItem[] = [], queue: ChatQueued[] = [];
  for (const b of blocks) {
    if (!isQueued(b)) { talk.push(b); continue; }
    queue.push({ key: b.key, text: b.text, ...(b.files ? { files: b.files } : {}), ...(b.note ? { note: b.note } : {}), ...(b.req ? { req: b.req } : {}), ...(b.actions ? { actions: b.actions } : {}) });
  }
  return { talk, queue };
}

/** What the last run says about its failure ('' when it says only that it failed); undefined when it did not fail, or when the person
 *  wrote after it. The same reading as the note at the message box (stopped.pure), so head and note never disagree. */
export function failedWhy(blocks: readonly ConvBlock[]): string | undefined {
  const stopped = stoppedTurn({ blocks });
  if (stopped) return stopped.why;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i] as ConvBlock;
    if (b.k === 'user') { if (b.queued) continue; return undefined; }
    if (b.k === 'reply' && b.final) return undefined;
    if (b.k === 'line' && b.end) return b.end.state === 'failed' ? b.text : undefined;
  }
  return undefined;
}

export function agentState(s: ConvSnapshot, paused = false): ChatState {
  if (s.computer && s.computer.k !== 'unreachable') return 'off';
  if (s.facts.reach !== 'ok') return 'unreachable';
  if (s.facts.state === 'loading') return 'loading';
  if (s.facts.state === 'closed' || s.facts.state === 'gone') return 'closed';
  if (s.gates.length > 0) return 'needs';
  if (s.facts.turn) return 'working';
  // A used-up limit is no failure of the chat: the box says it, with its time and the way on (StateNote `limit`).
  if (failedWhy(s.blocks) !== undefined && !stoppedTurn(s)?.limit) return 'failed';
  return paused || s.facts.daemonPaused ? 'paused' : 'idle';
}

export function agentDoing(s: ConvSnapshot, o: { stopping?: boolean; since?: number; words?: (doing: 'compacting' | 'thinking') => string } = {}): ChatDoing | null {
  const p = turnPhase(s, o.stopping ? { stopping: true } : {});
  const since = o.since === undefined ? {} : { since: o.since };
  switch (p.k) {
    case 'idle': return null;
    case 'catching_up': return { phase: 'catchingUp' };
    case 'working': {
      const now = p.on ?? (p.step ? p.step.purpose ?? [p.step.verb, p.step.summary].filter(Boolean).join(' ') : p.doing ? o.words?.(p.doing) : undefined);
      return { phase: p.writing ? 'writing' : 'working', ...(now ? { now } : {}), ...since };
    }
    default: return { phase: p.k, ...since };
  }
}

export interface AgentInput {
  readonly key: string;
  readonly source: ConversationSource;
  readonly snapshot: ConvSnapshot;
  readonly who: ChatWho;
  readonly model: ChatModel;
  /** kit/agent/why.ts `useWhy()`. */
  readonly why: (c: Capability) => string;
  readonly untitled: string;
  /** What the page knows of the chat's abilities: folder, changes, branch, files, schedule, share, pause ... */
  readonly page?: ChatCan;
  readonly place?: Partial<ChatPlace>;
  readonly helpers?: readonly ChatHelper[];
  readonly limit?: RateLimitReading | null;
  readonly paused?: boolean;
  /** Why it is off, paused or out of reach, in the page's words. A failed run says its own. */
  readonly stateWhy?: string;
  readonly stopping?: boolean;
  readonly since?: number;
  readonly words?: (doing: 'compacting' | 'thinking') => string;
  readonly do: ChatDo;
}

export function agentChat(i: AgentInput): Chat {
  const s = i.snapshot, m = s.meta;
  const { talk, queue } = agentTalk(s.blocks);
  const state = agentState(s, i.paused === true);
  const stateWhy = state === 'failed' ? failedWhy(s.blocks) : i.stateWhy;
  return {
    kind: 'agent', key: i.key, who: i.who, model: i.model,
    place: {
      computer: m?.computer ?? '', ...(m?.computerState ? { computerState: m.computerState } : {}), ...(m?.realm ? { realm: m.realm } : {}), ...(m?.folder ? { folder: m.folder } : {}),
      ...i.place,
    },
    can: agentCan((a) => i.source.can(a), i.why, i.page),
    state, ...(stateWhy ? { stateWhy } : {}),
    title: s.title ?? i.untitled,
    talk, queue, asks: s.gates,
    doing: agentDoing(s, { ...(i.stopping ? { stopping: true } : {}), ...(i.since === undefined ? {} : { since: i.since }), ...(i.words ? { words: i.words } : {}) }),
    helpers: i.helpers ?? [], edits: s.edits ?? [], ...(s.editsMore ? { editsMore: s.editsMore } : {}), limit: i.limit ?? null, do: i.do,
  };
}
