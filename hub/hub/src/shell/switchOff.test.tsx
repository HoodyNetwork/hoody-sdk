// The Hub with the designer's switch off (__HUB_DESIGNER__, vite.modes.ts), in the real shell over the transport:
// - /dashboards and /dashboards/<id> are addresses like any the Hub does not know: the same page, the same requests;
// - an account that has an own theme on (the API's word own:<id>, the vault's list and a document) gets the Hub of an
//   account without one: the same menu, account menu and shell, no read of its themes in the vault, and nothing written.
import '@app/fixtures';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '@core';
import { forgetReadyThemes } from '@core/hubReadyTheme';
import { startHubThemes } from '@core/hubThemes';
import { bootLive, configureLifecycle, initLive, resetLifecycle } from '@core/lifecycle';
import type { PageManifest } from '@kit/page';
import { buildPageRouter } from '../app/pageRouter';
import { discoverPages, visiblePages } from '../app/pages';
import { boot, calls, onFetch, R1, settle, UID, type Call, type Reply } from '../core/test/env';
import chats from '../pages/ai/menu/menu.strings.en.json';
import { AppShell } from './AppShell';
import { recordReadyThemes, useReadyShellTheme } from './readyTheme';
import strings from './strings.en.json';
import { installThemeApply } from './themePreview';
import { startThemeSwitch } from './themeSwitch';

vi.hoisted(() => vi.stubGlobal('__HUB_DESIGNER__', false)); // a manifest reads it when it loads
vi.mock('../ask', () => ({ AskPanel: () => null, focusAsk: () => false, askHasFocus: () => false, useAskWaiting: () => false, useOpenGates: () => new Set<string>(), useAskActivityLabel: () => ({ activity: null, label: '' }) }));

const OWN = 'own:abcd1234';
const KEPT = { 'hoody.hub-themes': JSON.stringify({ v: 1, active: OWN, entries: [{ id: 'abcd1234', name: 'My shop', place: 'home', at: 1 }] }), 'hoody.hub-theme.abcd1234': '{"v":3}' };
const all = discoverPages().pages;
/** The pages this Hub serves, with the title alone as their view and no count of their own. */
const SERVED = visiblePages(all, { preview: false, only: '', fixtures: false }).map((p) => ({ ...p, navCount: undefined, load: async () => ({ default: () => <h1 data-hub-title tabIndex={-1}>{p.id}</h1> }) })) as unknown as PageManifest[];

let vault: Map<string, string>;
let word: string;
function answer(c: Call): Reply {
  if (c.url.endsWith('/users/auth/me')) return { status: 200, body: { data: { id: UID, username: 'ada', is_banned: false, hub_ready_theme: word, hub_ready_theme_rev: 3 } } };
  if (c.url.endsWith('/users/me/hub-ready-theme')) return { status: 200, body: { data: { ready: word, rev: 3 } } };
  if (c.url.includes('/realms')) return { status: 200, body: { data: { realm_ids: [R1] } } };
  const key = /\/vault\/keys\/([^/?]+)/.exec(c.url)?.[1];
  if (key) return { status: 200, body: { data: { key, value: vault.get(key) ?? null, created_at: 'x', updated_at: 'x' } }, headers: { etag: '"v1"' } };
  return c.url.includes('/vault/keys') ? { status: 200, body: { data: [...vault.keys()].map((k) => ({ key: k })) } } : { status: 404, body: {} };
}

beforeEach(() => {
  // A wide window, in both ways a query can ask for it: the menu then shows an area's list beside its signs.
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('>=') || media.includes('min-width'), media, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false }));
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const texts = (els: Iterable<Element>): string[] => [...els].map((e) => `${e.getAttribute('href') ?? ''} ${e.textContent?.trim() ?? ''}`);

/** Waits until the menu has its list of Bots and chats, a part that loads by itself (ChatsMenuSlot.tsx), with the answer to its read (no
 *  chats here: Try again), and neither the menu nor what was asked for changes any more: how soon a part loads or an answer comes
 *  differs from one sign-in to the next, on the same address too. Beside a page of no area the menu is its strip alone: no list comes. */
async function still(): Promise<void> {
  const now = () => JSON.stringify([texts(document.querySelectorAll('[data-hub-sidebar] a, [data-hub-sidebar] button')), calls.length, queryClient.isFetching()]);
  await waitFor(() => {
    expect(document.querySelector('[data-hub-sidebar] [data-column="strip"]')).not.toBeNull();
    if (!document.querySelector('[data-hub-sidebar] [data-column="panel"]')) return;
    expect(document.querySelector('[data-hub-sidebar] a[href="#/bots?drawer=new"]')).not.toBeNull();
    expect(texts(document.querySelectorAll('[data-hub-sidebar] button'))).toContain(` ${chats['notRead.again']}`);
  }, { timeout: 20_000 });
  const end = Date.now() + 20_000;
  for (let was = '', same = 0; same < 5 && Date.now() < end;) {
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    const is = now();
    same = is === was ? same + 1 : 0;
    was = is;
  }
}

