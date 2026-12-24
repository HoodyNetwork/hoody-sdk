// SpeedBars in the terminal: "▂▄___" after the name of Hoody Free and of no other model, "Speed: 2 of 5" for a reader, and
// no stop of its own, alone, inside a button and in the model list's row.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { semanticsOf } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { ModelListbox } from '../pickers/ModelListbox';
import { SpeedBars } from './SpeedBars';

const FREE = 'hoody-ai/hoody-free';
type Nodes = ReturnType<typeof semanticsOf>;
const all = (nodes: Nodes): Nodes => nodes.flatMap((n) => [n, ...all(n.children)]);

test('alone: the bars as text, named by the speed; nothing to stop at', async () => {
  const t = await drawTest(<SpeedBars spec={FREE} onOwn={() => {}} />, { width: 40, height: 3 });
  expect(await t.settle()).toContain('▂▄___');
  const nodes = all(semanticsOf(t.renderer as never));
  expect(nodes.map((n) => n.name)).toContain('Speed: 2 of 5');
  expect(nodes.some((n) => n.role === 'button')).toBe(false);
});

test('in a button: one space after the name, the button keeps its own name and is described by the speed', async () => {
  const t = await drawTest(<Button aria-label="Model: Hoody Free" aria-describedby="w">Hoody Free<SpeedBars spec={FREE} within wordsId="w" /></Button>, { width: 60, height: 3 });
  expect(await t.settle()).toContain('Hoody Free ▂▄___');
  const b = all(semanticsOf(t.renderer as never)).find((n) => n.role === 'button');
  expect(b?.name).toBe('Model: Hoody Free');
  expect(b?.description).toContain('Speed: 2 of 5');
});

test('in the model list: only the row of Hoody Free, on its one line', async () => {
  const options = [
    { spec: FREE, label: 'Hoody Free', selected: true, tags: ['Current', 'Recommended'] },
    { spec: 'hoody-ai/hoody-fast', label: 'Hoody Fast', selected: false },
  ];
  const t = await drawTest(<ModelListbox id="m" labelledBy="h" groups={[{ id: 'g', label: 'Hoody AI', header: null, options }]} onActivate={() => {}} />, { width: 60, height: 8 });
  const f = await t.settle();
  expect(f).toMatch(/Hoody Free ▂▄___ +Current · Recommended/);
  expect(f.split('▂▄___')).toHaveLength(2);
  const rows = all(semanticsOf(t.renderer as never)).filter((n) => n.role === 'option');
  expect(rows.map((n) => /Speed: 2 of 5/.test(n.description ?? ''))).toEqual([true, false]);
});
