// SettingsSection `hidden`: the terminal page leaves a hidden section out of its body and its rail, as the web does
// (a section this reader has no use for, such as an owner's own settings shown to a member).
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { SettingsPage } from './Layouts';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });

test('a hidden section is drawn neither in the page nor in its rail', async () => {
  const sections = [
    { id: 'name', title: 'Display name', content: <Text>Name body</Text> },
    { id: 'owner', title: 'Owner only', hidden: true, content: <Text>Owner body</Text> },
    { id: 'share', title: 'Sharing', content: <Text>Share body</Text> },
  ];
  const r = routed(() => <SettingsPage header={{ title: 'Mailbox' }} sections={sections} />, '/page');
  t = await drawTest(r.element, { width: 120, height: 30 });
  const f = await t.settle();
  expect(f).toContain('Display name');
  expect(f).toContain('Sharing');
  expect(f).toContain('Share body');
  expect(f).not.toContain('Owner only');
  expect(f).not.toContain('Owner body');
});
