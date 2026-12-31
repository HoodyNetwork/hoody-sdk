// A message written in an open chat while the computer's agent is signed out, on the terminal's screen: the text stays in the box or the
// message arrives once, whatever becomes of the sign-in, and no sentence says that a message which was not sent may have gone through.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import { focusedNode, semanticsOf } from '../term/prim/semantics';
import { resetRegistryForTests } from './registry';
import ask from './strings.en.json';

let s: PageSession | null = null;
// The sample agent of a scenario lives as long as the process: the one that a test signed in is forgotten after it.
afterEach(() => { s?.close(); s = null; delete process.env.HUB_ASKFX; resetRegistryForTests(); });

const CHAT = '/ai/c/s-old?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1';
const MSG = 'Check the shop logs';
const EMPTY_BOX = 'Message your agent on atlas';
const BOUND_MS = 20_000;

const words = () => s!.frame.replace(/[│┃|█▌]/g, ' ').replace(/\s+/g, ' ');
async function until(ok: () => boolean): Promise<void> {
  const end = performance.now() + BOUND_MS;
  while (!ok() && performance.now() < end) { await new Promise((r) => setTimeout(r, 200)); await s!.settle(); }
}
const focused = (): { role: string; name: string } | null => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin })) as { role: string; name: string } | null;
};
const times = (text: string) => words().split(text).length - 1;

async function written(fx: string): Promise<void> {
  process.env.HUB_ASKFX = fx;
  s = await renderPage({ page: 'ai', path: CHAT, cols: 120, rows: 40, settleMs: 3000 });
  await until(() => !words().includes('Loading this conversation'));
  for (let i = 0; i < 160 && focused()?.role !== 'textbox'; i++) await s.keys.press('tab');
  expect(focused()?.role).toBe('textbox');
  await s.keys.type(MSG);
  await s.settle();
  await s.keys.press('enter');
  await until(() => words().includes(ask['ask.agentOut']));
  expect(words()).toContain(ask['ask.agentOut']);
  expect(words()).not.toContain('gone through');
  expect(words()).not.toContain(EMPTY_BOX);
}
/** The message stands in the chat, once, and the box is empty again. While the agent is still being signed in the row says "Sending…":
 *  that is not there yet, and a sign-in that ends after its test is the next test's. */
async function arrived(text: string): Promise<void> {
  await until(() => words().includes(EMPTY_BOX) && words().includes(text) && !words().includes('Sending…'));
  expect(words()).not.toContain('Sending…');
  expect(words()).toContain(EMPTY_BOX);
  expect(times(text)).toBe(1);
  expect(words()).not.toContain('Not sent');
  expect(words()).not.toContain('gone through');
}

test('the sign-in works: sending again signs the agent in and the message arrives', async () => {
  await written('signedOut');
  await s!.keys.press('enter');
  await arrived(MSG);
}, 240_000);

test('the sign-in is refused: the text stays and nothing is said to have been sent', async () => {
  await written('signedOutRefused');
  await s!.keys.press('enter');
  await until(() => words().includes(ask['ask.signFail']));
  expect(words()).toContain(ask['ask.signFail']);
  expect(words()).not.toContain('gone through');
  expect(words()).not.toContain(EMPTY_BOX);
  expect(times(MSG)).toBe(1);
}, 240_000);

test('the person closes the sign-in and writes on: the longer message arrives', async () => {
  await written('signedOutClosed');
  await s!.keys.press('enter');
  await until(() => words().includes(ask['ask.signCancelled']));
  expect(words()).toContain(ask['ask.signCancelled']);
  await s!.keys.type(' again');
  await s!.settle();
  await s!.keys.press('enter');
  await arrived(`${MSG} again`);
}, 240_000);

test('the agent was signed in from elsewhere meanwhile: the message arrives once', async () => {
  await written('signedOutElsewhere');
  await s!.keys.press('enter');
  await arrived(MSG);
}, 240_000);

test('two sends quickly one after the other arrive as one message', async () => {
  await written('signedOut');
  await s!.keys.press('enter');
  await s!.keys.press('enter');
  await arrived(MSG);
}, 240_000);
