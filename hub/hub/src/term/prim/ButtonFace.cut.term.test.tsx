// ButtonFace.ts: a button cut to its room. A cut face is drawn as one Text cut whole (its first letters kept, "[保…").
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Room enough: the face is drawn whole | 'an uncut button is whole' |
// | 2 | Three cells: a letter stays | 'three cells: a letter stays' |
// | 3 | A primary in two cells is not blank | 'a two-cell primary is not blank' |
// | 4 | A wide label in four cells keeps its first character ("[保…", never "[…]") | 'a wide label cut to four cells keeps its first character' |
// | 5 | Still to do: a cut button keeps both brackets ("[words…]") | test.todo |
//
// Still to do: a cut button keeps both brackets. The create drawer's Hoody AI help button in its narrow label column
// reads "[How to use Hoody AI from y…" with no closing bracket. A face that keeps both ends must still keep a letter of a
// wide label: cutting the words with clipCells drew "[…]" for a four-cell 保存, where this face draws "[保…".
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from './testing';
import { Box, FocusRoot } from './index';
import { Button } from '../../kit/controls/Button';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const WORDS = 'How to use Hoody AI from your computer';
const draw = async (node: React.ReactNode, w: number) => {
  // A column of fixed width, as the create drawer's label column that cut the help button.
  t = await drawTest(<FocusRoot><Box width={w} dir="column">{node}</Box></FocusRoot>, { width: 60, height: 4 });
  await t.settle(); await new Promise((r) => setTimeout(r, 30)); return (await t.settle()).split('\n')[0]!.trimEnd();
};

test('an uncut button is whole', async () => {
  expect(await draw(<Button onPress={() => {}}>Save</Button>, 21)).toBe('[Save]');
  t?.renderer.destroy();
  expect(await draw(<Button variant="primary" onPress={() => {}}>Save</Button>, 21)).toBe(' Save');
});

test('three cells: a letter stays', async () => {
  expect(await draw(<Button onPress={() => {}}>{WORDS}</Button>, 3)).toMatch(/^\[H/);
});

test('a two-cell primary is not blank', async () => {
  expect((await draw(<Button variant="primary" onPress={() => {}}>Save</Button>, 2)).trim()).not.toBe('');
});

test('a wide label cut to four cells keeps its first character', async () => {
  const l = await draw(<Button onPress={() => {}}>保存</Button>, 4);
  expect(l).toContain('保');
  expect(l).not.toContain('[…]');
});

test.todo('a cut button keeps both brackets: "[How to use Hoody A…]"');
test.todo('a cut primary keeps its pads, a cut off-and-focused button both brackets, a cut through a shortcut both brackets');
