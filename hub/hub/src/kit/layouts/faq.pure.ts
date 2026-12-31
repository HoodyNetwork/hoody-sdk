// The pure part of the FAQ (Faq.tsx and its terminal sibling share it): which hash names the questions, the items'
// rules (non-empty, unique ids), their groups, and an answer's blocks and bold words.
import type { FaqItem, FaqSpec } from './Faq';

/** Use the same ordered subset for rendering, search and anchor resolution. */
export function selectFaq(faq?: FaqSpec, select?: (ids: readonly string[]) => readonly string[]): FaqSpec | undefined {
  if (!faq || !select) return faq;
  const byId = new Map(faq.items.map(item => [item.id, item]));
  const items = select([...byId.keys()]).flatMap(id => byId.get(id) ?? []);
  return items.length ? { ...faq, items } : undefined;
}

/** The questions a spec shows: all of them, or those of the screen it names. */
export function itemsOf({ items, on, answers = {} }: FaqSpec): readonly FaqItem[] {
  return items.filter((i) => on === undefined || i.on === on).map((i) => (answers[i.id] ? { ...i, a: answers[i.id]! } : i));
}

export type Target = { kind: 'item'; id: string } | { kind: 'section' };

/** `faq-<id>` names an item, `faq` the section; any other hash is not ours. */
export function targetOf(hash: string): Target | null {
  if (hash === 'faq') return { kind: 'section' };
  return hash.startsWith('faq-') && hash.length > 4 ? { kind: 'item', id: hash.slice(4) } : null;
}

/** Whether a location hash targets the questions, the section or one item. */
export const isFaqHash = (hash: string): boolean => targetOf(hash) !== null;

export function validate(items: readonly FaqItem[]): void {
  if (items.length === 0) throw new Error('Faq: `items` is empty. A page without explanations passes no `faq` (an empty FAQ is refused).');
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) throw new Error(`Faq: duplicate item id "${id}"; the anchor #faq-${id} must be unique on the page.`);
    seen.add(id);
  }
}

const plainWords = (text: string): string => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

/** The items whose question, answer or heading has every typed word (accents and case aside), those that have them in the
 *  question first. Nothing typed: all of them. */
export function findItems(items: readonly FaqItem[], query: string): readonly FaqItem[] {
  const words = plainWords(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  const has = (text: string) => { const plain = plainWords(text); return words.every((w) => plain.includes(w)); };
  const inQuestion = items.filter((i) => has(i.q));
  return [...inQuestion, ...items.filter((i) => !inQuestion.includes(i) && has(`${i.group ?? ''} ${i.q} ${i.a}`))];
}

/** Questions under one small heading; without a title they stand under none. */
export interface FaqGroup {
  title?: string;
  items: FaqItem[];
}

/** The questions by their heading (FaqItem.group), each heading where its first question stands; those without one first. */
export function groupsOf(items: readonly FaqItem[]): FaqGroup[] {
  const bare: FaqGroup = { items: [] };
  const byTitle = new Map<string, FaqGroup>();
  for (const item of items) {
    if (!item.group) {
      bare.items.push(item);
      continue;
    }
    const group = byTitle.get(item.group);
    if (group) group.items.push(item);
    else byTitle.set(item.group, { title: item.group, items: [item] });
  }
  return [...(bare.items.length > 0 ? [bare] : []), ...byTitle.values()];
}

// ── Answer ────────────────────────────────────────────────────────────────────────────

export type AnswerBlock = { kind: 'p'; text: string } | { kind: 'ul' | 'ol'; items: string[] };

const BULLET = /^- +/;
const STEP = /^[0-9]{1,2}\. +/;

/** The blocks of an answer: split at blank lines; a block is a list or steps only when every line of it is marked, else a
 *  paragraph (its lines joined by a space). Markers are dropped: the list draws its own. */
export function answerBlocks(a: string): AnswerBlock[] {
  const out: AnswerBlock[] = [];
  for (const raw of a.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/)) {
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const mark = lines.every((l) => BULLET.test(l)) ? BULLET : lines.every((l) => STEP.test(l)) ? STEP : null;
    if (mark) out.push({ kind: mark === BULLET ? 'ul' : 'ol', items: lines.map((l) => l.replace(mark, '')) });
    else out.push({ kind: 'p', text: lines.join(' ') });
  }
  return out;
}

export interface AnswerRun {
  text: string;
  bold: boolean;
  /** Marked as with a marker pen; bold where there is no such pen (the terminal). */
  mark?: true;
}

/** `**words**` in a block's text is bold, `==words==` marked. The signs touch the words on both sides; any other is text. A mark
 *  never starts or ends inside a word (`a==1, b==2` is code) and may hold a single equals sign (`==KEY=value==`). Japanese and
 *  Chinese put no space between words: a mark that ends with one of their signs may touch the next word (`==はい。==Hoody`). */
const BOLD = /\*\*([^\s*]|[^\s*][^*]*[^\s*])\*\*|(?<![\w=])==([^\s=](?:(?:[^=]|=(?!=))*[^\s=])?)==(?:(?![\w=])|(?<=[\u3000-\u9fff\uff00-\uffef]==)(?!=))/g;

export function boldRuns(text: string): AnswerRun[] {
  const out: AnswerRun[] = [];
  let at = 0;
  for (const m of text.matchAll(BOLD)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), bold: false });
    out.push(m[1] === undefined ? { text: m[2]!, bold: true, mark: true } : { text: m[1], bold: true });
    at = m.index + m[0].length;
  }
  if (at < text.length || out.length === 0) out.push({ text: text.slice(at), bold: false });
  return out;
}
