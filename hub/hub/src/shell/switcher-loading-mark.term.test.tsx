// The computer switcher while the list loads: it drew "… Loading computers…", a loading mark before words
// that already end in one. The words stand alone now; a listed computer keeps its run mark (● or ○).
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import { FocusRoot } from '../term/prim';
import { drawTest } from '../term/prim/testing';
import { ShellDataProvider } from './context';
import { ComputerSwitcher } from './Switchers';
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

test('the mark says what the menu’s word says: a computer of an expired server that still reports it runs is not ●', async () => {
  const bar = async (state?: string) => {
    const t = await drawTest(
      <FocusRoot><ShellDataProvider value={{ realms: [], computers: [{ id: 'a', name: 'atlas', running: true, ...(state ? { state } : {}) }], computerId: 'a' } as never}><ComputerSwitcher /></ShellDataProvider></FocusRoot>,
      { width: 40, height: 3 });
    const f = await t.settle();
    t.renderer.destroy();
    return f;
  };
  expect(await bar('expired')).toContain('○ atlas');
  expect(await bar('running')).toContain('● atlas');
  expect(await bar()).toContain('● atlas');
});

test('control: a listed computer keeps its run mark', async () => {
  s = await renderPage({ page: 'account', cols: 120, rows: 40 });
  const top = (await s.settle()).split('\n')[0] ?? '';
  expect(top, top).toMatch(/[●○] atlas ▾/);
});
