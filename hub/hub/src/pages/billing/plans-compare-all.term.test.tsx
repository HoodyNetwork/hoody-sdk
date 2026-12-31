// Compare plans in a terminal keeps every plan and every row. The kit draws the table as list rows there: each row is
// its label, then every plan's value named by its plan. The values once stopped after the third plan (the list row's
// cap on meta fields), so Large and Bare metal showed in no row. The rows below the first 30 lines sit in the table's
// own scroll: the cursor reaches them.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { BARE_LIMITS } from './plans-compare-logic';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const TITLE = strings['plans.cmp.title'];
/** Every row the fixture's table has, top to bottom. */
const ROWS = [
  strings['col.price'], strings['buy.resComputers'],
  strings['plans.hardware'], strings['plans.cmp.cores'], strings['buy.resRam'], strings['buy.resDisk'], strings['buy.resNetwork'],
  strings['buy.resSnapshots'], strings['plans.cmp.vms'], strings['plans.regions'],
  strings['plans.includedAi'], strings['buy.resBotUrls'],
  strings['plans.email'], strings['buy.resAliases'],
  strings['plans.cmp.realms'],
];
/** The four headings the rows stand under, as the terminal's table draws any group ("▾ Account · 1"): a line of their own,
 *  never a row and never part of one. */
const HEADINGS = [strings['plans.cmp.group.hardware'], strings['plans.cmp.group.ai'], strings['plans.cmp.group.email'], strings['plans.cmp.group.account']];
const isHeading = (line: string): boolean => HEADINGS.some((h) => new RegExp(`^[▾▸] ${h} · \\d+$`).test(line));
/** The lower rows after Hardware (reached in the table's scroll on narrow screens). */
const BOTTOM = ROWS.slice(ROWS.indexOf(strings['plans.hardware']) + 1);

/** The table's lines in one frame: from under its title to the next section's frame, without the sidebar, the cursor
 *  mark and the scroll bar. */
function tableLines(frame: string): string[] {
  const lines = frame.split('\n');
  const at = lines.findIndex((l) => l.includes(TITLE));
  if (at < 0) return [];
  const x = lines[at]!.indexOf(TITLE);
  const out: string[] = [];
  for (const l of lines.slice(at + 1)) {
    const own = l.slice(Math.max(0, x - 2));
    if (/^\s*[┌┏]/.test(own)) break;
    out.push(own.replace(/[›▌█░▀▄]/g, ' ').replace(/\s+/g, ' ').trim());
  }
  return out.filter((l) => !isHeading(l));
}

/** Each row's words, read over the frames: card/list rows walked by cursor on narrow screens, or table rows on wide screens. */
async function walk(cols: number, rows: number): Promise<{ mode: 'table' | 'cards'; header: string; seen: Map<string, string> }> {
  s = await renderPage({ page: 'billing', path: '/billing?view=plans', cols, rows });
  let frame = await s.settle();
  // The comparison is folded: one press opens it.
  const fold = frame.split('\n').findIndex((l) => l.includes(`▸ ${TITLE}`));
  expect(fold, 'the fold of the comparison is drawn').toBeGreaterThan(0);
  await s.click(frame.split('\n')[fold]!.indexOf(TITLE) + 1, fold);
  frame = await s.settle();
  const lines = frame.split('\n');
  const titleAt = lines.findIndex((m) => m.includes(TITLE));
  expect(titleAt, 'Compare plans title is drawn').toBeGreaterThan(0);
  const y = lines.findIndex((l, i) => i > titleAt && l.replace(/[›▌█░│┃]/g, ' ').trim() === ROWS[0]);
  if (y > 0) {
    await s.click(lines[y]!.indexOf(ROWS[0]!) + 1, y);
    const seen = new Map<string, string>();
    for (let step = 0; step <= ROWS.length + 2; step++) {
      frame = await s.settle();
      const body = tableLines(frame);
      let label: string | null = null;
      for (const l of body) {
        if (ROWS.includes(l)) { label = l; if (!seen.has(l)) seen.set(l, ''); continue; }
        if (label !== null && l !== '') seen.set(label, mergeLine(seen.get(label)!, l));
      }
      await s.keys.press('down');
    }
    expect(s.failures).toEqual([]);
    return { mode: 'cards', header: '', seen };
  }
  // Wide table mode: every column fits on one row, with plan names in the header.
  const body = tableLines(frame);
  const header = body.find((l) => l.includes('Plus') && l.includes('Pro') && l.includes(strings['plans.bareMetal'])) ?? '';
  expect(header, 'the table header names every plan on sale and Bare metal').not.toBe('');
  const seen = new Map<string, string>();
  let label: string | null = null;
  for (const l of body) {
    const match = ROWS.find((r) => l === r || l.startsWith(`${r} `));
    if (match) {
      label = match;
      seen.set(label, l.slice(match.length).trim());
      continue;
    }
    if (label !== null && l !== '' && l !== header) seen.set(label, mergeLine(seen.get(label)!, l));
  }
  expect(s.failures).toEqual([]);
  return { mode: 'table', header, seen };
}

