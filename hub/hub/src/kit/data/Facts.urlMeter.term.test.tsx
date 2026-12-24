// Facts in the terminal: an address value is the kit's address link (ExtLink, as on the web): it is a link, and the
// kit's one secret rule masks an id in it whatever its encoding. A spec row's meter gets the row's room, so it is drawn
// beside its words when there is room for it (the words alone when there is not).
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { Facts } from './Display';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

test('an address holding a percent-encoded id never shows it, and an address is a link', async () => {
  // The id 0123456789abcdef01234567 with its MIDDLE digit encoded (c = %63): no 24 hex digits stand in a row as written
  // (12, then 13), so only a rule that undoes the encoding finds the id.
  t = await drawTest(
    <FocusRoot><Facts layout="spec" columns={1} items={[
      { label: 'Hook', value: '', url: 'https://hooks.example.org/in/0123456789ab%63def01234567' },
      { label: 'Docs', value: '', url: 'https://docs.example.org/start' },
    ]} /></FocusRoot>,
    { width: 80, height: 8 },
  );
  const f = await t.settle();
  const hook = f.split('\n').find((l) => l.includes('Hook'))!;
  for (const part of ['0123456789ab', 'def01234567', '%63']) expect(f).not.toContain(part);
  expect(hook).toContain('https://••••');
  expect(f).toContain('docs.example.org/start');
  const tree = semanticsOf(t.renderer as never);
  // The spoken names: the masked address names its control with the mask, never the address.
  const named = [...queryAllByRole(tree, 'link'), ...queryAllByRole(tree, 'button')].map((n) => n.name ?? '');
  for (const part of ['0123456789ab', 'def01234567', '%63']) expect(named.some((n) => n.includes(part))).toBe(false);
  expect(named.some((n) => n.startsWith('https://••••'))).toBe(true);
  expect(queryAllByRole(tree, 'link').some((n) => /docs\.example\.org/.test(n.name ?? ''))).toBe(true);
});

test('a web address that does not fit half the room stays on one line: the facts take one column', async () => {
  const items = [
    { label: 'Computer', value: 'atlas' },
    { label: 'Web address', value: '', url: 'https://www.ada.dev', copy: 'www.ada.dev' },
    { label: 'Port', value: '3000' },
    { label: 'The domain itself', value: 'www only' },
  ];
  t = await drawTest(<FocusRoot><Facts items={items} /></FocusRoot>, { width: 77, height: 8 });
  const lines = (await t.settle()).split('\n');
  expect(lines[0]).toMatch(/^Computer\s+atlas\s*$/);
  expect(lines[1]).toMatch(/^Web address\s+https:\/\/www\.ada\.dev ⇗\s+\[copy\]\s*$/);
  expect(lines[3]).toMatch(/^The domain itself\s+www only\s*$/);
  t.renderer.destroy();
  // With the room for it the two columns stay.
  t = await drawTest(<FocusRoot><Facts items={items} /></FocusRoot>, { width: 110, height: 8 });
  expect((await t.settle()).split('\n')[1]).toMatch(/^Web address\s+https:\/\/www\.ada\.dev ⇗\s+\[copy\]\s+The domain itself\s+www only/);
});

test('a spec row with a meter draws the meter beside its words when the row has room', async () => {
  t = await drawTest(
    <FocusRoot><Facts layout="spec" columns={1} items={[{ label: 'Storage', value: '2 GB of 10 GB', meter: { value: 20, label: 'Storage used' } }]} /></FocusRoot>,
    { width: 80, height: 6 },
  );
  const f = await t.settle();
  const line = f.split('\n').find((l) => l.includes('Storage'))!;
  expect(line).toContain('2 GB of 10 GB');
  expect(line).toMatch(/[█▏▎▍▌▋▊▉░▒▓■□━─]{3,}/);
});
