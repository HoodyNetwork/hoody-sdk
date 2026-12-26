// SettingsSection.fold in the terminal: "▸ Title" in the card's top line, "▾ Title" open; closed, the content is not drawn.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { SettingsPage } from './Layouts';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });

const sections = [
  { id: 'plain', title: 'Accounts', content: <Text>two accounts</Text> },
  { id: 'fine', title: 'Fine print', fold: true, content: <Text>exact names</Text> },
];

test('further lines of a card (`more`) are drawn after its content, and a link to them marks the card in the menu', async () => {
  const plans = [sections[0]!, { id: 'plans', title: 'Plans', content: <Text>first plan</Text>, more: [{ id: 'second', content: <><Text>second plan</Text><Text>its settings</Text></> }] }];
  t = await drawTest(routed(() => <SettingsPage header={{ title: 'Models' }} sections={plans} />, '/page?section=second').element, { width: 120, height: 24 });
  const frame = await t.settle();
  expect(frame).toMatch(/▌Plans/);
  expect(frame).not.toMatch(/▌Accounts/);
  // One empty row before them and one between their blocks, as the web's spacing gives.
  const lines = frame.split('\n');
  const first = lines.findIndex((l) => l.includes('first plan'));
  expect(first).toBeGreaterThan(-1);
  expect(['second plan', 'its settings'].map((w) => lines.findIndex((l) => l.includes(w)) - first)).toEqual([2, 4]);
});

test('a link to a part of a card brings the part into view, also from the card itself and back', async () => {
  const lines = (name: string) => <>{Array.from({ length: 30 }, (_, i) => <Text key={i}>{`${name} line ${i}.`}</Text>)}</>;
  const plans = [sections[0]!, { id: 'plans', title: 'Plans', content: lines('First'), more: [{ id: 'second', content: lines('Second') }] }, { id: 'last', title: 'Last', content: lines('Third') }];
  const r = routed(() => <SettingsPage header={{ title: 'Models' }} sections={plans} />, '/page?section=second');
  t = await drawTest(r.element, { width: 120, height: 24 });
  const settled = async () => {
    await t!.settle();
    await new Promise((res) => setTimeout(res, 20));
    return t!.settle();
  };
  const go = async (section: string) => {
    await r.router.navigate({ to: '/page', search: { section } } as never);
    return settled();
  };
  let frame = await settled();
  expect(frame).toContain('Second line 0.');
  expect(frame).not.toContain('First line 0.');
  expect(frame).toMatch(/▌Plans/);
  frame = await go('plans');
  expect(frame).toContain('First line 0.');
  expect(frame).not.toContain('Second line 0.');
  frame = await go('second');
  expect(frame).toContain('Second line 0.');
  expect(frame).not.toContain('First line 0.');
  expect(frame).toMatch(/▌Plans/);
});

test('a link to a part whose card comes later is followed then; the card gone again, the page is at its top', async () => {
  const lines = (name: string) => <>{Array.from({ length: 20 }, (_, i) => <Text key={i}>{`${name} line ${i}.`}</Text>)}</>;
  const plans = [{ id: 'plain', title: 'Accounts', content: lines('Account') }, { id: 'plans', title: 'Plans', content: lines('First'), more: [{ id: 'second', content: lines('Second') }] }, { id: 'last', title: 'Last', content: lines('Third') }];
  const faq = { items: Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, q: `Question ${i}?`, a: 'An answer.' })) };
  let show: (on: boolean) => void = () => {};
  function Page() {
    const [on, setOn] = useState(false);
    useEffect(() => { show = setOn; }, []);
    return <SettingsPage header={{ title: 'Models' }} notice={on ? undefined : <Text>Nothing to show</Text>} sections={on ? plans : []} faq={faq} />;
  }
  t = await drawTest(routed(() => <Page />, '/page?section=second').element, { width: 120, height: 24 });
  const settled = async () => {
    await t!.settle();
    await new Promise((res) => setTimeout(res, 20));
    return t!.settle();
  };
  expect(await settled()).toContain('Nothing to show');
  show(true);
  let frame = await settled();
  expect(frame).toContain('Second line 0.');
  expect(frame).not.toContain('First line 0.');
  show(false);
  frame = await settled();
  expect(frame).toContain('Nothing to show');
  expect(frame).toContain('▸ Questions  30');
});

test('a link to a part of a folded card brings the card into view', async () => {
  const lines = <>{Array.from({ length: 30 }, (_, i) => <Text key={i}>{`Account line ${i}.`}</Text>)}</>;
  const cards = [{ id: 'plain', title: 'Accounts', content: lines }, { id: 'fine', title: 'Fine print', fold: true, content: <Text>exact names</Text>, more: [{ id: 'finer', content: <Text>finer names</Text> }] }];
  t = await drawTest(routed(() => <SettingsPage header={{ title: 'Models' }} sections={cards} />, '/page?section=finer').element, { width: 120, height: 24 });
  await t.settle();
  await new Promise((res) => setTimeout(res, 20));
  const frame = await t.settle();
  expect(frame).toContain('▸ Fine print');
  expect(frame).not.toContain('Account line 0.');
});

for (const width of [60, 120]) {
  test(`${width} columns: closed at first, the title opens and closes it, and stands in the card once`, async () => {
    t = await drawTest(routed(() => <SettingsPage header={{ title: 'Models' }} sections={sections} />, '/page').element, { width, height: 24 });
    let frame = await t.settle();
    expect(frame).toContain('▸ Fine print');
    expect(frame).not.toContain('exact names');
    expect(frame).toContain('two accounts');
    expect(frame).not.toMatch(/[▸▾] Accounts/);
    // The menu's current entry, then the fold: the only two stops.
    t.mockInput.pressTab();
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    expect(focusedNode(semanticsOf(t.renderer as never))?.name).toBe('Fine print');
    t.mockInput.pressEnter();
    frame = await t.settle();
    expect(frame).toContain('▾ Fine print');
    expect(frame).toContain('exact names');
    t.mockInput.pressEnter();
    frame = await t.settle();
    expect(frame).toContain('▸ Fine print');
    expect(frame).not.toContain('exact names');
  });
}