/** A row's value lines kept once each, in the order first seen (a row is drawn in several frames, sometimes in part). */
const mergeLine = (have: string, line: string): string => (` ${have} `.includes(` ${line} `) ? have : `${have} ${line}`.trim());

/** The Email row's words for the fixture's mail plans (Plus 5 and Pro 10 mailboxes, Plus 50 and Pro 250 emails a day, each
 *  plan's own limits; Bare metal 100 and 2,000), each in the row's own plural form. */
const boxes = (n: string) => strings['plans.emailMailboxes_other'].replace('{{n}}', n);
const sends = (n: string) => strings['plans.emailSendsShort_other'].replace('{{n}}', n);
/** Each default limit of Bare metal: its row, the words its number stands in, the number itself. */
const LIMITS = [
  [strings['buy.resSnapshots'], strings['plans.cmp.upTo'], BARE_LIMITS.snapshots],
  [strings['buy.resBotUrls'], strings['plans.cmp.upToServer'], BARE_LIMITS.boturls],
  [strings['buy.resAliases'], strings['plans.cmp.upToServer'], BARE_LIMITS.aliases],
] as const;

for (const [cols, rows] of [[120, 300], [80, 160]] as const) {
  test(`${cols} columns: every row names the plans on sale and Bare metal, and reaches every lower row`, async () => {
    const { mode, header, seen } = await walk(cols, rows);
    expect([...seen.keys()]).toEqual(ROWS);
    for (const label of BOTTOM) expect(seen.has(label), label).toBe(true);
    // Bare metal's default limits: the web's one table of them (BARE_LIMITS), never a number of the terminal's own.
    for (const [label, words, max] of LIMITS) expect(seen.get(label), label).toContain(words.replace('{{n}}', max.toLocaleString('en-US')));
    const names = ['Plus', 'Pro', strings['plans.bareMetal']];
    if (mode === 'table') {
      let from = 0;
      for (const name of names) {
        const at = header.indexOf(name, from);
        expect(at, `header: ${name} in "${header}"`).toBeGreaterThanOrEqual(0);
        from = at + name.length;
      }
      expect(seen.get(strings['col.price'])).toContain(strings['plans.cmp.price'].replace('{{price}}', '$25.00'));
      expect(seen.get(strings['plans.hardware'])).toContain(strings['plans.cmp.dedicated']);
      // Each plan's Email value in its column, in plan order: mailboxes, then what it may send a day.
      const email = seen.get(strings['plans.email'])!;
      expect(email).toContain(`${boxes('5')} ${boxes('10')} ${boxes('100')}`);
      expect(email).toContain(`${sends('50')} ${sends('250')} ${sends('2,000')}`);
    } else {
      for (const label of [strings['col.price'], strings['plans.hardware'], strings['plans.cmp.vms']]) {
        const value = seen.get(label)!;
        let from = 0;
        for (const name of names) {
          const at = value.indexOf(name, from);
          expect(at, `${label}: ${name} in "${value}"`).toBeGreaterThanOrEqual(0);
          from = at + name.length;
        }
      }
      expect(seen.get(strings['col.price'])).toContain(`Pro ${strings['plans.cmp.price'].replace('{{price}}', '$25.00')}`);
      expect(seen.get(strings['plans.hardware'])).toContain(`${strings['plans.bareMetal']} ${strings['plans.cmp.dedicated']}`);
      // Each plan's Email value named by its plan: its mailboxes, then what it may send a day. Plus and Pro sit side by
      // side, so their lines read in turn (Plus 50, then Pro 250: each plan's own limits).
      const email = seen.get(strings['plans.email'])!;
      expect(email).toContain(`Plus ${boxes('5')}`);
      expect(email).toContain(`Pro ${boxes('10')}`);
      expect(email).toContain(`${sends('50')} ${sends('250')}`);
      expect(email).toContain(`${strings['plans.bareMetal']} ${boxes('100')} ${sends('2,000')}`);
    }
  }, 180_000);
}
