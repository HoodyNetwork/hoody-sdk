// "Discard changes?" over a form (termDiscardAsk.tsx), in a dialog and in a side panel.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Esc in a field asks, and the question has the keyboard: letters do not go on into the field | 'asked from a field' |
// | 2 | Enter keeps editing: nothing is added to the text, and the next letter goes into the field again | 'asked from a field' |
// | 3 | Esc on the question gives the field back too; asked twice in a row, still the field | 'asked from a field' |
// | 4 | Asked with the Cancel button, which the question replaces: Keep editing gives the text field used last, never the main button; an Enter right behind it sends nothing | 'asked from Cancel' |
// | 5 | A field clicked while the question stands keeps the focus when the question goes | 'a field clicked under the question' |
//
// An autoFocus never takes the focus from a field being typed in, so the dialog's question stood there while Enter and
// letters went into the text under it; and after Keep editing the focus stood on Cancel or on the primary button.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { withArrival } from '../../term/prim/arrival';
import { OverlayHost } from '../../term/prim/Overlay';
import { getByRole, semanticsOf } from '../../term/prim/semantics';
import { TextField } from '../forms/fields';
import { Button } from '../controls/Button';
import { Dialog } from './Dialog';
import { Drawer } from './Drawer';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; });
const settled = async (): Promise<string> => { await t!.settle(); await new Promise((r) => setTimeout(r, 60)); return t!.settle(); };

const held = { value: '', log: [] as string[] };
function Form({ surface, multiline }: { surface: 'dialog' | 'drawer'; multiline: boolean }) {
  const [v, set] = useState('');
  held.value = v;
  const field = multiline ? <TextField label="Pattern" value={v} onChange={set} autoFocus multiline rows={3} /> : <TextField label="Pattern" value={v} onChange={set} autoFocus />;
  const onOpenChange = (o: boolean): void => { held.log.push(`open:${o}`); };
  return surface === 'dialog'
    ? <Dialog isOpen onOpenChange={onOpenChange} title="Add a rule" primaryLabel="Add this rule to the list" onPrimary={() => held.log.push('add')} dirty={v !== ''}>{field}</Dialog>
    : <Drawer isOpen onOpenChange={onOpenChange} title="Add a rule" resizeKey="test-discard" dirty={v !== ''} primary={<Button variant="primary" onPress={() => held.log.push('add')}>Add this rule to the list</Button>}>{field}</Drawer>;
}

/** Two one-line fields; the first is typed in, the second is there to be clicked. */
const two = { first: '', second: '' };
function TwoFields({ surface }: { surface: 'dialog' | 'drawer' }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  two.first = a;
  two.second = b;
  const fields = <><TextField label="Pattern" value={a} onChange={setA} autoFocus /><TextField label="Second" value={b} onChange={setB} placeholder="second field" /></>;
  const onOpenChange = (o: boolean): void => { held.log.push(`open:${o}`); };
  const dirty = a !== '' || b !== '';
  return surface === 'dialog'
    ? <Dialog isOpen onOpenChange={onOpenChange} title="Add a rule" primaryLabel="Add this rule to the list of rules" onPrimary={() => held.log.push('add')} dirty={dirty}>{fields}</Dialog>
    : <Drawer isOpen onOpenChange={onOpenChange} title="Add a rule" resizeKey="test-discard-two" dirty={dirty} primary={<Button variant="primary" onPress={() => held.log.push('add')}>Add this rule to the list of rules</Button>}>{fields}</Drawer>;
}

for (const surface of ['dialog', 'drawer'] as const) {
  test(`asked from Cancel (${surface}): Keep editing gives the field used last, and an Enter right behind it sends nothing`, async () => {
    held.log = [];
    // The arrival guard is off in tests (test-preload.ts); here it is on, with a clock of its own.
    let now = 1000;
    undo = withArrival(300, () => now);
    t = await drawTest(<FocusRoot><OverlayHost><TwoFields surface={surface} /></OverlayHost></FocusRoot>, { width: 100, height: 30 });
    await settled();
    await t.mockInput.typeText('a');
    await settled();
    const onCancel = (): boolean => getByRole(semanticsOf(t!.renderer as never), 'button', { name: 'Cancel' }).states.focused === true;
    for (let i = 0; i < 8 && !onCancel(); i++) { t.mockInput.pressTab(); await settled(); }
    expect(onCancel()).toBe(true);
    t.mockInput.pressEnter();
    expect(await settled()).toContain('Discard changes?');
    now += 350; // past the guard of the question itself
    t.mockInput.pressEnter();
    await t.settle();
    t.mockInput.pressEnter();
    const f = await settled();
    expect(f, f).not.toContain('Discard changes?');
    expect(held.log).toEqual([]);
    await t.mockInput.typeText('b');
    await settled();
    // Tab went through the second field on its way to Cancel.
    expect(two).toEqual({ first: 'a', second: 'b' });
    expect(held.log).toEqual([]);
  }, 60_000);

  test(`a field clicked under the question (${surface}) keeps the focus when the question goes`, async () => {
    held.log = [];
    t = await drawTest(<FocusRoot><OverlayHost><TwoFields surface={surface} /></OverlayHost></FocusRoot>, { width: 100, height: 30 });
    await settled();
    await t.mockInput.typeText('a');
    await settled();
    t.mockInput.pressEscape();
    const f = await settled();
    expect(f, f).toContain('Discard changes?');
    const rows = f.split('\n');
    const y = rows.findIndex((l) => l.includes('second field'));
    await t.mockMouse.click(rows[y]!.indexOf('second field') + 2, y);
    await settled();
    t.mockInput.pressEscape();
    expect(await settled()).not.toContain('Discard changes?');
    await t.mockInput.typeText('z');
    await settled();
    expect(two).toEqual({ first: 'a', second: 'z' });
    expect(held.log).toEqual([]);
  }, 60_000);

  for (const multiline of [false, true]) {
    test(`asked from a field (${surface}, ${multiline ? 'several rows' : 'one line'}): the question has the keys, and Keep editing gives the field back`, async () => {
      held.log = [];
      t = await drawTest(<FocusRoot><OverlayHost><Form surface={surface} multiline={multiline} /></OverlayHost></FocusRoot>, { width: 100, height: 30 });
      await settled();
      await t.mockInput.typeText('a');
      await settled();
      expect(held.value).toBe('a');
      t.mockInput.pressEscape();
      let f = await settled();
      expect(f, f).toContain('Discard changes?');
      await t.mockInput.typeText('q');
      await settled();
      expect(held.value).toBe('a');
      t.mockInput.pressEnter();
      f = await settled();
      expect(f, f).not.toContain('Discard changes?');
      expect(held.value).toBe('a');
      await t.mockInput.typeText('b');
      await settled();
      expect(held.value).toBe('ab');
      for (let i = 0; i < 2; i++) {
        t.mockInput.pressEscape();
        expect(await settled()).toContain('Discard changes?');
        t.mockInput.pressEscape();
        expect(await settled()).not.toContain('Discard changes?');
      }
      await t.mockInput.typeText('c');
      await settled();
      expect(held.value).toBe('abc');
      expect(held.log).toEqual([]);
    }, 60_000);
  }
}
