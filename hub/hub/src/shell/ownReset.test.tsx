// "Theme: reset to default" in the account menu (Switchers.tsx OwnThemeReset): there while a design of the person's own
// draws, kept or tried out, also when the Theme rows are not; it ends a preview as 'reset' and loads this page again as a
// reset load. Not there for Full Hub, for Simple, for an own theme that could not be read, or with the switch off.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { ShellDataProvider } from './context';
import strings from './strings.en.json';
import { AccountMenu } from './Switchers';

const at = vi.hoisted(() => ({ word: null as string | null, theme: null as object | null, preview: null as object | null, account: null as unknown, ended: [] as string[] }));
vi.mock('./readyTheme', () => ({
  useDrawnReadyTheme: () => at.word,
  useReadyShellTheme: () => at.theme,
  useReadyTheme: () => at.account,
  useRecordedReadyTheme: () => at.account,
  usePageOnlyReadyTheme: () => null,
}));
vi.mock('./themePreview', () => ({ usePreviewTheme: () => at.preview, endThemePreview: (why: string) => at.ended.push(why) }));
vi.mock('./themeSwitch', () => ({ useThemeSwitch: () => ({ busy: false, row: null }), canWriteReadyTheme: () => true, canKeepPick: () => true }));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), useCan: () => true }));

const OWN = 'own:abcd1234';
const row = () => screen.queryByRole('menuitem', { name: strings['palette.resetTheme'] });
async function open() {
  render(
    <RouterProvider navigate={() => {}}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' }, signOut: () => {} }}>
        <AccountMenu />
      </ShellDataProvider>
    </RouterProvider>,
  );
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['top.account'] })); });
  expect(screen.getByRole('menuitem', { name: strings['account.signOut'] })).toBeInTheDocument();
}

beforeEach(() => {
  vi.stubGlobal('__HUB_DESIGNER__', true);
  Object.assign(at, { word: null, theme: null, preview: null, account: null, ended: [] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each([
  ['a kept design', { word: OWN, theme: {} }],
  ['a kept design, with the Theme rows', { word: OWN, theme: {}, account: { account: 'u1', read: { kind: 'value', ready: 'full', own: 'abcd1234', rev: 3 } } }],
  ['a design tried out over Full Hub', { preview: {} }],
])('%s: the row loads this page again as a reset load', async (_, now) => {
  Object.assign(at, now);
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, href: 'https://hub.test/auth/home#/mail', assign });
  await open();
  expect(screen.queryByRole('menuitemradio', { name: /Full Hub/ }) !== null).toBe('account' in now);
  await act(async () => { fireEvent.click(row()!); });
  expect(at.ended).toEqual(['reset']);
  expect(assign).toHaveBeenCalledTimes(1);
  const to = new URL(String(assign.mock.calls[0]![0]), 'https://hub.test');
  expect(to.searchParams.get('hub-theme')).toBe('default');
  expect(to.hash).toBe('#/mail');
});

it.each([
  ['Full Hub', { word: 'full' }],
  ['Simple', { word: 'simple', theme: {} }],
  ['an own theme that could not be read (Full Hub draws)', { word: OWN }],
  ['nothing read yet', {}],
])('%s: no such row', async (_, now) => {
  Object.assign(at, now);
  await open();
  expect(row()).toBeNull();
});

it('the switch off: no such row, whatever is drawn', async () => {
  vi.stubGlobal('__HUB_DESIGNER__', false);
  Object.assign(at, { word: OWN, theme: {}, preview: {} });
  await open();
  expect(row()).toBeNull();
});
