// The Location choice of Buy a plan in a terminal of 80x24 and 120x40: the same question with the same words as on the
// web, asked under what is bought: Automatic first, then every location of the plan in view as city and country, a full
// one marked Full and not choosable; the price says which place was chosen. Fixtures only: nothing is sent.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setLiveGate, type LiveGate } from '../../core/live-gate';
import strings from './strings.en.json';

const QUESTION = 'Where should your server be?';
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; setLiveGate(null); });

// Without the menu at the left: its names would stand between two lines of one sentence.
const flat = (frame: string): string => frame.replace(/^.{23}│/gm, '').replace(/[┃│█▀▄]/g, ' ').replace(/\s+/g, ' ');
/** The line holding `text`, or -1. */
const lineOf = (frame: string, text: string): number => frame.split('\n').findIndex((l) => l.includes(text));

/** The sample with four locations, New York full (fixtures.ts REGIONS). In the one the page opens on, every place has room. */
const ONE_FULL = 'many';

async function openBuy(cols: number, rows: number, fx: string = ONE_FULL): Promise<string> {
  s = await renderPage({ page: 'billing', path: '/billing?checkout=buy&plan=fam-plus', fx, cols, rows });
  return s.settle();
}
/** Everything the drawer holds, top to bottom, a page at a time. */
async function wholeDrawer(first: string): Promise<string> {
  let all = first;
  for (let i = 0; i < 6; i += 1) { await s!.keys.press('pagedown'); all += `\n${await s!.settle()}`; }
  return all;
}
/** Scrolls down until `text` is on screen, then clicks it. */
async function clickText(text: string): Promise<string> {
  for (let i = 0; i < 8; i += 1) {
    const frame = await s!.settle();
    const y = lineOf(frame, text);
    if (y > 0) { await s!.click(frame.split('\n')[y]!.indexOf(text) + 2, y); return s!.settle(); }
    await s!.keys.press('pagedown');
  }
  throw new Error(`never on screen: ${text}`);
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the question is on the first screen, Automatic says where that is now, every location is listed`, async () => {
    const first = await openBuy(cols, rows);
    expect(first).toContain(QUESTION);
    expect(first).toContain('(•) Automatic');
    const all = await wholeDrawer(first);
    expect(flat(all)).toContain('Right now that is Frankfurt, Germany.');
    for (const name of ['Frankfurt, Germany', 'Helsinki, Finland', 'Singapore', 'New York, United States']) expect(all).toContain(name);
    // The full one says so beside its name, on the same line or on the next where the column is narrow.
    expect(flat(all)).toMatch(/New York, United States( \(unavailable\))? Full/);
    expect(flat(all)).toContain('Plus in Frankfurt, Germany (Automatic)');
  }, 180_000);

  test(`${cols}x${rows}: a full location cannot be chosen; another one can, and the price names it`, async () => {
    await openBuy(cols, rows);
    const full = await clickText('New York, United States');
    expect(full).not.toMatch(/\(•\)[^\n]*New York/);
    await s!.keys.press('home');
    const chosen = await clickText('Helsinki, Finland');
    expect(chosen).toMatch(/\(•\)[^\n]*Helsinki, Finland/);
    expect(flat(await wholeDrawer(chosen))).toContain('Plus in Helsinki, Finland');
  }, 240_000);
}

test('80x24: the list cannot be read: said, Automatic stays, and the purchase is not blocked', async () => {
  const all = await wholeDrawer(await openBuy(80, 24, 'regions-error'));
  expect(all).toContain('Automatic');
  expect(flat(all)).toContain(strings['loc.listErr'].split('. ')[0]!);
  expect(all).toContain('Buy Plus for $10.00');
  expect(all).not.toContain('Helsinki');
}, 180_000);

// The live terminal sends no payment (its checkout hands off to the web Hub), so it offers no Location choice: the
// place of a server is permanent and a choice made here could not be carried there.
const GATE: LiveGate = { direct: () => Promise.reject(Object.assign(new Error('not sent'), { kind: 'not_sent', notSent: true })) };
for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}, live terminal: no Location choice and no place named, one line that says how many there are to choose from in the web Hub`, async () => {
    setLiveGate(GATE);
    s = await renderPage({ page: 'billing', path: '/billing?checkout=buy&plan=fam-plus', fx: ONE_FULL, cols, rows });
    const all = flat(await wholeDrawer(await s.settle()));
    // Four in the list, one of them full: three can be chosen.
    expect(all).toContain('Location 3 to choose from, at checkout in the web Hub');
    expect(all).not.toContain(QUESTION);
    expect(all).not.toContain('Plus in ');
    expect(all).not.toContain('Buy Plus for');
  }, 180_000);
}
