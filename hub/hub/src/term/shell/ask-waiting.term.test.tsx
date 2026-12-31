// An agent that waits for the person says so on every page, as the web's sidebar row and top bar do: beside AI in the
// sidebar and in the narrow terminal's page list (Sidebar.tsx useBadge), and in the top bar where no sidebar shows
// (TermShell.tsx AskWaits). It stood still, and a person on another page found out only by opening AI.
import { afterAll, afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { bindAskRegistry } from '../../ask/dockState';
import { activitySource, anyWaiting, enginesVersion, slotKey, subscribeAll } from '../../ask/registry';
import aiAr from '../../pages/ai/strings.ar.json';
import aiEn from '../../pages/ai/strings.en.json';
import aiTr from '../../pages/ai/strings.tr.json';
import shellAr from '../../shell/strings.ar.json';
import shellEn from '../../shell/strings.en.json';
import shellTr from '../../shell/strings.tr.json';

const real = { anyWaiting, activitySource, slotKey, subscribeAll, version: enginesVersion };
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
afterAll(() => bindAskRegistry(real));

const WORDS = /[Ww]aiting for you/;
async function open(cols: number, rows: number, waiting: boolean, page = 'billing'): Promise<string> {
  s = await renderPage({ page, cols, rows });
  await s.settle();
  bindAskRegistry({ ...real, anyWaiting: () => waiting });
  return s.settle();
}

test('120x40: the AI row of the sidebar says it, and the top bar does not say it twice', async () => {
  const f = await open(120, 40, true);
  expect(f).toMatch(/^   AI +Waiting for you │/m);
  expect(f.split('\n')[0]).not.toMatch(WORDS);
}, 180_000);

test('80x24: the top bar says it, and so does the AI row of the page list', async () => {
  let f = await open(80, 24, true);
  expect(f.split('\n')[0]).toContain('! AI, waiting for you');
  await s!.keys.press('[');
  // The page AI, a step in below the area AI & Bots.
  for (let i = 0; i < 40 && !/▌ +AI\b(?! &)/.test(f); i++) { await s!.keys.press('up'); f = s!.frame; }
  expect(f).toMatch(/▌ +AI +Waiting for you/);
}, 180_000);

test('80x24 beside a page\'s name: the short words, whole, never the long ones cut', async () => {
  // An opened computer leaves the page's name in the bar, and with it less than the long words need.
  s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols: 80, rows: 24 });
  await s.settle();
  bindAskRegistry({ ...real, anyWaiting: () => true });
  const top = (await s.settle()).split('\n')[0]!;
  expect(top).toMatch(/Computers +! AI needs you /);
  expect(top).not.toContain('…');
}, 180_000);

test('80x24 with little room: the mark stays, and the page\'s name and the switchers beside it stay whole', async () => {
  // Welcome draws its name in the bar, beside "No computers yet".
  const plain = (await open(80, 24, false, 'onboarding')).split('\n')[0]!;
  expect(plain).toContain('Welcome to Hoody');
  s!.close();
  const top = (await open(80, 24, true, 'onboarding')).split('\n')[0]!;
  expect(top).toContain('Welcome to Hoody');
  expect(top).toContain('!');
  // Both switchers are drawn (the realm's mark, the computer's words), and all from the first to the bar's end is as before.
  for (const bar of [plain, top]) {
    expect(bar.indexOf('◆'), bar).toBeGreaterThan(bar.indexOf('Welcome to Hoody'));
    expect(bar.match(/▾/g)?.length, bar).toBeGreaterThanOrEqual(2);
  }
  expect(top.slice(top.indexOf('◆'))).toBe(plain.slice(plain.indexOf('◆')));
}, 180_000);

// The terminal is English yet; the words of a longer language are put into the tables for the draw.
for (const [lang, shell, ai] of [['tr', shellTr, aiTr], ['ar', shellAr, aiAr]] as const) {
  test(`100x40 in a long language (${lang}): "Waiting for you" stands whole and the page's name gives way`, async () => {
    const was = { waiting: shellEn['nav.waiting'], title: aiEn.title, nav: aiEn.nav };
    try {
      shellEn['nav.waiting'] = shell['nav.waiting'];
      aiEn.title = ai.title;
      aiEn.nav = ai.nav;
      const f = await open(100, 40, true); // tall enough that the list does not scroll AI out of sight
      const words = shell['nav.waiting'];
      const row = f.split('\n').find((l) => l.includes(`${words} │`)) ?? '';
      expect(row, f).not.toBe('');
      // Its name is there too, cut: they do not both fit.
      expect(row.trimStart().slice(0, 3), f).toBe(ai.nav.slice(0, 3));
      expect(row).toContain('…');
    } finally {
      shellEn['nav.waiting'] = was.waiting;
      aiEn.title = was.title;
      aiEn.nav = was.nav;
    }
  }, 180_000);
}

test('nobody waits: no mark and no words, at both sizes', async () => {
  for (const [c, r] of [[120, 40], [80, 24]] as const) {
    const f = await open(c, r, false);
    expect(f).not.toMatch(WORDS);
    expect(f.split('\n')[0]).not.toContain('!');
    s!.close();
  }
}, 180_000);
