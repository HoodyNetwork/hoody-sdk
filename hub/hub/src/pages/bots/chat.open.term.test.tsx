// Bots > Chat apps > Settings in the terminal: with direct messages open to anyone, one sentence under that setting says what a stranger
// can do; with any other value it is not there. The sentence is read whole: a line cut at the edge would lose words.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import words from './parts/ChatOpen.strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

const PATH = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=apps&app=ch-tg';
const SETTING = 'Who can talk in direct messages';
/** The drawer's part of the frame as one line of words: a sentence may wrap anywhere. */
const flat = (frame: string): string => frame.split('\n').map((l) => l.slice(l.lastIndexOf('│', Math.floor(l.length / 2)) + 1)).join(' ').replace(/[│┃▌█▀▄░]/g, ' ').replace(/\s+/g, ' ');
async function until(text: string, ms = 20_000): Promise<void> {
  const end = performance.now() + ms;
  while (!s!.frame.includes(text) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  expect(s!.frame, s!.frame).toContain(text);
}
async function settings(fx: string, cols: number, rows: number): Promise<string> {
  s = await renderPage({ page: 'bots', fx, path: PATH, cols, rows, settleMs: 3000 });
  await until('People');
  // The drawer's section list: "Settings" stands below "People", further right than the Hub's own navigation.
  const lines = s.frame.split('\n');
  const x = lines.find((l) => l.includes('People'))!.lastIndexOf('People');
  const y = lines.findIndex((l) => l.startsWith('Settings', x));
  expect(y, s.frame).toBeGreaterThanOrEqual(0);
  await s.click(x + 1, y);
  await until(SETTING);
  return s.frame;
}

for (const [cols, rows] of [[120, 60], [200, 60]] as const) {
  test(`${cols}x${rows}: open to anyone says what that lets a stranger do`, async () => {
    const f = await settings('channelOwnerlessOpen', cols, rows);
    if (process.env.SHOW_FRAMES) console.log(f);
    expect(f).toContain('Anyone who finds it');
    expect(flat(f).split(words.warn).length - 1, f).toBe(1);
  }, 120_000);

  test(`${cols}x${rows}: with invite codes only, no such sentence`, async () => {
    const f = await settings('channelPairing', cols, rows);
    expect(flat(f), f).not.toContain(words.warn.slice(0, 30));
  }, 120_000);
}
