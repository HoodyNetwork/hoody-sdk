// NumberField in the terminal says when it gets the focus and when it loses it, as the web field does (Domains > Point asks
// it, so that digits still being typed are not replaced). Its place would be src/kit/forms/.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { NumberField } from './more';

test('it says when it gets the focus and when it loses it', async () => {
  const said: boolean[] = [];
  const t = await drawTest(
    <FocusRoot>
      <NumberField label="Port" value={80} onFocusChange={(on) => said.push(on)} autoFocus />
      <NumberField label="Other" value={1} />
    </FocusRoot>, { width: 60, height: 12 });
  await t.settle();
  expect(said).toEqual([true]);
  t.mockInput.pressTab();
  await t.settle();
  expect(said).toEqual([true, false]);
  t.renderer.destroy();
});
