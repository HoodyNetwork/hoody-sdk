// The person's own themes in the account menu (Switchers.tsx ThemeRows), nothing of the shell mocked: the ones made for
// Home's place are rows under Full Hub and Simple; a pick keeps itself in the vault and is checked; Undo takes it back.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { dashboardExamples } from '@kit/theme/v3/examples';
import { forgetReadyThemes } from '@core/hubReadyTheme';
import { keepTheme, startHubThemes } from '@core/hubThemes';
import { bootLive, configureLifecycle, initLive, resetLifecycle } from '@core/lifecycle';
import { boot, onFetch, R1, settle, UID, type Call, type Reply } from '../core/test/env';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { recordReadyThemes } from './readyTheme';
import { AccountMenu } from './Switchers';
import { installThemeApply } from './themePreview';
import { startThemeSwitch } from './themeSwitch';

const LIST = 'hoody.hub-themes';
let vault: Map<string, { value: string; etag: string }>;
let n = 0;
function answer(c: Call): Reply {
  if (c.url.endsWith('/users/auth/me')) return { status: 200, body: { data: { id: UID, username: 'ada', is_banned: false } } };
  if (c.url.includes('/realms')) return { status: 200, body: { data: { realm_ids: [R1] } } };
  const key = /\/vault\/keys\/([^/?]+)/.exec(c.url)?.[1];
  if (!key) return c.url.includes('/vault/keys') ? { status: 200, body: { data: [...vault.keys()].map((k) => ({ key: k })) } } : { status: 404, body: {} };
  const had = vault.get(key);
  if (c.method === 'GET') return { status: 200, body: { data: { key, value: had?.value ?? null, created_at: null, updated_at: null } }, headers: had ? { etag: had.etag } : {} };
  if (c.headers['if-none-match'] === '*' ? had : c.headers['if-match'] !== had?.etag) return { status: 412, body: { error: 'PRECONDITION_FAILED' } };
  vault.set(key, { value: c.body.value, etag: `"v${++n}"` });
  return { status: 200, body: { data: { key, value: c.body.value } }, headers: { etag: `"v${n}"` } };
}

const step = async (what: () => unknown): Promise<void> => { await act(async () => { await what(); await settle(); }); };
const page = { id: 'account', path: '/account', title: 'account', strings: {}, status: 'ready' } as unknown as PageManifest;
const theme = (name: string) => screen.queryByRole('menuitemradio', { name: new RegExp(name) });
const open = () => step(() => fireEvent.click(screen.getByRole('button', { name: 'Account menu' })));
const again = async (): Promise<void> => {
  if (!screen.queryByRole('menu')) await open();
};

let offs: Array<() => void> = [];
beforeEach(async () => {
  vi.stubGlobal('__HUB_DESIGNER__', true);
  vault = new Map();
  forgetReadyThemes();
  offs = [recordReadyThemes(), startThemeSwitch(), startHubThemes(), installThemeApply()];
  boot({ realm: R1, identity: false });
  configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
  initLive();
  onFetch(answer);
  await bootLive();
  await settle();
});
afterEach(() => {
  cleanup();
  for (const off of offs.reverse()) off();
  resetLifecycle();
  vi.unstubAllGlobals();
});

it('rows for the ones in place of Home alone; a pick is kept and checked; Undo takes it back', async () => {
  const look = { document: dashboardExamples().find((e) => e.place === 'home')!.doc, connections: {} };
  let id = '';
  await step(async () => {
    const r = await keepTheme({ name: 'Calm', place: 'home', draft: false, ...look });
    if (!r.ok) throw new Error(r.why);
    id = r.id;
    await keepTheme({ name: 'Shop', place: 'beside', draft: false, ...look });
    await keepTheme({ name: 'Idea', place: 'home', draft: true, ...look });
  });
  render(
    <RouterProvider navigate={() => {}}>
      <PagesProvider pages={[page]}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], account: { name: 'Ada' } }}><AccountMenu /></ShellDataProvider>
      </PagesProvider>
    </RouterProvider>,
  );
  await open();
  expect(theme('Full Hub')).toHaveAttribute('aria-checked', 'true');
  expect(theme('Calm')).toHaveAttribute('aria-checked', 'false');
  expect(theme('Shop')).toBeNull();
  expect(theme('Idea')).toBeNull();
  await step(() => fireEvent.click(theme('Calm')!));
  expect(JSON.parse(vault.get(LIST)!.value).active).toBe(`own:${id}`);
  await again();
  expect(theme('Calm')).toHaveAttribute('aria-checked', 'true');
  await step(() => fireEvent.click(document.querySelector('[data-hub-theme-row="undo"]')!));
  expect(JSON.parse(vault.get(LIST)!.value).active).toBe('full');
  await again();
  expect(theme('Full Hub')).toHaveAttribute('aria-checked', 'true');
});
