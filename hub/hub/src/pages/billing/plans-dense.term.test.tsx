// Plans at 80x24 and 120x40 in a terminal, as dense as the web: the switch row (Buy a new server, Upgrade a server)
// first, never two blank rows together between it and the first plan, and no blank rows between the plan's
// lines. A loose plan (two blank rows above it and one between each line) shows three facts in 24 rows.
// PlanOffer.term.tsx draws it dense.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The page's own part of a line: without the sidebar and the scrollbar. */
const own = (l: string): string => (l.split('│').pop() ?? '').replace(/[█▀▄]/g, ' ').trim();
/** A plan's first line: its name, then its price at the end beside the button. */
const opensPlan = (l: string, name: string, price = '\\$[\\d.,]+'): boolean => new RegExp(`^${name} .*${price} / month `).test(own(l) + ' ');

/** What a dense plan asks of a frame; [] when it holds. */
function planDensityProblems(frame: string): string[] {
  const lines = frame.split('\n');
  const out: string[] = [];
  const buy = strings['plans.intentBuy'];
  // The switch row: the chosen option carries its mark ("(•) Buy a new server"), Upgrade a server on the same row.
  const at = lines.findIndex((l) => l.includes(`(•) ${buy}`) || l.includes(`( ) ${buy}`));
  if (at < 0) return ['the switch row is not drawn'];
  if (!lines[at]!.includes(strings['plans.intentUpgrade'])) out.push('Upgrade a server is not beside Buy a new server');
  const top = lines.findIndex((l, i) => i > at && opensPlan(l, 'Plus'));
  if (top < 0) return [...out, 'no plan drawn after the switch row'];
  // The row's note, the terms, the way to the renewals and the places stand between them: never two blank rows together.
  if (lines.slice(at + 1, top).some((l, i, all) => i > 0 && own(l) === '' && own(all[i - 1]!) === '')) out.push('two blank rows together above the first plan');
  // The plan's next four rows (figures, computers and email, purpose, the reason for the pick): none is blank.
  const under = lines.slice(top + 1, top + 5).map(own);
  if (under.some((t) => t === '')) out.push(`blank rows inside the plan: ${JSON.stringify(under)}`);
  return out;
}

// The check itself fails on a loose frame (two blank rows above the plan, one between its lines), so it can tell.
const LOOSE_FRAME = [
  ` (•) ${strings['plans.intentBuy']}  ( ) ${strings['plans.intentUpgrade']}`,
  '',
  '',
  ' Plus  Shared server                          $10 / month  [Choose Plus →]',
  '',
  '   3 vCPU · 6 GB memory',
  '',
  '   Up to 12 computers',
].join('\n');
test('the check finds a loose frame wrong', () => {
  expect(planDensityProblems(LOOSE_FRAME)).toHaveLength(2);
});

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the switch row, then dense plans`, async () => {
    s = await renderPage({ page: 'billing', path: '/billing?view=plans', cols, rows });
    const frame = await s.settle();
    expect(s.failures).toEqual([]);
    expect(planDensityProblems(frame)).toEqual([]);
    // Both plans with their prices, nothing scrolled.
    const lines = frame.split('\n');
    expect(lines.some((l) => opensPlan(l, 'Plus', '\\$10\\.00')), frame).toBe(true);
    expect(lines.some((l) => opensPlan(l, 'Pro', '\\$25\\.00')), frame).toBe(true);
  }, 120_000);
}

// What the first 80x24 screen leaves out under the plans is reached by PageDown alone.
test('80x24: PageDown reaches Bare metal and the free server', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?view=plans', cols: 80, rows: 24 });
  const frames = [await s.settle()];
  for (let i = 0; i < 6; i++) { await s.keys.press('pagedown'); frames.push(await s.settle()); }
  expect(s.failures).toEqual([]);
  const all = frames.join('\n');
  expect(all).toContain(`[${strings['plans.browseMachines']} →]`);
  expect(all).toContain(`▸ ${strings['bare.title']}`);
  expect(all).toContain(strings['free.name'].replace('{{price}}', '$0'));
  expect(all).toContain('Vivid Hawk');
  expect(all).toContain(strings['story.capacity_other'].replace('{{count}}', '12'));
}, 120_000);
