// The computer switcher while the list loads (KD-L1): it drew "… Loading computers…", a loading mark before words
// that already end in one. The words stand alone now; a listed computer keeps its run mark (● or ○).
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import sh from './strings.en.json';

setDefaultTimeout(120_000);

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('loading: "Loading computers…" once, with no mark before it', async () => {
  s = await renderPage({ page: 'account', fx: 'loading', cols: 120, rows: 40 });
  const top = (await s.settle()).split('\n')[0] ?? '';
  expect(top, top).toContain(sh['top.computerLoading']);
  expect(top).not.toContain('… ' + sh['top.computerLoading']);
});

test('control: a listed computer keeps its run mark', async () => {
  s = await renderPage({ page: 'account', cols: 120, rows: 40 });
  const top = (await s.settle()).split('\n')[0] ?? '';
  expect(top, top).toMatch(/[●○] atlas ▾/);
});
