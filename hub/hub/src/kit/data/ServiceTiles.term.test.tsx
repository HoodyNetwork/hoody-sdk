// ServiceTiles in the terminal: one line per service, its name a button, its line after it; one that is off says so.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { act, getByRole, semanticsOf } from '../../term/prim/semantics';
import { ServiceTiles } from './ServiceTiles';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

test('a named list, a line per service in order, and a press says which one', async () => {
  const pressed: string[] = [];
  t = await drawTest(
    <FocusRoot>
      <ServiceTiles label="Services" layout="beside" onPress={(id) => pressed.push(id)} items={[
        { id: 'drive', name: 'Google Drive', line: 'With a token', mark: null },
        { id: 'box', name: 'Box', mark: null, isDisabled: true },
      ]} />
    </FocusRoot>,
    { width: 60, height: 4 },
  );
  const f = (await t.settle()).split('\n');
  expect(f[0]).toMatch(/Google Drive.*With a token/);
  expect(f[1]).toContain('Box');
  const tree = semanticsOf(t.renderer as never);
  getByRole(tree, 'list', { name: 'Services' });
  expect(getByRole(tree, 'button', { name: 'Box' }).states.disabled).toBe(true);
  act(getByRole(tree, 'button', { name: 'Google Drive' }), 'press');
  await t.settle();
  expect(pressed).toEqual(['drive']);
});
