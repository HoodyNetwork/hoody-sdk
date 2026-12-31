// Bun (terminal): the Vault list keeps what its columns say on a common terminal. At 80x24 the list has the page's whole
// width and is a table: Encrypted and Kind are sized to their words (size 'fit'), not 150 px each, so only Size, the
// lowest priority, gives way. At 120x40 the list stands beside "Who can open it" and is drawn as rows of two lines: the
// name and Encrypted, then Kind, Size and Updated under them. Every entry says all five there, whole.
import { afterEach, expect, test } from 'bun:test';
import { formatBinaryBytes } from '@kit';
import { utf8Bytes } from '@core';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import { sdkVectors } from './crypto.vectors';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const headRow = (frame: string): string => frame.split('\n').find((l) => l.includes(strings['col.name'])) ?? '';

const PLAIN = `· ${strings['lock.no']}`;
const LOCKED = `✓ ${strings['lock.yes']}`;
/** The sample's entries in the realm shown (fixtures.ts DEFAULT): the state each must say and the size of its value. */
const ENTRIES = [
  { name: 'db-password', state: LOCKED, size: formatBinaryBytes(utf8Bytes(sdkVectors[0]!.envelope)) },
  { name: 'deploy.notes', state: PLAIN, size: '44 B' },
  { name: 'github-token', state: PLAIN, size: '32 B' },
] as const;

/** The drawn lines of each list row that names the entry: the row's own box says which lines are its own. */
const rowsOf = (p: PageSession, frame: string, name: string): string[][] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  const flat = (ns: readonly SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...flat(n.children)]);
  const lines = frame.split('\n');
  return flat(semanticsOf({ root: r.root, stdin: r.stdin }))
    .filter((n) => n.role === 'row')
    .map((n) => lines.slice(n.box[1], n.box[1] + n.box[3]))
    .filter((own) => own.some((l) => l.includes(name)));
};

/** Every entry's row: its name and its state on one line, then its kind, its size and its last change, none of them cut. */
const expectWholeRows = (p: PageSession, frame: string): void => {
  for (const e of ENTRIES) {
    const rows = rowsOf(p, frame, e.name);
    expect(rows).toHaveLength(1);
    const [first = '', ...under] = rows[0]!;
    expect(first).toContain(e.name);
    expect(first).toContain(e.state);
    const facts = under.join('\n');
    expect(facts).toContain(`${strings['kind.own']} · ${e.size} · `);
    expect(facts.slice(facts.indexOf(e.size))).toMatch(/ · \d+ (?:day|week|month|year)s? ago/);
  }
};

test('120x40: Name, Encrypted, Kind, Size and Updated all show', async () => {
  s = await renderPage({ page: 'vault', cols: 120, rows: 40, path: '/vault' });
  expectWholeRows(s, await s.settle());
  expect(s.failures).toEqual([]);
}, 120_000);

test('80x24: Kind stays; only Size gives way', async () => {
  s = await renderPage({ page: 'vault', cols: 80, rows: 24, path: '/vault' });
  const head = headRow(await s.settle());
  for (const k of ['col.name', 'col.lock', 'col.kind', 'col.updated'] as const) expect(head).toContain(strings[k]);
  expect(head).not.toContain(strings['col.size']);
  expect(s.failures).toEqual([]);
}, 120_000);

// The state fits its longest word as the terminal pill draws it (its mark, a space, the words): a plain entry reads
// "· Not marked" whole, never cut to "· Not…", at both common sizes, with the rest of what the list says kept.
for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: every state word in Encrypted shows whole`, async () => {
    s = await renderPage({ page: 'vault', cols, rows, path: '/vault' });
    const frame = await s.settle();
    expect(frame).toContain(PLAIN);
    expect(frame).toContain(LOCKED);
    expect(frame).not.toMatch(/· Not…/);
    if (cols === 120) expectWholeRows(s, frame);
    else {
      const head = headRow(frame);
      for (const k of ['col.name', 'col.lock', 'col.kind', 'col.updated'] as const) expect(head).toContain(strings[k]);
    }
  }, 120_000);
}
