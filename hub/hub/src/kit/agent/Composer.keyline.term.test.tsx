// The key line under the message box names "/" and "@" only where they open a list. The Agent pane and a Bot's chat have
// neither, and the line promised "/ commands · @ files": the character went to the agent as typed. So it did after the
// first word ("/" opens its list only in an empty box) and, for "@", under the open "/" list.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text, useKeys } from '../../term/prim';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { Composer, type ComposerProps } from './Composer';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const slash: ComposerProps['slash'] = { items: [{ name: 'review', description: 'Review the changes' }] as never };
const mention = { dir: '', entries: [], reading: false, failed: false, outside: false, want: () => {} } as unknown as NonNullable<ComposerProps['mention']>;
/** The lines under the box once it has the focus. */
async function line(o: Partial<ComposerProps>): Promise<string> {
  const props = { draft: '', setDraft: () => {}, inputRef: { current: null }, placeholder: 'Message your agent', max: 8000, canSend: false, onSend: () => {}, notes: [], attachments: [], flash: false, onTyping: () => {}, stop: null, slash: null, ...o } as unknown as ComposerProps;
  t = await drawTest(<FocusRoot><Box dir="column" width={100} height={12}><Composer {...props} /></Box></FocusRoot>, { width: 100, height: 12 });
  await t.settle();
  t.mockInput.pressTab();
  const f = await t.settle();
  return f.split('\n').find((l) => l.includes('Enter send'))?.trim() ?? '';
}

test('neither: the line names only the keys that work', async () => {
  expect(await line({})).toBe('Enter send · Alt+Enter or Ctrl+J new line · PgUp scroll');
});
test('commands and files: both are named', async () => {
  expect(await line({ slash, mention })).toBe('Enter send · Alt+Enter or Ctrl+J new line · / commands · @ files · PgUp scroll');
});
test('commands only (a new chat with no folder chosen yet)', async () => {
  expect(await line({ slash })).toBe('Enter send · Alt+Enter or Ctrl+J new line · / commands · PgUp scroll');
});
test('while Talk listens "@" opens nothing', async () => {
  expect(await line({ slash, mention, talk: <Text>Listening</Text> })).toBe('Enter send · Alt+Enter or Ctrl+J new line · / commands · PgUp scroll');
});
// "+" stays while Talk listens in a chat that always has it (`addOff` given, null or a reason); the others keep Talk's own row.
test('while Talk listens "+" stays where the host always shows it, and only there', async () => {
  const shown = async (o: Partial<ComposerProps>): Promise<number> => {
    await line({ onAddFiles: () => {}, addMenu: [{ id: 'notes', label: 'Notes', onAction: () => {} }], talk: <Text>Listening</Text>, ...o });
    const n = queryAllByRole(semanticsOf(t!.renderer as never), 'button', { name: 'Attach files' }).length;
    t!.renderer.destroy();
    return n;
  };
  expect(await shown({ addOff: null })).toBe(1);
  expect(await shown({ addOff: { why: 'This Bot takes no files.' } })).toBe(1);
  expect(await shown({})).toBe(0);
});
test('with words in the box "/" is text: only "@" is named', async () => {
  expect(await line({ slash, mention, draft: 'hello ' })).toBe('Enter send · Alt+Enter or Ctrl+J new line · @ files · PgUp scroll');
});
test('while the "/" list is open it names neither; closed by Esc, "@" again; with the box empty again, both', async () => {
  function Held() {
    const [draft, setDraft] = useState('');
    const props = { draft, setDraft, inputRef: { current: null }, placeholder: 'Message your agent', max: 8000, canSend: false, onSend: () => {}, notes: [], attachments: [], flash: false, onTyping: () => {}, stop: null, slash, mention } as unknown as ComposerProps;
    return <Composer {...props} />;
  }
  t = await drawTest(<FocusRoot><Box dir="column" width={100} height={14}><Held /></Box></FocusRoot>, { width: 100, height: 14 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  const keys = (f: string): string => f.split('\n').find((l) => l.includes('Enter send'))?.trim() ?? '';
  await t.mockInput.typeText('/');
  let f = await t.settle();
  expect(f).toContain('Review the changes');
  // Nor "PgUp scroll": the Page keys move in the list.
  expect(keys(f)).toBe('Enter send · Alt+Enter or Ctrl+J new line');
  t.mockInput.pressEscape();
  await new Promise((r) => setTimeout(r, 80));
  f = await t.settle();
  expect(f).not.toContain('Review the changes');
  expect(keys(f)).toBe('Enter send · Alt+Enter or Ctrl+J new line · @ files · PgUp scroll');
  t.mockInput.pressBackspace();
  f = await t.settle();
  expect(keys(f)).toBe('Enter send · Alt+Enter or Ctrl+J new line · / commands · @ files · PgUp scroll');
});

// The lists opened from the box move on the Page keys; the conversation behind them scrolled instead.
for (const [open, what] of [['/', 'commands'], ['@', 'files']] as const) {
  test(`PageDown and PageUp move in the open "${open}" list and do not reach what is behind; with it closed they do`, async () => {
    const names = Array.from({ length: 12 }, (_, i) => `item${String(i + 1).padStart(2, '0')}`);
    const many: Partial<ComposerProps> = {
      slash: { items: names.map((name) => ({ name, description: '' })) } as unknown as ComposerProps['slash'],
      mention: { ...mention, entries: names.map((name) => ({ name, dir: false })) } as unknown as ComposerProps['mention'],
    };
    const seen: string[] = [];
    function Behind() { useKeys((k) => { seen.push(k.name); return false; }); return null; }
    function Held() {
      const [draft, setDraft] = useState('');
      const props = { draft, setDraft, inputRef: { current: null }, placeholder: 'Message your agent', max: 8000, canSend: false, onSend: () => {}, notes: [], attachments: [], flash: false, onTyping: () => {}, stop: null, ...many } as unknown as ComposerProps;
      return <Composer {...props} />;
    }
    t = await drawTest(<FocusRoot><Behind /><Box dir="column" width={100} height={20}><Held /></Box></FocusRoot>, { width: 100, height: 20 });
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    await t.mockInput.typeText(open);
    let f = await t.settle();
    const at = (): string => /▌ \/?(item\d\d)/.exec(f)?.[1] ?? f;
    const page = async (k: string): Promise<void> => { t!.mockInput.pressKey(k as never); f = await t!.settle(); };
    expect(at(), what).toBe('item01');
    expect(f).not.toContain('PgUp scroll');
    await page('\x1b[6~');
    expect(at()).toBe('item09');
    await page('\x1b[6~');
    await page('\x1b[6~');
    expect(at()).toBe('item12');
    await page('\x1b[5~');
    expect(at()).toBe('item04');
    expect(seen).toEqual([]);
    t.mockInput.pressEscape();
    await new Promise((r) => setTimeout(r, 80));
    expect(await t.settle()).toContain('PgUp scroll');
    await page('\x1b[5~');
    expect(seen).toEqual(['pageup']);
  });
}
