// What the Hub had when its rule tests were last read as a whole (asof.json). The record is where the pages stood, not an approval:
// its places are not repaired. From there on a rule judges what is new:
//   - a file with more hits than the record says, or a file it does not name, fails, with every hit of that file;
//   - a hit on another line, or fewer of them, passes. The record never rises: repair the new place, or give it a row with its
//     reason in the rule's own list.
// The count tables beside it (*.allow.json) start from the same state.
// asof.json: test name -> what the hit says without its line numbers -> how many. Test-only.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';

type Record_ = Readonly<Record<string, Readonly<Record<string, number>>>>;
let read: Record_ | undefined;
const record = (): Record_ => (read ??= JSON.parse(readFileSync(path.join(import.meta.dirname, 'asof.json'), 'utf8')) as Record_);

/** One line of a rule's list: what it is about, and how many hits it stands for. */
export function readHit(hit: string): { key: string; n: number } {
  const line = (hit.split('\n')[0] ?? '').trim();
  // `rule  file  scope: 12 hit(s), row allows 11` and `file: 4 (allowed 3)`
  const counted = /^(.*?): (\d+)(?: hit\(s\)| \(allowed )/.exec(line);
  if (counted) return { key: counted[1] ?? '', n: Number(counted[2]) };
  // `file:12,13 (allowed 0)`
  const lines = /^(\S+?):(\d+(?:,\d+)*) \(allowed /.exec(line);
  if (lines) return { key: lines[1] ?? '', n: (lines[2] ?? '').split(',').length };
  return { key: line.replace(/(\.\w+):\d+[a-z]?\b/g, '$1').replace(/ ?\(lines? [\d, ]+\)/g, ''), n: 1 };
}

/** The hits that are not in the record of the test that asks. */
export function beyond(hits: readonly string[], rows: Readonly<Record<string, number>> = record()[testName()] ?? {}): string[] {
  const now = new Map<string, { n: number; hits: string[] }>();
  for (const hit of hits) {
    const { key, n } = readHit(hit);
    const was = now.get(key) ?? { n: 0, hits: [] };
    now.set(key, { n: was.n + n, hits: [...was.hits, hit] });
  }
  return [...now].flatMap(([key, { n, hits: of }]) => (n > (Object.hasOwn(rows, key) ? rows[key] ?? 0 : 0) ? of : []));
}

const testName = (): string => expect.getState().currentTestName ?? '';
