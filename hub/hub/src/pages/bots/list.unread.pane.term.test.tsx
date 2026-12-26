// Terminal: a Bot opened while its computer cannot be reached through the list of computers. In a narrow terminal its page is the only
// pane and the list with the reason is not drawn, so the page itself says what is known: the Bot cannot be read, or its computer is not
// here. Never that the Bot is gone. The web's twin, with every state of the list: list.unread.pane.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import kitStates from '@kit/states/strings.en.json';
import away from './parts/ComputerAway.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const keyOn = (computer: string) => encodeURIComponent(`${computer}~a1b2c3d4e5f60718293a4b5c~chief`);
/** The Bot's page as one line: what stands left of it (the menu, the list), borders and wrapping dropped. `at`: a text of the page. */
const pane = (frame: string, at: string): string => {
  const lines = frame.split('\n');
  const col = lines.find((line) => line.includes(at))?.indexOf(at) ?? 0;
  const from = Math.max(0, lines.find((line) => line.includes(at))?.lastIndexOf('│', col) ?? 0);
  return lines.map((line) => line.slice(from)).join(' ').replace(/[│┃▌▐█]/g, ' ').replace(/\s+/g, ' ');
};
async function shown(fx: string, computer: string, cols: number, rows: number, want: string): Promise<string> {
  s = await renderPage({ page: 'bots', fx, path: `/bots?sel=${keyOn(computer)}`, cols, rows });
  let frame = await s.settle();
  for (let i = 0; i < 40 && !frame.includes(want); i++) { await new Promise((r) => setTimeout(r, 250)); frame = await s.settle(); }
  expect(frame, frame).toContain(want);
  return frame;
}

for (const [cols, rows] of [[80, 24], [160, 40]] as const) {
  test(`${cols}x${rows}: the computers cannot be read: the open Bot's page says so, with a way to try again`, async () => {
    const frame = await shown('error', 'c-atlas', cols, rows, strings['bot.loadError']);
    expect(pane(frame, strings['bot.loadError']), frame).toContain(kitStates['state.retry']);
    expect(frame).not.toContain(strings['bot.gone']);
    expect(s!.failures).toEqual([]);
  }, 180_000);

  test(`${cols}x${rows}: its computer is not in the list: that is said, with the way back to the list`, async () => {
    const frame = await shown('idle', 'c-nowhere', cols, rows, away.gone);
    const said = pane(frame, away.gone);
    expect(said, frame).toContain(away.goneBody);
    expect(said, frame).toContain(strings['bot.backToList']);
    expect(frame).not.toContain(strings['bot.gone']);
    expect(s!.failures).toEqual([]);
  }, 180_000);
}
