// HeaderReadout in the terminal (HeaderReadout.term.tsx), drawn alone and in a PageHeader's actions beside the primary.
// HeaderReadout.scenario.ts holds what both platforms share (the named group, the note, reading, a failed read and its
// retry); these hold the terminal's frame:
//   - one line, "Balance $44.00"; a note after it on the same line
//   - warn and pending read without colour: the warning mark (!) or the pending mark (◷) leads the line
//   - reading: the label and a short dotted placeholder, never the value; the group busy
//   - a failed read: the error mark, the message and "Try again", a focusable button (off while retrying)
//   - in a PageHeader: on the title's row before the primary when it fits; on the row under the title when it does not
import { afterEach, expect, test } from 'bun:test';
import type { ReactElement } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { routed } from './termHarness';
import { HeaderReadout } from './HeaderReadout';
import { PageHeader } from './PageHeader';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

async function frame(node: () => ReactElement, width = 60, height = 8): Promise<string[]> {
  const { element } = routed(node);
  t = await drawTest(element, { width, height });
  await t.settle();
  return (await t.settle()).split('\n').map((l) => l.trimEnd());
}
const tree = () => semanticsOf(t!.renderer as never);

test('the figure is one line, "Balance $44.00", with no mark and no button', async () => {
  const lines = await frame(() => <HeaderReadout label="Balance" value="$44.00" aria-label="Wallet balance" />);
  expect(lines[0]).toBe('Balance $44.00');
  expect(lines.slice(1).join('').trim()).toBe('');
  expect(queryAllByRole(tree(), 'group').map((n) => n.name)).toEqual(['Wallet balance']);
  expect(queryAllByRole(tree(), 'button')).toEqual([]);
});

test('a note follows the figure on the same line; where the line cannot hold both it goes under the figure', async () => {
  const lines = await frame(() => <HeaderReadout label="Balance" value="$44.00" note="Next renewal $12.00 on Dec 9" aria-label="Wallet balance" />);
  expect(lines[0]).toBe('Balance $44.00  Next renewal $12.00 on Dec 9');
  t?.renderer.destroy(); t = null;
  const narrow = await frame(() => <HeaderReadout label="Balance" value="$44.00" note="Next renewal $12.00 on Dec 9" aria-label="Wallet balance" />, 30);
  expect(narrow[0]).toBe('Balance $44.00');
  expect(narrow[1]).toBe('Next renewal $12.00 on Dec 9');
});

test('warn leads with the warning mark and keeps its note: it reads without colour', async () => {
  const lines = await frame(() => <HeaderReadout label="Balance" value="$4.50" tone="warn" note="Low · Next renewal $12.00 on Dec 9" aria-label="Wallet balance" />);
  expect(lines[0]).toBe('! Balance $4.50  Low · Next renewal $12.00 on Dec 9');
});

test('pending leads with the pending mark', async () => {
  const lines = await frame(() => <HeaderReadout label="Balance" value="$44.00" tone="pending" note="Top-up pending" aria-label="Wallet balance" />);
  expect(lines[0]).toBe('◷ Balance $44.00  Top-up pending');
});

test('reading: the label and a short placeholder, never the value; the group is busy and says it is reading', async () => {
  const lines = await frame(() => <HeaderReadout label="Balance" value="$44.00" loading loadingLabel="Reading balance…" aria-label="Wallet balance" />);
  expect(lines[0]).toBe('Balance ····');
  expect(lines.join('\n')).not.toContain('$44.00');
  const g = queryAllByRole(tree(), 'group');
  expect(g.map((n) => [n.name, n.states?.busy])).toEqual([['Wallet balance', true]]);
  expect(JSON.stringify(tree())).toContain('Reading balance…');
});

test('a failed read: the error mark, the message and a focusable Try again in place of the figure', async () => {
  let calls = 0;
  const lines = await frame(() => <HeaderReadout label="Balance" value="$44.00" error="Balance unavailable" onRetry={() => { calls++; }} retryLabel="Try again" aria-label="Wallet balance" />);
  expect(lines[0]).toMatch(/^✗ Balance unavailable +Try again/);
  expect(lines.join('\n')).not.toContain('$44.00');
  const [b] = queryAllByRole(tree(), 'button');
  expect(b?.name).toBe('Try again');
  expect(b?.states?.disabled ?? false).toBe(false);
  expect(queryAllByRole(tree(), 'alert')).toHaveLength(1);
  expect(JSON.stringify(queryAllByRole(tree(), 'alert')[0])).toContain('Balance unavailable');
  expect(calls).toBe(0);
});

test('while the retry runs Try again is off; without onRetry there is none', async () => {
  await frame(() => <HeaderReadout label="Balance" error="Balance unavailable" onRetry={() => undefined} retryLabel="Try again" retrying aria-label="Wallet balance" />);
  expect(queryAllByRole(tree(), 'button').map((n) => [n.name, n.states?.disabled])).toEqual([['Try again', true]]);
  t?.renderer.destroy(); t = null;
  const lines = await frame(() => <HeaderReadout label="Balance" error="Balance unavailable" aria-label="Wallet balance" />);
  expect(lines[0]).toBe('✗ Balance unavailable');
  expect(queryAllByRole(tree(), 'button')).toEqual([]);
});

const header = () => (
  <PageHeader
    title="Plans & Billing"
    actions={<HeaderReadout label="Balance" value="$4.50" tone="warn" note="Low · Next renewal $12.00 on Dec 9" aria-label="Wallet balance" />}
    primary={{ label: 'Add funds', onPress: () => undefined }}
    primaryAsFab={false}
  />
);

test('in a wide PageHeader the figure and its note stand on the title row before the primary: no row is added', async () => {
  const lines = await frame(header, 120, 10);
  const row = lines.find((l) => l.includes('Plans & Billing'))!;
  expect(row).toContain('! Balance $4.50  Low · Next renewal $12.00 on Dec 9');
  expect(row).toContain('Add funds');
  expect(row.indexOf('! Balance $4.50')).toBeLessThan(row.indexOf('Add funds'));
  expect(lines.filter((l) => l.trim() !== '')).toHaveLength(1);
});

test('the same through a page part that wraps the figure (the header never needs to know what its action is)', async () => {
  const Wrapped = () => <HeaderReadout label="Balance" value="$4.50" tone="warn" note="Low · 1 server on hold unpaid" aria-label="Wallet balance" />;
  const lines = await frame(() => <PageHeader title="Plans & Billing" actions={<Wrapped />} primary={{ label: 'Add funds', onPress: () => undefined }} primaryAsFab={false} />, 80, 10);
  const row = lines.find((l) => l.includes('Plans & Billing'))!;
  expect(row).toContain('! Balance $4.50  Low · 1 server on hold unpaid');
  expect(row).toContain('Add funds');
});

test('in a narrow PageHeader the figure, its note and the primary go under the title, every word whole', async () => {
  const lines = await frame(header, 50, 10);
  const ti = lines.findIndex((l) => l.includes('Plans & Billing'));
  expect(lines[ti]).not.toContain('Balance');
  const fi = lines.findIndex((l) => l.includes('! Balance $4.50'));
  expect(fi).toBeGreaterThan(ti);
  const under = lines.slice(fi).join('\n');
  expect(under).toContain('Low · Next renewal $12.00 on Dec 9');
  expect(under).toContain('Add funds');
});
