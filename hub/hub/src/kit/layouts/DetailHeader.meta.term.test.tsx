// DetailHeader's meta in the terminal keeps the web's gap between its pieces (.detailMeta gap: --sp-2 = one cell): two
// controls side by side never touch ("Auto-approve is off+2" on Bots), nor two chips.
import { expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { DetailHeader } from './ListDetailPage';
import { TextButton } from '../controls/Link';

test('two meta controls are one cell apart', async () => {
  const t = await drawTest(<FocusRoot><DetailHeader title="Chief" meta={<><TextButton onPress={() => {}}>Auto-approve is off</TextButton><TextButton onPress={() => {}}>+2</TextButton></>} /></FocusRoot>, { width: 80, height: 8 });
  const f = await t.settle();
  t.renderer.destroy();
  expect(f).toContain('Auto-approve is off +2');
  expect(f).not.toContain('off+2');
});

const LINE = 'Runs every morning at eight and writes what it found';
const drawn = async (meta: ReactNode, width: number) => {
  const t = await drawTest(<FocusRoot><DetailHeader title="Morning report" meta={meta} /></FocusRoot>, { width, height: 10 });
  const f = await t.settle();
  t.renderer.destroy();
  return f;
};

test('a meta of several words has single spaces, alone and before a control', async () => {
  expect(await drawn(LINE, 100)).toContain(LINE);
  expect(await drawn(<>{`${LINE} `}<TextButton onPress={() => {}}>Change</TextButton></>, 100)).toContain(`${LINE} Change`);
});

test('a meta that wraps has no empty row between its rows', async () => {
  const rows = (await drawn(LINE, 30)).split('\n').map((l) => l.trim());
  const first = rows.findIndex((l) => l.startsWith('Runs every'));
  const last = rows.findIndex((l) => l.endsWith('found'));
  expect(first).toBeGreaterThan(-1);
  expect(last).toBeGreaterThan(first);
  expect(rows.slice(first, last + 1).join(' ')).toBe(LINE);
});
