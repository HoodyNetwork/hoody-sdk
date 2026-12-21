// What the shell's controls are in the semantics tree (KD-M15): the palette's and menus' rows were plain boxes (no
// role, no state), the sidebar's rows were buttons named with the current mark and the count ("▌Keys and tokens",
// "Notifications 26"), and the narrow top bar's page-list trigger was named by its glyph ("≡"). Now: a searchbox and
// a listbox of options (the active one selected, the current choice checked), sidebar rows named by the page with
// the current one marked current, and the trigger named "Pages".
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../prim/semantics';
import tsh from './strings.en.json';
import shellStrings from '../../shell/strings.en.json';
import { closeMenu, openMenu } from './menus-store';

const tt = (k: keyof typeof shellStrings): string => shellStrings[k];

setDefaultTimeout(120_000);

let s: PageSession | null = null;
afterEach(() => { closeMenu(); s?.close(); s = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };

test('the palette: a searchbox and a listbox of options, the active one selected', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  await s.keys.type('logs');
  await s.settle();
  const box = queryAllByRole(tree(), 'searchbox', {});
  expect(box.map((b) => b.value)).toContain('logs');
  const options = queryAllByRole(tree(), 'option', {});
  expect(options.length).toBeGreaterThan(0);
  const selected = options.filter((o) => o.states.selected);
  expect(selected).toHaveLength(1);
  expect(selected[0]!.name).toBe('Logs');
});

test('the computer menu: each option named by its computer, its running state as the description', async () => {
  s = await renderPage({ page: 'computers', cols: 120, rows: 40 });
  await s.settle();
  openMenu('computer');
  const f = await s.settle();
  expect(f, f).toContain(tt('top.computerTipRunning'));
  const options = queryAllByRole(tree(), 'option', {}).filter((o) => /(^|· )(Running|Not running)( ·|$)/.test(o.description ?? ''));
  expect(options.length, JSON.stringify(queryAllByRole(tree(), 'option', {}))).toBeGreaterThan(0);
  for (const o of options) expect(o.name).not.toMatch(/Running|Not running|●|○/);
});

test('the sidebar: rows named by the page, the current one marked current', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  await s.settle();
  const keys = queryAllByRole(tree(), 'button', { name: 'Keys and tokens', exact: true });
  expect(keys.length).toBeGreaterThan(0);
  expect(keys.some((k) => k.states.current)).toBe(true);
  // A row with a count is still named by its page alone.
  expect(queryAllByRole(tree(), 'button', { name: 'Notifications', exact: true }).length).toBeGreaterThan(0);
});

test('80 columns: the page-list trigger is named "Pages", not "≡"', async () => {
  s = await renderPage({ page: 'keys', cols: 80, rows: 24 });
  await s.settle();
  expect(queryAllByRole(tree(), 'button', { name: tsh['nav.title'], exact: true }).length).toBe(1);
});
