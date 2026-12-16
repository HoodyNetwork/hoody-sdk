// DashboardPage `cardMin` (terminal only): a page may ask for wider cards than the kit's least width (DASH_CARD_MIN, 38
// columns); without it every page keeps 38. The Email page's Usage asks for 44 so two cards never share 80 columns.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { DashboardPage, Widget } from './Layouts';
import { DASH_CARD_MIN, dashTracks } from './termBreaks';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });
const draw = async (node: () => React.ReactNode, w: number, h: number) => {
  t = await drawTest(routed(node, '/page').element, { width: w, height: h });
  return await t.settle();
};
const w = (n: string) => <Widget key={n} title={n} size="s"><Text>{`${n} body`}</Text></Widget>;

test('dashTracks: 38 columns a card by default; a given least width is honoured', () => {
  expect(DASH_CARD_MIN).toBe(38);
  // 78 = an 80-column page inside its one-column gutters.
  expect(dashTracks(78)).toBe(2);
  expect(dashTracks(78, 1, DASH_CARD_MIN)).toBe(2);
  expect(dashTracks(78, 1, 44)).toBe(1);
  expect(dashTracks(160)).toBe(4);
  expect(dashTracks(160, 1, 44)).toBe(3);
  expect(dashTracks(88, 1, 44)).toBe(1);
  expect(dashTracks(89, 1, 44)).toBe(2);
});

test('DashboardPage at 80 columns: two cards share a row by default, each has its own with cardMin 44', async () => {
  const plain = await draw(() => <DashboardPage header={{ title: 'Home' }}>{[w('A'), w('B')]}</DashboardPage>, 80, 24);
  expect(plain.split('\n').find((l) => l.includes('A body')), plain).toContain('B body');
  t!.renderer.destroy();
  const wide = await draw(() => <DashboardPage header={{ title: 'Usage' }} cardMin={44}>{[w('A'), w('B')]}</DashboardPage>, 80, 24);
  const lines = wide.split('\n');
  expect(lines.find((l) => l.includes('A body')), wide).not.toContain('B body');
  expect(lines.findIndex((l) => l.includes('B body')), wide).toBeGreaterThan(lines.findIndex((l) => l.includes('A body')));
});

test('DashboardPage with cardMin 44 still puts two cards side by side when 44 + 44 fit', async () => {
  const frame = await draw(() => <DashboardPage header={{ title: 'Usage' }} cardMin={44}>{[w('A'), w('B')]}</DashboardPage>, 100, 24);
  expect(frame.split('\n').find((l) => l.includes('A body')), frame).toContain('B body');
});
