// A field that had the cursor gets it back only when nothing covers it any more: not when a dialog closes under the lock
// screen, not when the lock screen goes while a dialog that opened under it still stands over the page, and not when a dialog
// gives way to another one. A field in a drawer has only this to get it back: the drawer's own scope stays active under them.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { InputRenderable } from '@opentui/core';
import { drawTest } from './testing';
import { Box, FocusRoot, Pressable, Text, TextInput } from './index';
import { Layer, OverlayHost, useLayerCount } from './Overlay';

interface Open { drawer: boolean; dialog: boolean; first: boolean; next: boolean; lock: boolean; tip?: 'tip' | 'popover' | undefined }
let set: (o: Partial<Open>) => void = () => {};

function Page() {
  const [open, setOpen] = useState<Open>({ drawer: false, dialog: false, first: false, next: false, lock: false });
  const [word, setWord] = useState('');
  const [field, setField] = useState('');
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  set = (o) => setOpen((was) => ({ ...was, ...o }));
  return (
    <Box>
      {/* As the app does (App.tsx PageRoot): under a layer that takes the keys the page has no focus. */}
      <FocusRoot active={useLayerCount({ trapping: true }) === 0}>
        <TextInput value={field} onChange={setField} autoFocus />
      </FocusRoot>
      <Text>page field={field}</Text>
      <Text>drawer note={note}</Text>
      <Layer open={open.drawer} kind="modal" place={{ at: 'right', width: 20 }} frameTitle="Drawer" initialFocus="first">
        <TextInput value={note} onChange={setNote} />
      </Layer>
      <Layer open={open.dialog} kind="modal" place={{ at: 'center', width: 24 }} frameTitle="Dialog" initialFocus="first">
        <Pressable>{() => <Text>[Yes]</Text>}</Pressable>
      </Layer>
      <Layer open={open.first} kind="modal" place={{ at: 'center', width: 25 }} frameTitle="First" initialFocus="first">
        <TextInput value={word} onChange={setWord} />
      </Layer>
      <Layer open={open.next}kind="modal" place={{ at: 'center', width: 26 }} frameTitle="Next" initialFocus="first">
        <TextInput value={name} onChange={setName} />
      </Layer>
      <Layer open={!!open.tip} kind={open.tip ?? 'tip'} place={{ at: 'center', width: 22 }}>
        <Text>A hint</Text>
      </Layer>
      <Layer open={open.lock} kind="modal" level="lock" place={{ at: 'center', width: 30 }} frameTitle="Locked" initialFocus="first">
        <Pressable>{() => <Text>[Unlock]</Text>}</Pressable>
      </Layer>
    </Box>
  );
}

async function start() {
  const t = await drawTest(<OverlayHost><Page /></OverlayHost>, { width: 60, height: 16 });
  await t.settle();
  const inField = () => t.renderer.currentFocusedRenderable instanceof InputRenderable;
  /** One change, with the moment a closing layer takes to give the focus back. */
  const now = async (o: Partial<Open>) => {
    set(o);
    await t.settle();
    await new Promise((r) => setTimeout(r, 20));
    await t.settle();
  };
  const type = async (letters: string) => {
    await t.mockInput.typeText(letters);
    await t.settle();
  };
  expect(inField(), 'the page field has the cursor').toBe(true);
  return { t, now, inField, type };
}

test('a dialog that closes under the lock screen gives the page field nothing; unlocked, the field has the cursor again', async () => {
  const { t, now, inField } = await start();
  await now({ dialog: true });
  expect(inField(), 'under the dialog').toBe(false);
  await now({ lock: true });
  await now({ dialog: false });
  expect(inField(), 'behind the lock screen').toBe(false);
  await now({ lock: false });
  expect(inField(), 'unlocked').toBe(true);
  t.renderer.destroy();
});

test('the lock screen that goes from over a dialog leaves the page field without the cursor; the dialog gives it back', async () => {
  const { t, now, inField } = await start();
  await now({ lock: true });
  await now({ dialog: true });
  await now({ lock: false });
  expect(inField(), 'behind the dialog').toBe(false);
  await now({ dialog: false });
  expect(inField(), 'the dialog closed').toBe(true);
  t.renderer.destroy();
});

// The cursor itself is asked for, not only where typed letters go: a letter brings the cursor along to the field it is for, so
// letters alone would hide a lost cursor (which a person sees, and a paste misses).
test("a dialog with a field over a drawer gives way to another one: the drawer's field gets its cursor back after that one", async () => {
  const { t, now, type } = await start();
  const cursor = () => t.renderer.currentFocusedRenderable;
  await now({ drawer: true });
  const note = cursor();
  await type('a');
  expect(t.captureCharFrame()).toContain('drawer note=a');
  await now({ first: true });
  expect(cursor() === note, 'under the first dialog').toBe(false);
  await now({ first: false, next: true });
  expect(cursor() === note, 'under the second').toBe(false);
  await now({ next: false });
  expect(cursor() === note, 'both closed').toBe(true);
  t.renderer.destroy();
});

test("the lower of two dialogs over a drawer closes, also under the lock screen: the drawer's field gets its cursor back once the other one is closed", async () => {
  for (const locked of [false, true]) {
    const { t, now } = await start();
    const cursor = () => t.renderer.currentFocusedRenderable;
    await now({ drawer: true });
    const note = cursor();
    await now({ first: true });
    await now({ next: true });
    if (locked) await now({ lock: true });
    await now({ first: false });
    if (locked) await now({ lock: false });
    expect(cursor() === note, `under the other dialog (locked: ${locked})`).toBe(false);
    await now({ next: false });
    expect(cursor() === note, `closed (locked: ${locked})`).toBe(true);
    t.renderer.destroy();
  }
});

test('a hint pinned open takes the keys from the page field; closed, the field has its cursor again', async () => {
  const { t, now, inField } = await start();
  await now({ tip: 'tip' });
  expect(inField(), 'a hint takes no keys').toBe(true);
  await now({ tip: 'popover' });
  expect(inField(), 'pinned').toBe(false);
  await now({ tip: undefined });
  expect(inField(), 'closed').toBe(true);
  t.renderer.destroy();
});

// The lock screen has the page's field to give back already: the drawer's comes beside it, not in place of it nor lost.
test("a drawer and a dialog over it both open under the lock screen, the dialog closes there: unlocked, the drawer's field has its cursor, and the page's after it", async () => {
  const { t, now } = await start();
  const cursor = () => t.renderer.currentFocusedRenderable;
  const field = cursor();
  await now({ lock: true });
  await now({ drawer: true });
  const note = cursor();
  expect(note instanceof InputRenderable && note !== field, "the drawer's field").toBe(true);
  await now({ first: true });
  await now({ first: false });
  await now({ lock: false });
  expect(cursor() === note, 'unlocked').toBe(true);
  await now({ drawer: false });
  expect(cursor() === field, 'the drawer closed').toBe(true);
  t.renderer.destroy();
});
