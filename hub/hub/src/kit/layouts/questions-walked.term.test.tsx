// Walking the settings menu onto Questions leaves them closed. That holds for the walk's own address only: once the address
// has named another section, a link that names the questions opens them, as on the web.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '../../term/prim';
import { SettingsPage } from './Layouts';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });

const SECTIONS = [
  { id: 'profile', title: 'Profile', content: <Text>name and email</Text> },
  { id: 'security', title: 'Security', content: <Text>password</Text> },
];
const FAQ = { items: [{ id: 'what', q: 'What is it?', a: 'A key.' }] };
const rest = () => new Promise((r) => setTimeout(r, 20));

test.each([['another section', '/page?section=security'], ['no section', '/page']])('walked onto Questions, then the address names %s, then the questions: they open', async (_name, between) => {
  const r = routed(() => <SettingsPage header={{ title: 'Account' }} sections={SECTIONS} faq={FAQ} />, '/page');
  t = await drawTest(r.element, { width: 120, height: 30 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  for (let i = 0; i < 2; i++) { t.mockInput.pressKey('j'); await t.settle(); await rest(); }
  expect((r.router.state.location.search as Record<string, string>).section).toBe('faq');
  expect(await t.settle()).toContain('▸ Questions  1');
  for (const href of [between, '/page?section=faq']) {
    await r.router.navigate({ href } as never);
    await t.settle();
    await rest();
  }
  expect(await t.settle()).toContain('▾ Questions  1');
});