/** A fresh sign-in at `path` for an account whose theme is `on`: what is drawn, and what was asked for. */
async function hub(path: string, on: string, kept: Record<string, string> = {}) {
  vi.stubGlobal('__HUB_DESIGNER__', false);
  [word, vault] = [on, new Map(Object.entries(kept))];
  queryClient.clear();
  forgetReadyThemes();
  calls.length = 0;
  const offs = [recordReadyThemes(), startThemeSwitch(), ...(__HUB_DESIGNER__ ? [startHubThemes()] : []), installThemeApply()]; // as app/main.tsx starts them
  try {
    boot({ realm: R1, identity: false });
    configureLifecycle({ navigate: () => {}, loginPath: '/auth/login', herePath: () => '/auth/home' });
    initLive();
    onFetch(answer);
    expect((await bootLive()).state).toBe('ready');
    const router = buildPageRouter(SERVED, { queryClient, history: createMemoryHistory({ initialEntries: [path] }) }, (pages, routed) => <AppShell pages={pages} dock={null}>{routed}</AppShell>);
    await act(async () => {
      render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
      await router.load();
      await settle();
    });
    await waitFor(() => expect(document.querySelector('#hub-main')!.textContent).not.toBe(''));
    await still();
    const page = document.querySelector('#hub-main')!.textContent!.replaceAll(path, '<path>');
    const menu = texts(document.querySelectorAll('[data-hub-sidebar] a, [data-hub-sidebar] button'));
    const shell = renderHook(() => useReadyShellTheme()).result.current;
    // The account menu stands in the menu's own area; its button names the person first. What is in it loads as it is first opened (account/PersonMenu.tsx).
    await act(async () => { fireEvent.click(document.querySelector('[data-column="strip"] [data-area="account"]')!); await settle(); });
    const opener = await screen.findByRole('button', { name: new RegExp(`, ${strings['top.account']}$`) });
    await act(async () => { fireEvent.click(opener); await settle(); });
    await screen.findByRole('menuitem', { name: strings['account.signOut'] }, { timeout: 20_000 });
    const account = texts(document.querySelectorAll('[role^="menuitem"]'));
    return { page, menu, account, shell, root: [...document.documentElement.attributes].map((a) => `${a.name}=${a.value}`).sort(), sheets: document.querySelectorAll('style, link[rel="stylesheet"]').length, asked: calls.map((c) => `${c.method} ${c.url.replace(/^.*\/api\/v1/, '')}`).sort() };
  } finally {
    cleanup();
    for (const off of offs.reverse()) off();
    resetLifecycle();
  }
}

it('no page answers /dashboards: it is an address the Hub does not know, and asks for nothing more', async () => {
  expect(all.find((p) => p.id === 'dashboards')?.status).toBe('hidden');
  for (const preview of [false, true]) expect(visiblePages(all, { preview, only: '', fixtures: false }).map((p) => p.id)).not.toContain('dashboards');
  const home = await hub('/home', 'full'); // also loads what the shell loads late, so each Hub after it asks at the same moments
  const unknown = await hub('/no-such-page', 'full');
  expect(unknown.page).not.toBe(home.page);
  for (const path of ['/dashboards', '/dashboards/abcd1234']) expect(await hub(path, 'full'), path).toEqual(unknown);
}, 120_000); // several sign-ins, each waited for

it('an own theme that is on for the account: the Hub of an account without one, and the vault left alone', async () => {
  await hub('/home', 'full'); // what the shell loads late, as above
  const plain = await hub('/home', 'full');
  expect(plain.menu.length).toBeGreaterThan(8);
  // With the list of Bots and chats: the strip of the menu alone has as many entries too.
  expect(plain.menu).toContainEqual(expect.stringMatching(/^#\/bots\?drawer=new /));
  expect(plain.account.length).toBeGreaterThan(5);
  const had = await hub('/home', OWN, KEPT);
  expect(had).toEqual(plain);
  expect(had.asked.length).toBeGreaterThan(0);
  expect(had.asked.filter((a) => a.includes('hub-theme') || !a.startsWith('GET '))).toEqual([]);
  expect(Object.fromEntries(vault)).toEqual(KEPT);
}, 120_000);
