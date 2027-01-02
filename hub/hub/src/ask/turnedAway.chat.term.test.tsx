// A message whose model is gone, in an open chat on the terminal's screen: the agent's own reason with the way to another model, and the
// words back in the box, once. Nothing is sent by itself.
// drawn: that the reason, the way to another model and the words in the box fit on one terminal screen shows only there
import { afterAll, afterEach, expect, spyOn, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import { focusedNode, semanticsOf } from '../term/prim/semantics';
import { FakeAgent } from './fake';
import { resetRegistryForTests } from './registry';
import ask from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; delete process.env.HUB_ASKFX; resetRegistryForTests(); });

const CHAT = '/ai/c/s-old?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1';
const MSG = 'Keep these words of mine';
const EMPTY_BOX = 'Message your agent on atlas';
const words = () => s!.frame.replace(/[│┃|█▌]/g, ' ').replace(/\s+/g, ' ');
async function until(ok: () => boolean): Promise<void> {
  const end = performance.now() + 20_000;
  while (!ok() && performance.now() < end) { await new Promise((r) => setTimeout(r, 20)); await s!.settle(); }
}
const focused = (): { role: string } | null => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin })) as { role: string } | null;
};
const sent = spyOn(FakeAgent.prototype, 'turn');
afterAll(() => { sent.mockRestore(); });
const mine = () => sent.mock.calls.filter((c) => c[1] === MSG).length;

test('the words stand in the box again, under the agent\'s own reason', async () => {
  process.env.HUB_ASKFX = 'modelGone';
  s = await renderPage({ page: 'ai', path: CHAT, cols: 120, rows: 40, settleMs: 3000 });
  await until(() => !words().includes('Loading this conversation'));
  for (let i = 0; i < 160 && focused()?.role !== 'textbox'; i++) await s.keys.press('tab');
  expect(focused()?.role).toBe('textbox');
  await s.keys.type(MSG);
  await s.settle();
  await s.keys.press('enter');
  await until(() => words().includes('Hoody no longer offers') && words().split(MSG).length === 3);
  expect(words()).toContain('Hoody no longer offers opencode/big-pickle');
  expect(words()).toContain(ask['ask.refused']);
  expect(words()).toContain(ask['ask.switchModel']);
  expect(words()).not.toContain('No usable model');
  // Once in the chat, once in the box.
  expect(words().split(MSG)).toHaveLength(3);
  expect(words()).not.toContain(EMPTY_BOX);
  await s.releaseHeld();
  expect(mine()).toBe(1);
}, 240_000);
