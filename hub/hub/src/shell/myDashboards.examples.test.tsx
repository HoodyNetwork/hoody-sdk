// The way of `everConnected` from the kept theme to the tile: the vault's record (core/hubThemes.ts), the store of the
// dashboards (myDashboards.ts; for the one that is Home through myThemes.ts homeDocument), the dashboard a page draws
// (core/dashboards.ts), and the tile itself. An example stands there only until something was connected for the first time;
// it never comes back, also not after the connection was removed and the Hub was opened again. The vault here is a small one
// over the transport, and no part between it and the tile is a stand-in.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider, provideDashboards, useDashboard, useDashboards } from '@core';
import { bootLive, configureLifecycle, initLive, resetLifecycle } from '@core/lifecycle';
import { forgetReadyThemes } from '@core/hubReadyTheme';
import { connectTheme, keepTheme, startHubThemes, type KeptAnswer } from '@core/hubThemes';
import { pickTheme } from '@core/themeApply';
import type { OwnConnection } from '@kit/theme/v3/connections';
import { dashboardExamples } from '@kit/theme/v3/examples';
import { readStored } from '@kit/theme/v3/read';
import { boot, calls, onFetch, R1, settle, UID, type Call, type Reply } from '../core/test/env';
import { useTileHost } from '../pages/dashboards/host';
import { createDashboardStore } from './myDashboards';
import { recordReadyThemes } from './readyTheme';
import { installThemeApply } from './themePreview';
import { startThemeSwitch } from './themeSwitch';

const doc = (() => {
  const r = readStored(JSON.stringify(dashboardExamples().find((e) => e.id === 'app')!.doc));
  if (!r.ok) throw new Error(`${r.code} at ${r.path}`);
  return r;
})();
/** own-1 feeds "Sign-ups this week", which stands first and asks for the choice, "Sign-ups today" (14 in its example), "Revenue today" and
 *  "Last sign-ups"; own-2 feeds "App server". */
const ORDERS: OwnConnection = { shape: 'values', computer: 'a1b2c3d4e5f6a1b2c3d4e5f6', folder: 1, path: '/shop/orders' };

let vault: Map<string, { value: string; etag: string }>;
let n = 0;
function answer(c: Call): Reply {
  if (c.url.endsWith('/users/auth/me')) return { status: 200, body: { data: { id: UID, username: 'ada', is_banned: false } } };
  if (c.url.includes('/realms')) return { status: 200, body: { data: { realm_ids: [R1] } } };
  const key = /\/vault\/keys\/([^/?]+)/.exec(c.url)?.[1];
  if (!key) return c.url.includes('/vault/keys') ? { status: 200, body: { data: [...vault.keys()].map((k) => ({ key: k })) } } : { status: 404, body: {} };
  const had = vault.get(key);
  if (c.method === 'GET') return had ? { status: 200, body: { data: { key, value: had.value, created_at: 'x', updated_at: 'x' } }, headers: { etag: had.etag } } : { status: 200, body: { data: { key, value: null, created_at: null, updated_at: null } } };
  if (c.headers['if-none-match'] === '*' ? had : c.headers['if-match'] !== had?.etag) return { status: 412, body: { error: 'PRECONDITION_FAILED' } };
  vault.set(key, { value: c.body.value, etag: `"v${++n}"` });
  return { status: 200, body: { data: { key, value: c.body.value } }, headers: { etag: `"v${n}"` } };
}
const good = (r: KeptAnswer): string => { if (!r.ok) throw new Error(r.why); return r.id; };
const record = (id: string) => JSON.parse(vault.get(`hoody.hub-theme.${id}`)!.value) as { connections: Record<string, unknown>; everConnected: string[] };

