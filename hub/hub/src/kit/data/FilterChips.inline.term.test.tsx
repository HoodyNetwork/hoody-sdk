// A chip inside the Filters popover (the narrow toolbar) folds from the keyboard: Enter or Space on its own header toggles
// it, and Esc on an open one folds it before the popover around it closes.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { FiltersButton, type FilterChip } from './FilterChips';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Bar() {
  const [v, setV] = useState<string | undefined>(undefined);
  const filters: FilterChip[] = [{ id: 'state', label: 'State', kind: 'single', value: v, onChange: setV, options: [{ value: 'running', label: 'Running' }, { value: 'stopped', label: 'Stopped' }] }];
  return <FocusRoot><OverlayHost><FiltersButton filters={filters} /></OverlayHost></FocusRoot>;
}
const step = async (fn: () => void): Promise<string> => { fn(); return t!.settle(); };
const esc = async (): Promise<string> => { t!.mockInput.pressEscape(); await new Promise((r) => setTimeout(r, 120)); return t!.settle(); };

async function openChip(): Promise<string> {
  t = await drawTest(<Bar />, { width: 60, height: 16 });
  await t.settle();
  await step(() => t!.mockInput.pressTab());
  await step(() => t!.mockInput.pressEnter()); // Filters opens, the focus goes to State
  return await step(() => t!.mockInput.pressEnter()); // State opens its options inline
}

const shiftTab = () => step(() => t!.mockInput.pressTab({ shift: true }));

test('Enter on an open inline chip folds it; Enter again opens it', async () => {
  let f = await openChip();
  expect(f, f).toContain('( ) Running');
  f = await shiftTab(); // back on the chip's own header
  expect(f, f).toContain('( ) Running'); // still open
  f = await step(() => t!.mockInput.pressEnter());
  expect(f, f).not.toContain('( ) Running'); // folded
  expect(f, f).toContain('State ▾');
  f = await step(() => t!.mockInput.pressEnter());
  expect(f, f).toContain('( ) Running'); // and open again
}, 30_000);

test('Esc on an open inline chip folds only the chip: the Filters popover stays', async () => {
  await openChip();
  await shiftTab();
  let f = await esc();
  expect(f, f).not.toContain('( ) Running');
  expect(f, f).toContain('State ▾'); // the popover is still there
  f = await esc();
  expect(f, f).not.toContain('State ▾'); // a second Esc closes the popover
}, 30_000);
