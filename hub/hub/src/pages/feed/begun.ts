// A new Feed that is begun: the answers of its three questions, from the first tap until the Feed is made (parts/Begin.tsx) or
// thrown away. They lie in the Hub's encrypted storage (keep.ts), so leaving costs nothing: one goes on at the same question,
// on the Bot's page or on the Feed's, after a reload and in another browser tab. Pure.
import type { Choice } from './story';
import type { Topic } from './topics';

/** One answer: its words, and the thing it named when it was one of those offered. */
export interface Said { text: string; own: boolean; choice: Choice | null }

/** The answers of a new Feed, and the Bot it is begun for ('' for none). */
export interface Begun { bot: string; said: readonly Said[] }

/** How many questions a new Feed has. */
export const STEPS = 3;

const has = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isText = (v: unknown): v is string => typeof v === 'string';

function topicOf(v: unknown): Topic | null {
  if (!has(v) || !isText(v.name)) return null;
  if (v.kind === 'folder' && isText(v.path)) return { kind: 'folder', name: v.name, path: v.path, at: typeof v.at === 'number' ? v.at : null };
  return v.kind === 'chat' && typeof v.at === 'number' ? { kind: 'chat', name: v.name, at: v.at } : null;
}

/** Reads what was stored. Where one answer is not whole, none counts: the questions after it rest on it. */
export function saidOf(raw: readonly unknown[]): Said[] | null {
  const stored = raw.slice(0, STEPS);
  const said = stored.flatMap((v): Said[] => {
    if (!has(v) || !isText(v.text) || v.text === '') return [];
    if (v.choice === null) return [{ text: v.text, own: true, choice: null }];
    const { choice: c } = v;
    if (!has(c) || !isText(c.id) || !isText(c.text)) return [];
    // Older versions offered addresses and Bots. Their words still count, but they no longer add a Bot to the Feed.
    if (has(c.topic) && (c.topic.kind === 'address' || c.topic.kind === 'bot')) return [{ text: v.text, own: true, choice: null }];
    const topic = topicOf(c.topic);
    return [{ text: v.text, own: false, choice: { id: c.id, text: c.text, sub: isText(c.sub) ? c.sub : '', ...(topic ? { topic } : {}) } }];
  });
  return said.length > 0 && said.length === stored.length ? said : null;
}
