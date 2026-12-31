// Two offers of Plans in a terminal, said in whole words:
//   - a plan on yearly prices: "Usually $10.00 · 2 months free · Save $20.00". Where a terminal draws no strike,
//     "$10.00 2 months free Save $20.00" reads as three prices in a row;
//   - Bare metal: its name, its price and its button on one line, the button whole at the end; what a whole machine is for
//     opens under one fold (parts/BareBand.term.tsx).
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';

const web = JSON.parse(readFileSync(path.join(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The page's lines without the sidebar and without the marks of cards and scrollbars. */
const lines = (): string[] => s!.frame.split('\n').map((l) => (l.split('│').slice(1).join(' ')).replace(/[█▀▄┃]/g, ' ').trimEnd());

test('yearly: the old price says it is the usual one, and the offer and the saving stand apart', async () => {
  s = await renderPage({ page: 'billing', fx: 'plans-terms', cols: 120, rows: 120, path: '/billing?term=12' });
  for (let i = 0; i < 10 && !s.frame.includes(web['plans.browseMachines']!); i++) await s.settle();
  // The yearly amount, then the offer, on the plan's own line.
  expect(lines().map((l) => l.trim()), s.frame).toContain(`${web['term.billedYearly']!.replace('{{total}}', '$100.00')}  ${web['fit.usually']!} $10.00 · 2 months free · Save $20.00`);

  // Bare metal: its name, its price and its whole button on one line. The cents stay: the sample market's cheapest machine
  // costs $29.90, and "$30" would be another price.
  const row = lines().find((l) => l.includes('[Browse')) ?? '';
  expect(row.trim(), s.frame).toMatch(new RegExp(`^${web['plans.bareMetal']!} +${web['bare.from']!} \\$29\\.90/mo {2}\\[${web['plans.browseMachines']!} →\\]$`));
}, 240_000);

test('Bare metal: its advantages open under one fold', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?view=plans', cols: 120, rows: 60 });
  for (let i = 0; i < 10 && !s.frame.includes(web['plans.browseMachines']!); i++) await s.settle();
  const heads = ['bare.privacy', 'bare.security', 'bare.own', 'bare.where'].map((k) => web[k]!);
  for (const h of heads) expect(s.frame, h).not.toContain(h);
  const at = s.frame.split('\n').findIndex((l) => l.includes(`▸ ${web['bare.title']!}`));
  expect(at, s.frame).toBeGreaterThan(-1);
  await s.click([...s.frame.split('\n')[at]!].join('').indexOf('▸'), at);
  const opened = await s.settle();
  for (const h of [...heads, web['bare.lede']!.split('. ')[0]!]) expect(opened.replace(/\s+/g, ' '), h).toContain(h);
}, 240_000);
