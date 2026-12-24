// A terminal Dialog that holds typed text (`dirty`) asks before it closes, as the web's and the side panel do: Esc shows
// "Discard changes?" with Keep editing focused, so Enter keeps the text; Esc on the question keeps it too; Discard closes.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { TextField } from '../forms/fields';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, getByRole, semanticsOf } from '../../term/prim/semantics';
import { Dialog } from './Dialog';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const settled = async () => { await t!.settle(); await new Promise((r) => setTimeout(r, 60)); return await t!.settle(); };

async function draw(log: string[], dirty: boolean): Promise<string> {
  t = await drawTest(
    <FocusRoot><OverlayHost><Dialog isOpen onOpenChange={(o) => log.push(`open:${o}`)} title="Add a rule" primaryLabel="Add" onPrimary={() => log.push('add')} dirty={dirty} /></OverlayHost></FocusRoot>,
    { width: 80, height: 24 },
  );
  return settled();
}

/** A form with one text field that has the focus, as the pages' forms do. */
let typed = '';
function Form({ log, multiline }: { log: string[]; multiline: boolean }) {
  const [v, set] = useState('');
  typed = v;
  return (
    <Dialog isOpen onOpenChange={(o) => log.push(`open:${o}`)} title="Add a rule" primaryLabel="Add" onPrimary={() => log.push('add')} dirty={v !== ''}>
      {multiline ? <TextField label="Rule" value={v} onChange={set} autoFocus multiline rows={3} /> : <TextField label="Rule" value={v} onChange={set} autoFocus />}
    </Dialog>
  );
}

for (const multiline of [false, true]) {
  test(`asked while typing in a field (${multiline ? 'several rows' : 'one line'}): the question takes the keys, Enter keeps the text as it was, and the field has the keys again`, async () => {
    const log: string[] = [];
    t = await drawTest(<FocusRoot><OverlayHost><Form log={log} multiline={multiline} /></OverlayHost></FocusRoot>, { width: 80, height: 24 });
    await settled();
    await t.mockInput.typeText('a');
    await settled();
    expect(typed).toBe('a');
    t.mockInput.pressEscape();
    let f = await settled();
    expect(f, f).toContain('Discard changes?');
    await t.mockInput.typeText('q');
    await settled();
    expect(typed).toBe('a');
    t.mockInput.pressEnter();
    f = await settled();
    expect(f, f).not.toContain('Discard changes?');
    expect(typed).toBe('a');
    await t.mockInput.typeText('b');
    await settled();
    expect(typed).toBe('ab');
    expect(log).toEqual([]);
  }, 60_000);
}

test('nothing typed: Esc closes at once', async () => {
  const log: string[] = [];
  await draw(log, false);
  t!.mockInput.pressEscape();
  await settled();
  expect(log).toEqual(['open:false']);
});

test('typed text: Esc asks, Enter keeps editing, Esc on the question keeps editing, Discard closes', async () => {
  const log: string[] = [];
  await draw(log, true);
  t!.mockInput.pressEscape();
  let f = await settled();
  expect(f, f).toContain('Discard changes?');
  t!.mockInput.pressEnter();
  f = await settled();
  expect(f, f).not.toContain('Discard changes?');
  expect(log).toEqual([]);
  t!.mockInput.pressEscape();
  await settled();
  t!.mockInput.pressEscape();
  f = await settled();
  expect(f, f).not.toContain('Discard changes?');
  expect(log).toEqual([]);
  t!.mockInput.pressEscape();
  await settled();
  act(getByRole(semanticsOf(t!.renderer as never), 'button', { name: /^Discard/ }), 'press');
  await settled();
  expect(log).toEqual(['open:false']);
});
