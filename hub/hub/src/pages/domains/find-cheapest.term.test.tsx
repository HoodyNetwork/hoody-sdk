// Terminal Hub, Find a domain: the "Endings to check" choice draws under the name field (radios, at 120 and 80
// columns), and a name typed alone checked under Cheapest first year lists its answers lowest first year first, with the
// Cheapest note under Results.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, shotSteps } from '../../../scripts/term/shot-replay';
import { semanticsOf } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('120x52: Cheapest first year chosen, ada-studio checked: the choice, its help, the note, lowest first year first', async () => {
  // 52 rows: each result has its first-year price on a line of its own, so four of them need more than 40.
  s = await renderPage({ page: 'domains', path: '/domains/new', cols: 120, rows: 52 });
  await s.settle();
  const r0 = (s as unknown as { renderer: { root: unknown; stdin?: unknown } }).renderer;
  const tree = () => semanticsOf({ root: r0.root, stdin: r0.stdin } as never) as never;
  const steps = shotSteps({ act: [
    { click: `role=radio[name="${strings['find.endings.cheapest']}"s]` },
    { fill: `role=textbox[name="${strings['find.names']}"s]`, text: 'ada-studio' },
    { click: `role=button[name="${strings['find.check']}"s]` },
    { waitFor: 'text=starting with the lowest first-year prices' },
  ] });
  expect(await replay(s, steps, { tree, cols: 120, rows: 52 })).toBeNull();
  const lines = (await s.settle()).split('\n');
  const frame = lines.join('\n');
  // The label, then the two choices on the line under it (the second one chosen), then its help.
  const label = lines.findIndex((l) => l.includes(strings['find.endings.label']));
  expect(label).toBeGreaterThan(0);
  expect(lines[label + 1]).toMatch(new RegExp(`\\( \\) ${strings['find.endings.suggested']}\\s+\\(•\\) ${strings['find.endings.cheapest']}`));
  expect(lines[label + 2]).toContain('Changing this starts a new check.');
  expect(frame).toContain('We checked 10 of 17 endings, starting with the lowest first-year prices.');
  // The fixture catalogue's lowest first years: .xyz $1.99, .shop $2.99, .cloud $4.99, .tech $7.99 (each a discount),
  // the first four results drawn, in this order.
  const drawn = [...new Set([...frame.matchAll(/ada-studio\.[a-z]+/g)].map((m) => m[0]))];
  expect(drawn.slice(0, 4)).toEqual(['ada-studio.xyz', 'ada-studio.shop', 'ada-studio.cloud', 'ada-studio.tech']);
}, 240_000);

test('80x24: the choice draws as two radios under the name field; Cheapest first year chosen, its help follows a name typed alone', async () => {
  s = await renderPage({ page: 'domains', path: '/domains/new', cols: 80, rows: 24 });
  await s.settle();
  const r0 = (s as unknown as { renderer: { root: unknown; stdin?: unknown } }).renderer;
  const tree = () => semanticsOf({ root: r0.root, stdin: r0.stdin } as never) as never;
  const steps = shotSteps({ act: [
    { click: `role=radio[name="${strings['find.endings.cheapest']}"s]` },
    { fill: `role=textbox[name="${strings['find.names']}"s]`, text: 'ada-studio' },
    { waitFor: 'text=Changing this starts a new check.' },
  ] });
  expect(await replay(s, steps, { tree, cols: 80, rows: 24 })).toBeNull();
  const lines = (await s.settle()).split('\n');
  const label = lines.findIndex((l) => l.includes(strings['find.endings.label']));
  expect(label).toBeGreaterThan(0);
  expect(lines[label + 1]).toMatch(new RegExp(`\\( \\) ${strings['find.endings.suggested']}\\s+\\(•\\) ${strings['find.endings.cheapest']}`));
  expect(lines[label + 2]).toContain('Changing this starts a new check.');
}, 240_000);
