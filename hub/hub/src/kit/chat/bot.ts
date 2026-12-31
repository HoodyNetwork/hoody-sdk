// bot.ts: a Bot's conversation as the one chat shape. The kit imports no page, so the types below name only the members it reads: the
// Bots page's own LogRow, BotRow, BotView and Delegate fit them as they are. Words the page writes itself (a runtime row's sentence,
// the door a message came through) come in as functions. Pure: nothing here reads or sends.
import type { FileView, GateEntry } from '../agent/source';
import { MAY, type Chat, type ChatAbility, type ChatCan, type ChatDo, type ChatDoing, type ChatFrom, type ChatHelper, type ChatModel, type ChatPlace, type ChatProvider, type ChatQueued, type ChatState, type ChatWho, type May, type TalkItem } from './shape';

/** A row of the Bot's log (pages/bots/data.ts LogRow). */
export interface BotLogRow {
  readonly seq: number;
  readonly kind: 'user' | 'bot' | 'note' | 'report' | 'gone' | 'provider' | 'error' | 'stop' | 'compaction' | 'channel' | 'fileUnknown';
  readonly text: string;
  readonly at: string;
  readonly delegateTitle: string | null;
  readonly voice?: { readonly durationMs: number } | null;
}
/** A task of the Bot: a helper or an agent it controls (pages/bots/data.ts Delegate). */
export interface BotTask {
  readonly sessionId: string;
  readonly title: string;
  readonly state: 'working' | 'waiting' | 'idle' | 'stopping' | 'closed';
  readonly model: string;
  readonly backend?: 'llm' | 'acp';
  readonly delegatedAgent?: string;
  readonly now?: { readonly since: string };
}

/** The page's own words and links for a row or a task. Text comes back cleaned, with keys hidden (logic.ts messageText). */
export interface BotWords<R extends BotLogRow, K extends BotTask> {
  text(row: R): string;
  /** Who wrote it and through which door; null: the reader, here in the Hub. */
  from(row: R): ChatFrom | null;
  files?(row: R): readonly FileView[] | undefined;
  /** A runtime row's sentence, or null when it is not to be shown. */
  line(row: R): { text: string; tone: 'muted' | 'bad' | 'info' } | null;
  /** A card in the row's place (a plan's sign-in, a Feed it made). */
  card?(row: R): TalkItem | null;
  taskNow?(task: K): string | undefined;
  taskHref?(task: K): string | undefined;
  reportHref?(row: R): string | undefined;
}

/** Whose AI a model spec or a delegated agent is. */
export function providerOf(spec: string, agent = ''): ChatProvider {
  const s = `${agent} ${spec}`.trim().toLowerCase();
  if (/claude|anthropic/.test(s)) return 'claude';
  if (/antigravity|gemini|google/.test(s)) return 'google';
  if (/codex|openai|gpt/.test(s)) return 'openai';
  return s === '' || s.includes('hoody') ? 'hoody' : 'other';
}

const when = (iso: string): number | null => { const t = Date.parse(iso); return Number.isFinite(t) ? t : null; };

export function botTalk<R extends BotLogRow, K extends BotTask>(rows: readonly R[], w: BotWords<R, K>, tail?: { key: string; text: string; writing: boolean } | null): TalkItem[] {
  const out: TalkItem[] = [];
  for (const r of rows) {
    const key = `row${r.seq}`, at = when(r.at);
    const card = w.card?.(r);
    if (card) { out.push(card); continue; }
    if (r.kind === 'user') {
      const from = w.from(r), files = w.files?.(r);
      out.push({ k: 'user', key, text: w.text(r), at: at ?? 0, ...(from ? { from } : {}), ...(files?.length ? { files } : {}), ...(r.voice ? { spoken: { seconds: Math.round(r.voice.durationMs / 1000) } } : {}) });
    } else if (r.kind === 'bot') {
      const made = w.files?.(r);
      out.push({ k: 'reply', key, text: w.text(r), streaming: false, final: true, cost: null, at, ...(made?.length ? { made } : {}) });
    } else if (r.kind === 'report') {
      const href = w.reportHref?.(r);
      out.push({ k: 'task', key, title: r.delegateTitle ?? '', state: 'done', report: w.text(r), ...(at === null ? {} : { at }), ...(href ? { href } : {}) });
    } else {
      const l = w.line(r);
      if (l) out.push({ k: 'line', key, text: l.text, tone: l.tone });
    }
  }
  // What it writes now stands at the end until its own row arrives (kit/agent/source.bot.ts tail).
  if (tail && tail.text) out.push({ k: 'reply', key: `tail:${tail.key}`, text: tail.text, streaming: tail.writing, final: !tail.writing, cost: null, at: null, ...(tail.writing ? { unfinished: true as const } : {}) });
  return out;
}

