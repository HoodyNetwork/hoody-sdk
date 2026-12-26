// The terminal's Bots list of a computer whose running agent lost its sign-in: the Bots are listed, and above them stand what they
// cannot do meanwhile and the button that signs the agent in, whole on a small screen too (the web's twin: list.agentout.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import signIn from '@app/agentSignIn.strings.en.json';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
/** The page as one line: the menu beside it (up to the first upright line), borders and wrapping dropped, so a wrapped sentence
 *  reads whole. */
const flat = (frame: string): string => frame.split('\n').map((line) => line.slice(line.indexOf('│') + 1)).join(' ').replace(/[│┃▌▐█]/g, ' ').replace(/\s+/g, ' ');

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: what does not work and the button stand above the Bots`, async () => {
    s = await renderPage({ page: 'bots', fx: 'agentSignInEnded', cols, rows });
    const frame = await s.settle();
    const said = flat(frame);
    expect(said, frame).toContain(strings['notice.agentOut'].replace('{{computer}}', 'atlas'));
    expect(said.split(signIn['signin.press'])).toHaveLength(2);
    if (rows === 40) expect(said.indexOf(signIn['signin.press']), frame).toBeLessThan(said.indexOf('Chief'));
    expect(s.failures).toEqual([]);
  }, 180_000);
}

test('120x40: a signed-in agent has no such button', async () => {
  s = await renderPage({ page: 'bots', fx: 'idle', cols: 120, rows: 40 });
  const frame = await s.settle();
  expect(frame).toContain('Chief');
  expect(frame).not.toContain(signIn['signin.press']);
}, 180_000);
