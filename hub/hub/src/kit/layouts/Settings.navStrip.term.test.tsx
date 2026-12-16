// SettingsPage nav="strip" in a terminal: the sections strip at every width, never the rail column beside them.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { SettingsPage } from './Layouts';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });

const sections = [
  { id: 'name', title: 'Name', content: <Text>Name body</Text> },
  { id: 'reply', title: 'Auto-reply', content: <Text>Reply body</Text> },
];

async function frame(nav?: 'rail' | 'strip') {
  const r = routed(() => <SettingsPage header={{ title: 'Mailbox' }} sections={sections} nav={nav} />, '/page');
  t = await drawTest(r.element, { width: 160, height: 30 });
  return t.settle();
}

test('wide, the default draws the rail column; nav="strip" the strip, Name and Auto-reply on one row', async () => {
  const rail = await frame();
  expect(rail.split('\n').some((l) => /Name/.test(l) && /Auto-reply/.test(l))).toBe(false);
  t?.renderer.destroy(); t = null; __resetKeptScroll();
  const strip = await frame('strip');
  expect(strip.split('\n').some((l) => /Name/.test(l) && /Auto-reply/.test(l))).toBe(true);
});
