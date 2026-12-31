// The messages to a Bot that did not go, per draft (sayDrafts useDraftKey): another tab of the Bot, another page and a reload of this tab
// keep them, as they keep the words in the box (core/words.ts). None is sent again by itself. Gone with the account.
import { capture, keepsChanges, onBump, words as stored } from '@core';

const kept = new Map<string, readonly unknown[]>();
/** The drafts whose messages of before a reload were looked for: once each, from then on those here count. */
const looked = new Set<string>();
onBump((reason) => { if (!keepsChanges(reason)) { kept.clear(); looked.clear(); } });

/** Whose they are, and where they stand; null: the Bot has no uid, so nothing tells it from a later one of its name. */
function rowOf(key: string): { who: string; place: string } | null {
  const at = key.indexOf('|');
  const bot = key.slice(at + 1);
  return at > 0 && bot.split('~').length === 2 ? { who: key.slice(0, at), place: `gone:${bot}` } : null;
}

/** Each as Say wrote it. Its number is a new one, below zero: Say counts from one again after a reload. */
function read(key: string): readonly unknown[] {
  const row = rowOf(key);
  const back = row && stored.wordsKept(row.who, row.place);
  if (!back) return [];
  try {
    const rows = JSON.parse(back.words) as unknown;
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((r: unknown, i) => {
      if (r === null || typeof r !== 'object') return [];
      // What is the same as `wire` was left out (keepNotGone).
      const wire = (r as Record<string, unknown>).wire;
      const m: Record<string, unknown> = { text: wire, words: wire, ...r };
      return m.state === 'failed' && ['text', 'words', 'wire', 'at'].every((f) => typeof m[f] === 'string') && typeof m.after === 'number' ? [{ ...m, id: -1 - i }] : [];
    });
  } catch { return []; }
}

export function notGoneOf<T>(key: string): readonly T[] {
  if (!looked.has(key)) {
    looked.add(key);
    const back = kept.has(key) ? [] : read(key);
    if (back.length > 0) kept.set(key, back);
  }
  return (kept.get(key) ?? []) as readonly T[];
}
export function keepNotGone(key: string, rows: readonly unknown[]): void {
  looked.add(key);
  if (rows.length > 0) kept.set(key, rows); else kept.delete(key);
  const row = rowOf(key);
  // An answer that comes after the sign-out writes nothing.
  if (!row || capture().account !== row.who) return;
  // No room for all: the oldest give way, and one that is too long by itself takes no other with it.
  let fits: readonly string[] = [];
  for (const r of [...rows].reverse()) {
    const more = [slim(r), ...fits];
    if (more.join(',').length + 2 <= stored.WORDS_MAX) fits = more;
  }
  stored.keepWords(row.who, row.place, fits.length > 0 ? `[${fits.join(',')}]` : '');
}
/** A message as it is stored: its text once, not three times. */
const slim = (r: unknown): string => {
  const m = r as { wire?: unknown; text?: unknown; words?: unknown };
  return JSON.stringify({ ...m, text: m.text === m.wire ? undefined : m.text, words: m.words === m.wire ? undefined : m.words });
};