let offs: Array<() => void> = [];
/** Opens the Hub as a person does: nothing of the last time is left but what the vault holds. */
async function openHub(): Promise<void> {
  cleanup();
  for (const off of offs.reverse()) off();
  resetLifecycle();
  forgetReadyThemes();
  offs = [recordReadyThemes(), startThemeSwitch(), startHubThemes(), installThemeApply(), provideDashboards(createDashboardStore())];
  boot({ realm: R1, identity: false });
  configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
  initLive();
  onFetch(answer);
  expect((await bootLive()).state).toBe('ready');
  await settle();
}
beforeEach(() => {
  vi.stubGlobal('__HUB_DESIGNER__', true);
  vault = new Map();
});
afterEach(() => {
  cleanup();
  for (const off of offs.reverse()) off();
  offs = [];
  resetLifecycle();
  vi.unstubAllGlobals();
});
const step = async (what: () => unknown): Promise<void> => { await act(async () => { await what(); await settle(); }); };

/** What the page does with a choice the person made. */
let choose: (own: string, to: OwnConnection) => Promise<boolean>;
/** One kept dashboard as its page draws it (pages/dashboards/view.tsx). */
function Board({ id }: { id: string }) {
  const dashboard = useDashboard(id);
  const { connect } = useDashboards();
  choose = (own, to) => connect(id, own, to);
  const host = useTileHost({
    tiles: dashboard?.tiles.map((x) => x.tile) ?? [], own: dashboard?.own ?? [], connections: dashboard?.connections ?? {},
    everConnected: dashboard?.everConnected, connect: (own, to) => connect(id, own, to),
  });
  return <>{dashboard?.tiles.map((x) => <div key={x.tile.id} data-testid={x.tile.title}>{host.draw(x.tile)}</div>)}</>;
}
const show = (id: string) => step(() => render(<CoreQueryProvider><Board id={id} /></CoreQueryProvider>));
const tile = (title: string) => screen.getByTestId(title);
const marked = (title: string) => within(tile(title)).queryByText('Example', { selector: '[data-tile-mark]' }) !== null;
const allMarked = () => ['Sign-ups today', 'Revenue today', 'Last sign-ups', 'App server'].map(marked);

describe('from the kept theme to the tile', () => {
  it('an example gives way at the first connection and never comes back, also after it was removed and the Hub opened again', async () => {
    await openHub();
    let id = '';
    await step(async () => { id = good(await keepTheme({ name: 'Shop', place: 'beside', draft: false, document: doc.canonical, connections: {} })); });
    await show(id);
    expect(allMarked()).toEqual([true, true, true, true]);
    expect(tile('Sign-ups today').textContent).toContain('14');

    // The person connects the orders: their three tiles say no example any more, whatever the script answers.
    await step(() => choose('own-1', ORDERS));
    expect(record(id)).toMatchObject({ connections: { 'own-1': ORDERS }, everConnected: ['own-1'] });
    expect(allMarked()).toEqual([false, false, false, true]);
    expect(tile('Sign-ups today').textContent).not.toContain('14');

    // Removed again, as another device does it: no example on the page that is open.
    await step(() => connectTheme(id, 'own-1', null));
    expect(record(id)).toMatchObject({ connections: {}, everConnected: ['own-1'] });
    expect(allMarked()).toEqual([false, false, false, true]);

    // Another day: the first tile asks for the choice, the others of the same data name that tile, and none shows an example.
    await openHub();
    await show(id);
    expect(allMarked()).toEqual([false, false, false, true]);
    expect(tile('Sign-ups today').textContent).not.toContain('14');
    expect(tile('Sign-ups this week').textContent).toContain('Connect: app sign-ups');
    expect(tile('Sign-ups today').textContent).toContain('Shown once “Sign-ups this week” is connected');
  });

  it('the dashboard that is Home has it from its own document, read once', async () => {
    await openHub();
    let id = '';
    await step(async () => { id = good(await keepTheme({ name: 'Shop', place: 'home', draft: false, document: doc.canonical, connections: { 'own-1': ORDERS } })); });
    await step(() => connectTheme(id, 'own-1', null));
    await step(() => pickTheme(`own:${id}`));
    await openHub();
    calls.length = 0;
    await show(id);
    expect(allMarked()).toEqual([false, false, false, true]);
    expect(calls.filter((c) => c.method === 'GET' && c.url.includes(`hub-theme.${id}`)).length).toBeLessThanOrEqual(1);
  });
});
