import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box } from '../../term/prim';
import { ComputerRow, ComputerRows } from './ComputerRow';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const draw = async (node: React.ReactNode, width: number, height = 4) => {
  t = await drawTest(<Box dir="column" width={width}>{node}</Box>, { width, height });
  return (await t.settle()).split('\n').map((l) => l.trimEnd());
};

test('one line: the colour, the name, the country as letters, the place, and the state at the line’s end', async () => {
  const [line] = await draw(<ComputerRow computer={{ name: 'atlas', color: '#e07a5f', state: 'running', place: 'Singapore · Swift Otter', flag: 'SG' }} />, 60);
  expect(line).toMatch(/^█ atlas SG Singapore · Swift Otter +● Running$/);
  expect(line!.length).toBeLessThanOrEqual(60);
});

test('a short line cuts the place first and keeps the name and the state whole', async () => {
  const [line] = await draw(<ComputerRow computer={{ name: 'atlas', color: '#e07a5f', state: 'paused', place: 'Singapore · Swift Otter' }} />, 26);
  expect(line).toMatch(/^█ atlas .*… +\S Paused$/);
});

for (const href of [undefined, '/computers?sel=atlas.00a1']) {
  test(`a long name beside a long place, ${href ? 'as a link' : 'as text'}: the place goes down to its first letters, the name is cut, the state is never touched`, async () => {
    const c = { name: 'atlas-build-machine-for-the-client', color: '#e07a5f', state: 'reinstalled', place: 'Frankfurt am Main · A long server name of its own', flag: 'DE', ...(href ? { href } : {}) } as const;
    for (let width = 40; width <= 110; width += 5) for (const place of [c.place, 'Frankfurt am Main', 'Oslo']) {
      const [line, next] = await draw(<ComputerRow computer={{ ...c, place }} />, width);
      expect(line).toMatch(/^█ atlas-b.* DE .* +\S Server reinstalled$/);
      expect(line!.length).toBeLessThanOrEqual(width);
      expect(next).toBe('');
      t!.renderer.destroy();
    }
  }, 60_000);
}

test('in a list the places start in one column and the states in another, whatever the names and words', async () => {
  const lines = await draw(<ComputerRows label="Computers" computers={[
    { id: 'a', name: 'atlas', color: '#e07a5f', state: 'running', place: 'Singapore · Swift Otter', flag: 'SG' },
    { id: 'b', name: 'birch-builds', color: '#e07a5f', state: 'unknown', place: 'Oslo', flag: 'NO' },
    { id: 'c', name: 'cedar', color: '#e07a5f', state: 'paused', place: 'Ashburn · Vivid Hawk', flag: 'US' },
  ]} />, 80);
  expect(new Set([lines[0]!.indexOf('SG '), lines[1]!.indexOf('NO '), lines[2]!.indexOf('US ')]).size).toBe(1);
  expect(new Set(lines.slice(0, 3).map((l) => l.indexOf('●'))).size).toBe(1);
  expect(lines[1]).toMatch(/● State not known$/);
});

test('a list too narrow for its places cuts them and keeps every state whole in its column', async () => {
  for (let width = 40; width <= 100; width += 10) {
    const lines = await draw(<ComputerRows computers={[
      { id: 'a', name: 'atlas-build-machine-for-the-client', color: '#e07a5f', state: 'reinstalled', place: 'Frankfurt am Main · A long server name of its own', flag: 'DE' },
      { id: 'b', name: 'bee', color: '#e07a5f', state: 'running', place: 'Oslo', flag: 'NO' },
    ]} />, width);
    expect(lines[0]).toMatch(/^█ atlas-b.* DE .* +● Server reinstalled$/);
    expect(lines[0]!.length).toBeLessThanOrEqual(width);
    expect(lines[1]).toMatch(/^█ bee +NO .* +● Running$/);
    expect(lines[1]!.indexOf('●')).toBe(lines[0]!.indexOf('●'));
    t!.renderer.destroy();
  }
}, 60_000);

test('a computer without a colour gets its letter, so the names stay in one line', async () => {
  const lines = await draw(<ComputerRows label="Computers" computers={[{ id: 'a', name: 'atlas', color: '#e07a5f', state: 'running' }, { id: 'b', name: 'birch', state: 'stopped' }]} />, 40);
  expect(lines[0]!.indexOf('atlas')).toBe(lines[1]!.indexOf('birch'));
  expect(lines[1]).toMatch(/^B birch +\S Stopped$/);
});
