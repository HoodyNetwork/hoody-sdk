// MessageCopy in the terminal: one named Copy that writes the text it is given; nothing to copy draws nothing.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { MessageCopy } from './Reply';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

test('Copy writes the message', async () => {
  t = await drawTest(<FocusRoot><MessageCopy text={'List the **files**'} at="line" /></FocusRoot>, { width: 40, height: 2 });
  const got: string[] = [];
  (t.renderer as unknown as { copyToClipboardOSC52(s: string): boolean }).copyToClipboardOSC52 = (s) => { got.push(s); return true; };
  expect(await t.settle()).toContain('Copy');
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual(['List the **files**']);
});

test('nothing to copy draws nothing', async () => {
  t = await drawTest(<FocusRoot><MessageCopy text="" at="line" /></FocusRoot>, { width: 40, height: 2 });
  expect((await t.settle()).trim()).toBe('');
});
