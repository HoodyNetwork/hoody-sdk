// AI → New chat with no computer, in the terminal: the page says what it needs once. A titled card around the state drew
// the same sentence a second time, as a rule above it.
import { afterEach, expect, test } from 'bun:test';
import { worldBoot } from '../../../../scripts/term/goldens';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import paneStrings from '../parts/Pane.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const times = (frame: string, words: string): number => frame.split(words).length - 1;

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}, an account with no computer: what AI needs stands once`, async () => {
    s = await renderPage({ page: 'ai', fx: 'buyer', path: '/ai/new', cols, rows });
    const frame = await s.settle();
    expect(times(frame, paneStrings['noComputer.needs']), frame).toBe(1);
    expect(s.failures).toEqual([]);
    expect(s.trapsAt).toEqual([]);
  }, 240_000);

  test(`${cols}x${rows}, computers but none picked: the pick's title stands once, over its sentence`, async () => {
    s = await renderPage({ page: 'ai', path: '/ai/new', cols, rows, ...worldBoot({ computer: false }) });
    const frame = await s.settle();
    const lines = frame.split('\n');
    const body = lines.findIndex((l) => l.includes('AI runs on one of your computers.'));
    expect(body, frame).toBeGreaterThan(0);
    // The button under the state has the same words, in brackets: only the lines above the sentence are the title.
    expect(times(lines.slice(0, body).join('\n'), paneStrings['noComputer.title']), frame).toBe(1);
    expect(s.failures).toEqual([]);
    expect(s.trapsAt).toEqual([]);
  }, 240_000);
}
