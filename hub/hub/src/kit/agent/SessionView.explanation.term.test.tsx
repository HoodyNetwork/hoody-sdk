// A saved answer that is only the agent's own error code ("[response failed: context_overflow]") comes with the sentence
// that explains it (source.ts `explanation`): the terminal draws the sentence and its link, the code folded under
// "Original message", as the web does. It printed the code alone. Copy still gives the original.
import { expect, test } from 'bun:test';
import { FocusRoot } from '../../term/prim';
import { focusedNode, getByRole, queryByRole, semanticsOf } from '../../term/prim/semantics';
import { drawTest } from '../../term/prim/testing';
import { SessionView } from './SessionView';
import { scriptedSource } from './scriptedSource.fixture';
import type { ConvBlock } from './source';

const CODE = '[response failed: context_overflow]';
const WHY = 'This conversation got too long for the model. Start a new one, or pick a model that can hold more.';

/** The demo source, showing exactly these blocks. */
function showing(blocks: ConvBlock[]): ReturnType<typeof scriptedSource> {
  const src = scriptedSource([]);
  const snap = { ...src.snapshot(), blocks };
  return Object.assign(src, { snapshot: () => snap });
}
const reply = (o: Partial<Extract<ConvBlock, { k: 'reply' }>>): ConvBlock[] => [
  { k: 'user', key: 'u', text: 'Run it once now', at: 0 },
  { k: 'reply', key: 'r', text: CODE, streaming: false, final: true, cost: null, at: null, explanation: { text: WHY, link: { label: 'Open AI models', href: '/ai/models' } }, ...o },
];
const mount = (blocks: ConvBlock[]) => drawTest(<FocusRoot><SessionView source={showing(blocks)} size="l" typing /></FocusRoot>, { width: 80, height: 24 });

test('the explanation and its link are drawn, the code is folded under "Original message", and Copy gives the code', async () => {
  const t = await mount(reply({}));
  const copied: string[] = [];
  (t.renderer as unknown as { copyToClipboardOSC52(s: string): boolean }).copyToClipboardOSC52 = (s) => { copied.push(s); return true; };
  const tree = () => semanticsOf(t.renderer as never);
  const focusOn = async (role: string, name: string): Promise<void> => {
    for (let i = 0; i < 12; i++) {
      t.mockInput.pressTab();
      await t.settle();
      const f = focusedNode(tree());
      if (f?.role === role && f.name === name) return;
    }
    throw new Error(`no Tab stop: ${role} ${name}`);
  };
  let f = await t.settle();
  expect(f.replace(/[\s█▄▀]+/g, ' ')).toContain(WHY);
  expect(getByRole(tree(), 'link', { name: 'Open AI models' })).toBeTruthy();
  expect(f).not.toContain('context_overflow');
  expect(getByRole(tree(), 'button', { name: 'Original message' }).states.expanded).toBe(false);
  await focusOn('button', 'Original message');
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(f).toContain(CODE);
  await focusOn('button', 'Copy');
  t.mockInput.pressEnter();
  await t.settle();
  expect(copied).toEqual([CODE]);
  t.renderer.destroy();
});

test('an answer still being written, and one with no explanation, are drawn as they are', async () => {
  for (const o of [{ streaming: true, final: false }, { explanation: undefined }]) {
    const t = await mount(reply(o));
    const f = await t.settle();
    expect(f).toContain('context_overflow');
    expect(f).not.toContain('got too long');
    expect(queryByRole(semanticsOf(t.renderer as never), 'button', { name: 'Original message' })).toBeNull();
    t.renderer.destroy();
  }
});
