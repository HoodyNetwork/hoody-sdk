// The pickers' focus moves in the terminal (pickerFocus.web.term.ts), without a picker around them: what a control that
// was asked for and not found leaves behind.
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { act, focusedNode, getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { ModelListbox, optionId } from './ModelListbox';
import { usePickerFocus, type PickerFocus } from './pickerFocus.web';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

let pf: PickerFocus;
let toHeading: () => void;
let setRows: (specs: string[]) => void;
function Picker() {
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [specs, set] = useState<string[]>([]);
  pf = usePickerFocus(root);
  toHeading = () => pf.toEl(heading.current);
  setRows = set;
  return (
    <div ref={root}>
      <h3 id="h" ref={heading} tabIndex={-1}>Ready to use</h3>
      <Button onPress={() => undefined}>Outside</Button>
      <ModelListbox id="lb" labelledBy="h" onActivate={() => undefined}
        groups={specs.length ? [{ id: 'g', header: null, label: 'Models', options: specs.map((spec) => ({ spec, label: spec, selected: false })) }] : []} />
    </div>
  );
}
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const focused = () => { const n = focusedNode(tree()); return n ? `${n.role} ${n.name}` : null; };
const settle = async (ms: number) => { await t!.settle(); await new Promise((r) => setTimeout(r, ms)); await t!.settle(); };
const draw = async () => {
  t = await drawTest(<FocusRoot><Picker /></FocusRoot>, { width: 60, height: 20 });
  act(getByRole(tree(), 'button', { name: 'Outside' }), 'focus');
  await settle(20);
};

// mutant: the id was kept until the next move of any kind: the heading asked for much later, and the row drawn again by
// then took the focus in its place, so Enter chose that model.
test('a row asked for and not found is forgotten: a later move to the heading ends on the heading', async () => {
  await draw();
  expect(pf.toId(optionId('lb', 'openai/gpt-5'))).toBe(false);
  await settle(250);
  expect(focused()).toBe('button Outside');
  setRows(['openai/gpt-5', 'openai/o3']);
  await settle(20);
  toHeading();
  await settle(250);
  expect(focused()).toBe('heading Ready to use');
});
