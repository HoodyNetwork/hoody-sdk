// A dialog whose Enter in a field is its primary action (a non-danger Dialog, primary Save) holding a Combobox: Tab from
// the Combobox with its suggestions open to Cancel, then Enter, must be Cancel's, never Save and never a pick.
//   - With a redraw between Tab and Enter: closing the suggestions (a tip layer) gives the engine focus back only to an
//     input the page did not take it from (Overlay.ts useEntry). The page took it here (the focus moved on to Cancel), so
//     the dialog does not read Enter as typed in a field.
//   - In one read (no redraw, the terminal burst class): today the suggestions' list, a tip that sees keys first, takes
//     the Enter and picks Alpha.
// Shape: Dialog "Pick one" > Combobox "Pick" (Alpha, Charlie), "a" typed to open the list.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Combobox } from '../forms/more';
import type { Option } from '../forms/more.pure';
import { Dialog } from './Dialog';

const opts: Option[] = [
  { value: 'a', label: 'Alpha' },
  { value: 'c', label: 'Charlie' },
];

function picker(log: string[]) {
  return function P() {
    const [v, setV] = useState<string | undefined>();
    return (
      <FocusRoot><OverlayHost>
        <Dialog isOpen onOpenChange={(open) => { if (!open) log.push('cancel'); }} title="Pick one" primaryLabel="Save" onPrimary={() => log.push('save')}>
          <Combobox label="Pick" options={opts} value={v} onChange={(x) => { log.push(`pick ${x}`); setV(x); }} />
        </Dialog>
      </OverlayHost></FocusRoot>
    );
  };
}

test('Tab from open Combobox suggestions to Cancel, a redraw, Enter: Cancel, not Save', async () => {
  const log: string[] = [];
  const P = picker(log);
  const t = await drawTest(<P />, { width: 70, height: 20 });
  let f = await t.settle();
  expect(f).toContain('Pick one');
  // The dialog opens on its first field, the Combobox: typing opens its suggestions.
  await t.mockInput.typeText('a');
  f = await t.settle();
  expect(f).toContain('Alpha');
  // Tab: the focus leaves the Combobox (the suggestions close) for Cancel; the redraw and the close's timer both run.
  t.mockInput.pressTab();
  await t.settle();
  await new Promise((r) => setTimeout(r, 20));
  f = await t.settle();
  expect(f).not.toContain('Charlie');
  t.mockInput.pressEnter();
  await t.settle();
  expect(log).toEqual(['cancel']);
  t.renderer.destroy();
});

test.todo('one read: Tab from open Combobox suggestions to Cancel, then Enter: Cancel, nothing picked');
