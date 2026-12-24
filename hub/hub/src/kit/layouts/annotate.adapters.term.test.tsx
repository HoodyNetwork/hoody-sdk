// The annotation form in the terminal, as on the web (annotate.adapters.test.tsx): a theme's arrangement orders and
// leaves out a SettingsPage's sections and picks its nav; on a RailPane it leaves the foot out and puts the nav at the
// bottom; on a WizardPage it leaves a named slot out. Without an arrangement every prop is as given.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import type { ArrangedSlots } from './annotate';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { SettingsPage, WizardPage } from './Layouts';
import { RailPane } from './RailPane';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });

const arr = (slots: Record<string, string[]>, variant?: string): ArrangedSlots => ({
  slots: Object.fromEntries(Object.entries(slots).map(([k, ids]) => [k, ids.map((block) => ({ block }))])),
  ...(variant !== undefined ? { variant } : {}),
});
const draw = async (node: () => React.ReactNode, w: number, h: number) => {
  t = await drawTest(routed(node, '/page').element, { width: w, height: h });
  return t.settle();
};
const again = () => { t?.renderer.destroy(); t = null; __resetKeptScroll(); };

const sections = [
  { id: 'name', title: 'Name', content: <Text>Name body</Text>, block: 'x.name' },
  { id: 'reply', title: 'Auto-reply', content: <Text>Reply body</Text>, block: 'x.reply' },
  { id: 'own', title: 'Signature', content: <Text>Own body</Text> },
];

test('SettingsPage: as given without an arrangement; a theme reorders, leaves one out and picks the strip', async () => {
  const page = (a: ArrangedSlots | null) => () => <SettingsPage header={{ title: 'Mailbox' }} sections={sections} notice={<Text>THE NOTICE</Text>} arrangement={a} blocks={{ notice: 'x.notice' }} />;
  const plain = await draw(page(null), 160, 40);
  expect(plain).toContain('Name body');
  expect(plain).toContain('THE NOTICE');
  expect(plain.split('\n').some((l) => /Name/.test(l) && /Auto-reply/.test(l))).toBe(false);
  again();
  const themed = await draw(page(arr({ sections: ['x.reply'] }, 'strip')), 160, 40);
  expect(themed).not.toContain('Name body');
  expect(themed).not.toContain('THE NOTICE');
  expect(themed.indexOf('Reply body')).toBeLessThan(themed.indexOf('Own body'));
  expect(themed.split('\n').some((l) => /Auto-reply/.test(l) && /Signature/.test(l))).toBe(true);
});

test('RailPane: a theme leaves the foot out and puts the nav under the list', async () => {
  const rail = (a: ArrangedSlots | null) => () => (
    <RailPane label="Mail" nav={<Text>THE NAV</Text>} foot={<Text>THE FOOT</Text>} arrangement={a} blocks={{ nav: 'x.nav', foot: 'x.foot' }}>
      <Text>THE LIST</Text>
    </RailPane>
  );
  const plain = await draw(rail(null), 40, 16);
  expect(plain).toContain('THE FOOT');
  expect(plain.indexOf('THE NAV')).toBeLessThan(plain.indexOf('THE LIST'));
  again();
  const themed = await draw(rail(arr({ nav: ['x.nav'] }, 'nav-bottom')), 40, 16);
  expect(themed).not.toContain('THE FOOT');
  expect(themed.indexOf('THE NAV')).toBeGreaterThan(themed.indexOf('THE LIST'));
});

test('WizardPage: a theme leaves a named slot out', async () => {
  const steps = [{ id: 'what', label: 'What' }, { id: 'check', label: 'Check' }];
  const page = (a: ArrangedSlots | null) => () => (
    <WizardPage header={{ title: 'New thing' }} steps={steps} current={0} summary={<Text>THE SUMMARY</Text>} arrangement={a} blocks={{ summary: 'x.summary', children: 'x.main' }}>
      <Text>THE STEP</Text>
    </WizardPage>
  );
  const plain = await draw(page(null), 160, 30);
  expect(plain).toContain('THE SUMMARY');
  again();
  const themed = await draw(page(arr({ main: ['x.main'] })), 160, 30);
  expect(themed).toContain('THE STEP');
  expect(themed).not.toContain('THE SUMMARY');
});
