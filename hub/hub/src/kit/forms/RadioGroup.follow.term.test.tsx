// A radio group taller than the view around it, in the terminal: the scroll follows the row the arrows are on, so nobody presses one
// that is not on screen. A group that fits is shown whole, as before.
import { afterEach, expect, test } from 'bun:test';
import { FocusRoot, Scroll, Text } from '../../term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { RadioGroup } from './more';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const names = (n: number) => Array.from({ length: n }, (_, i) => `Choice ${String(i + 1).padStart(2, '0')}`);
function Page({ n, got }: { n: number; got: string[] }) {
  return (
    <FocusRoot>
      <Scroll followFocus grow={1} shrink={1}>
        <Text>Above the group</Text>
        <RadioGroup<string> label="Account" options={names(n).map((x) => ({ value: x, label: x }))} value="Choice 01" arrowsMove onChange={(v) => got.push(v)} />
      </Scroll>
    </FocusRoot>
  );
}

test('the row the arrows are on is in view, down to the last and back to the first; nothing is chosen by walking', async () => {
  const got: string[] = [];
  t = await drawTest(<Page n={20} got={got} />, { width: 40, height: 8 });
  t.mockInput.pressTab();
  await t.settle();
  for (const name of names(20).slice(1)) {
    t.mockInput.pressArrow('down');
    expect(await t.settle()).toContain(name);
  }
  for (const name of names(20).slice(0, 19).reverse()) {
    t.mockInput.pressArrow('up');
    expect(await t.settle()).toContain(name);
  }
  expect(got).toEqual([]);
}, 60_000);

test('a group that fits stays whole in view', async () => {
  t = await drawTest(<Page n={4} got={[]} />, { width: 40, height: 10 });
  t.mockInput.pressTab();
  for (let i = 0; i < 3; i += 1) t.mockInput.pressArrow('down');
  const frame = await t.settle();
  for (const name of names(4)) expect(frame).toContain(name);
});
