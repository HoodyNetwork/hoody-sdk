// What the record of a designer chat (GET /sessions/{id}/transcript) says to the panel: how many wishes went out, which
// designs the last one brought, and what the agent wrote. The designs themselves are read by agentDrafts.ts; nothing of
// its rules is repeated here.
//
// Pure: a value in, a value out.
import { scanBounded } from '../json';
import { isObj } from '../v3/short';
import type { Json } from '../v3/walk';
import { draftsOf, wishOf, type DraftOfSession } from './agentDrafts';

export interface Talk {
  /** The highest turn number a data line carries; 0 without one. The next turn counts on from it, also after a reload. */
  turn: number;
  /** The person's messages, with and without a data line. */
  asks: number;
  /** The last of them, without its data line. */
  wish: string;
  /** The designs made since the last data line, by number, and those of them the last message brought. */
  drafts: DraftOfSession[];
  fresh: DraftOfSession[];
  /** The record ends with the agent's own words: its turn is written down whole. */
  answered: boolean;
  /** Those words, without the lines meant for programs. */
  said: string;
  /** An accepted design could not be laid on what is there (agentDrafts.ts). */
  gap: boolean;
}

type Block = Record<string, unknown>;
interface Message { role: unknown; blocks: Block[] }

const SAID_MAX = 1500;
const DATA = /^HUB \{/;
/** Lines for programs: the agent's data line, and the result line of `hoody hub theme new`. */
const FOR_PROGRAMS = /^\s*(HUB|RESULT)\b/;

const texts = (m: Message): string[] => m.blocks.filter((b) => b.kind === 'text' && typeof b.text === 'string' && b.text.trim() !== '').map((b) => b.text as string);
/** A message a person wrote: a tool's answer is a user message too. */
const asked = (m: Message): boolean => m.role === 'user' && !m.blocks.some((b) => b.kind === 'tool_result') && texts(m).length > 0;

function dataOf(text: string): Record<string, Json> | null {
  if (!DATA.test(text)) return null;
  const r = scanBounded(text.slice(4).split('\n', 1)[0]!, 'v3-kept');
  return r.ok && isObj(r.value) ? r.value : null;
}

/** What the agent wrote, for a person: no line that is meant for a program, and not without end. */
export function plainWords(text: string): string {
  const out = text.split('\n').filter((l) => !FOR_PROGRAMS.test(l)).join('\n').trim();
  return out.length > SAID_MAX ? `${out.slice(0, SAID_MAX).trimEnd()}…` : out;
}

/** The record as the panel needs it, or null when it is no whole record. */
export function talkOf(record: unknown): Talk | null {
  const now = draftsOf(record);
  if (!now) return null;
  const messages = (record as { messages: { role: unknown; blocks: unknown[] }[] }).messages
    .map((m): Message => ({ role: m.role, blocks: m.blocks.filter((b): b is Block => typeof b === 'object' && b !== null) }));
  const from = messages.findLastIndex(asked);
  const lines = messages.filter((m) => m.role === 'user').flatMap(texts).map(dataOf).filter((d) => d !== null);
  const before = draftsOf({ messages: messages.slice(0, from + 1) })?.drafts ?? [];
  const same = (d: DraftOfSession): boolean => before.some((b) => JSON.stringify(b) === JSON.stringify(d));
  const after = messages.slice(from + 1);
  const last = after.at(-1);
  const words = after.findLast((m) => m.role === 'assistant' && texts(m).length > 0);
  return {
    turn: Math.max(0, ...lines.map((d) => (typeof d.turn === 'number' && Number.isInteger(d.turn) ? d.turn : 0))),
    asks: messages.filter(asked).length,
    wish: from < 0 ? '' : wishOf(texts(messages[from]!).join('\n')),
    drafts: now.drafts,
    fresh: now.drafts.filter((d) => !same(d)),
    answered: last?.role === 'assistant' && texts(last).length > 0 && !last.blocks.some((b) => b.kind === 'tool_use'),
    said: words ? plainWords(texts(words).join('\n')) : '',
    gap: now.gap,
  };
}