const HELPER: Readonly<Record<BotTask['state'], ChatHelper['state']>> = { working: 'working', stopping: 'working', waiting: 'waiting', idle: 'done', closed: 'done' };

export function botHelpers<R extends BotLogRow, K extends BotTask>(tasks: readonly K[], w: BotWords<R, K>): ChatHelper[] {
  return tasks.map((t) => {
    const now = w.taskNow?.(t), href = w.taskHref?.(t), since = t.now ? when(t.now.since) : null;
    // (an agent that names no program of its own is Claude Code: Delegate.delegatedAgent)
    const provider = t.backend === 'acp' ? providerOf('', t.delegatedAgent || 'claude') : providerOf(t.model);
    return { key: t.sessionId, name: t.title, provider, state: HELPER[t.state], ...(now ? { now } : {}), ...(since === null ? {} : { since }), ...(href ? { href } : {}) };
  });
}

/** What every Bot has (CAN.md). The page adds a reason where one is not possible now, and leaves out what this agent version lacks
 *  (`thinking` without `bot_effort`). A message may wait (`queue`) but cannot be taken back; fork, close and trim are not a Bot's. */
export const BOT_HAS: readonly ChatAbility[] = [
  'send', 'queue', 'attach', 'voice', 'stop', 'switchModel', 'thinking', 'helpers', 'permissions', 'folder', 'files', 'tasks', 'chatApps', 'publicLink', 'rename', 'remove', 'restart', 'archive',
];
/** `no`: abilities it has but not now, each with its sentence. `without`: what this one lacks (an older agent, no voice key). */
export function botCan(o: { no?: Readonly<Partial<Record<ChatAbility, string>>>; without?: readonly ChatAbility[]; page?: ChatCan } = {}): ChatCan {
  const out: Partial<Record<ChatAbility, May>> = {};
  for (const a of BOT_HAS) if (!o.without?.includes(a)) out[a] = o.no?.[a] === undefined ? MAY : { ok: false, why: o.no[a] };
  return { ...out, ...o.page };
}

export interface BotInput<R extends BotLogRow, K extends BotTask> {
  readonly key: string;
  readonly who: ChatWho;
  readonly model: ChatModel;
  readonly place: ChatPlace;
  readonly can: ChatCan;
  /** BotRow.status; `reach` when its computer does not answer. */
  readonly status: 'waiting' | 'working' | 'queued' | 'paused' | 'idle';
  readonly reach?: 'loading' | 'off' | 'unreachable';
  /** Why it is off, paused or out of reach, in the page's words. A failed run says its own. */
  readonly stateWhy?: string;
  readonly rows: readonly R[];
  readonly tail?: { key: string; text: string; writing: boolean } | null;
  readonly tasks?: readonly K[];
  /** Its own request, or a task's (BotPane `waiting`). */
  readonly asks?: readonly GateEntry[];
  /** The message the reader sent that it has not begun (Say SentNow, `queued`), and BotView.queued. */
  readonly waits?: ChatQueued | null;
  readonly queued?: number;
  /** The living line, in the page's words (activityState). */
  readonly doing: ChatDoing | null;
  readonly older?: Chat['older'];
  readonly words: BotWords<R, K>;
  readonly do: ChatDo;
}

const STATE: Readonly<Record<BotInput<BotLogRow, BotTask>['status'], ChatState>> = { waiting: 'needs', working: 'working', queued: 'working', paused: 'paused', idle: 'idle' };

/** The words of the row that says its last run failed; undefined when it did not, or when anybody wrote or it answered after it. A task's
 *  end or a chat app's note says nothing about the Bot's own run. */
export function botFailedWhy<R extends BotLogRow, K extends BotTask>(rows: readonly R[], w: BotWords<R, K>): string | undefined {
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i] as R;
    if (r.kind === 'error' || r.kind === 'provider') return w.line(r)?.text;
    if (r.kind === 'user' || r.kind === 'bot' || r.kind === 'stop') return undefined;
  }
  return undefined;
}

export function botChat<R extends BotLogRow, K extends BotTask>(i: BotInput<R, K>): Chat {
  const failed = i.reach === undefined && i.status === 'idle' ? botFailedWhy(i.rows, i.words) : undefined;
  const stateWhy = failed ?? i.stateWhy;
  return {
    kind: 'bot', key: i.key, who: i.who, model: i.model, place: i.place, can: i.can,
    state: i.reach ?? (failed === undefined ? STATE[i.status] : 'failed'), ...(stateWhy ? { stateWhy } : {}),
    title: i.who.name,
    talk: botTalk(i.rows, i.words, i.tail), asks: i.asks ?? [], queue: i.waits ? [i.waits] : [], ...(i.queued ? { queued: i.queued } : {}),
    doing: i.doing, helpers: botHelpers(i.tasks ?? [], i.words), edits: [], limit: null, ...(i.older ? { older: i.older } : {}), do: i.do,
  };
}
