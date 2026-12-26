// The person's own themes in the shell: which one is on (the vault's list and the API's field), the picks where the API
// holds no theme, an own theme drawn and why one is not, and Keep. The vault here is a small one over the transport.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootLive, configureLifecycle, initLive, resetLifecycle } from '@core/lifecycle';
import { forgetReadyThemes } from '@core/hubReadyTheme';
import { deleteTheme, hubThemes, keepTheme as keepOwn, startHubThemes, type KeptAnswer } from '@core/hubThemes';
import { keepTheme, pickTheme, previewTheme, useThemeOn } from '@core/themeApply';
import { connectionsFromBindings } from '@kit/theme/v3/connections';
import { dashboardExamples } from '@kit/theme/v3/examples';
import type { OwnEntry } from '@kit/theme/v3/tiles';
import { readStored } from '@kit/theme/v3/read';
import { boot, calls, onFetch, R1, settle, UID, type Call, type Reply } from '../core/test/env';
import { withKept } from './myThemes';
import { recordReadyThemes, setPageOnlyReadyTheme, useDrawnReadyTheme, useReadyShellTheme } from './readyTheme';
import { createDashboardStore } from './myDashboards';
import { installThemeApply, usePreviewTheme } from './themePreview';
import { startThemeSwitch, switchReadyTheme, switchState, undoThemeChange } from './themeSwitch';

const LIST = 'hoody.hub-themes';
const doc = (() => {
  const r = readStored(JSON.stringify(dashboardExamples().find((e) => e.id === 'shop')!.doc));
  if (!r.ok) throw new Error(`${r.code} at ${r.path}`);
  return r;
})();

let vault: Map<string, { value: string; etag: string }>;
/** What /auth/me says: null leaves the field out (an API without it). */
let field: { ready: string; rev: number } | null;
let n = 0;
function answer(c: Call): Reply {
  if (c.url.endsWith('/users/auth/me')) return { status: 200, body: { data: { id: UID, username: 'ada', is_banned: false, ...(field ? { hub_ready_theme: field.ready, hub_ready_theme_rev: field.rev } : {}) } } };
  if (c.url.endsWith('/users/me/hub-ready-theme') && field) {
    if (c.method === 'PUT') field = { ready: c.body.ready, rev: field.rev + 1 };
    return { status: 200, body: { data: field } };
  }
  if (c.url.includes('/realms')) return { status: 200, body: { data: { realm_ids: [R1] } } };
  const key = /\/vault\/keys\/([^/?]+)/.exec(c.url)?.[1];
  if (!key) return c.url.includes('/vault/keys') ? { status: 200, body: { data: [...vault.keys()].map((k) => ({ key: k })) } } : { status: 404, body: {} };
  const had = vault.get(key);
  if (c.method === 'GET') return had ? { status: 200, body: { data: { key, value: had.value, created_at: 'x', updated_at: 'x' } }, headers: { etag: had.etag } } : { status: 200, body: { data: { key, value: null, created_at: null, updated_at: null } } };
  if (c.method === 'DELETE') return vault.delete(key) ? { status: 200, body: {} } : { status: 404, body: {} };
  if (c.headers['if-none-match'] === '*' ? had : c.headers['if-match'] !== had?.etag) return { status: 412, body: { error: 'PRECONDITION_FAILED' } };
  vault.set(key, { value: c.body.value, etag: `"v${++n}"` });
  return { status: 200, body: { data: { key, value: c.body.value } }, headers: { etag: `"v${n}"` } };
}
const puts = (): string[] => calls.filter((c) => c.method === 'PUT').map((c) => c.url.replace(/^.*\/api\/v1/, ''));
const good = (r: KeptAnswer): string => { if (!r.ok) throw new Error(r.why); return r.id; };
const own = (name: string, place: 'home' | 'beside' = 'home', draft = false) => keepOwn({ name, place, draft, document: doc.canonical, connections: {} }).then(good);

let offs: Array<() => void> = [];
async function signedIn(): Promise<void> {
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
  field = null;
  forgetReadyThemes();
  offs = [recordReadyThemes(), startThemeSwitch(), startHubThemes(), installThemeApply()];
});
afterEach(() => {
  cleanup();
  for (const off of offs.reverse()) off();
  resetLifecycle();
  vi.unstubAllGlobals();
});
const shell = () => renderHook(() => ({ word: useDrawnReadyTheme(), theme: useReadyShellTheme(), on: useThemeOn() }));
const step = async (what: () => unknown): Promise<void> => { await act(async () => { await what(); await settle(); }); };

describe('which one is on', () => {
  const list = (active: string | null) => ({ s: 'ready' as const, busy: false, list: { entries: [], active, raw: {} } });
  const value = (ready: 'full' | 'simple', rev: number) => ({ account: 'a', read: { kind: 'value' as const, ready, rev } });
  const absent = { account: 'a', read: { kind: 'absent' as const } };
  it('1: the API says nothing: the vault’s word', () => {
    expect(withKept(absent, list('simple'))?.read).toEqual({ kind: 'value', ready: 'simple', rev: 0, kept: 'only' });
    expect(withKept(absent, list('own:abcd1234'))?.read).toEqual({ kind: 'value', ready: 'full', rev: 0, own: 'abcd1234', kept: 'only' });
    expect(withKept(absent, { s: 'none', list: null, busy: false })?.read).toEqual({ kind: 'value', ready: 'full', rev: 0, kept: 'only' });
  });
  it('2: the API was never written: still the vault’s word', () => {
    expect(withKept(value('full', 0), list('simple'))?.read).toEqual({ kind: 'value', ready: 'simple', rev: 0, kept: 'first' });
  });
  it('3: the API was written: its word, whatever the vault says', () => {
    const e = value('full', 1);
    expect(withKept(e, list('simple'))).toBe(e);
  });
  it('the vault is not known (not read yet, no right, not reached): what the API said', () => {
    for (const s of ['idle', 'right', 'failed', 'broken'] as const) expect(withKept(absent, { s, list: null, busy: false })).toBe(absent);
  });
});

describe('an API without a theme', () => {
  it('a pick goes to the vault’s list, is there after a reload, and Undo takes it back', async () => {
    await signedIn();
    const h = shell();
    await step(() => switchReadyTheme('simple'));
    expect(h.result.current).toMatchObject({ word: 'simple' });
    expect(h.result.current.theme).not.toBeNull();
    expect(puts()).toEqual([`/vault/keys/${LIST}`]);
    expect(switchState().row).toEqual({ kind: 'undoKept', to: 'full', from: 'simple' });
    await step(() => undoThemeChange());
    expect(h.result.current).toMatchObject({ word: 'full', theme: null });
    expect(JSON.parse(vault.get(LIST)!.value).active).toBe('full');
  });
  it('an own theme is drawn once its document was read; deleted elsewhere, Full with the reason', async () => {
    await signedIn();
    const h = shell();
    let id = '';
    await step(async () => { id = await own('Shop'); });
    await step(() => pickTheme(`own:${id}`));
    expect(h.result.current).toMatchObject({ word: `own:${id}`, on: { word: `own:${id}`, why: null } });
    expect(h.result.current.theme?.layout.tiles?.length).toBeGreaterThan(0);
    vault.delete(`hoody.hub-theme.${id}`);
    for (const off of offs.reverse()) off();
    offs = [recordReadyThemes(), startThemeSwitch(), startHubThemes(), installThemeApply()];
    await signedIn();
    const again = shell();
    await step(() => undefined);
    expect(again.result.current).toMatchObject({ theme: null, on: { word: `own:${id}`, why: 'missing' } });
  });
  it('a pick says how it ended: on, not taken while another is out, unknown when no answer came', async () => {
    await signedIn();
    shell();
    let id = '';
    await step(async () => { id = await own('Shop'); });
    let two: string[] = [];
    await step(async () => { two = await Promise.all([pickTheme(`own:${id}`), pickTheme('simple')]); });
    expect(two).toEqual(['on', 'failed']);
    expect(JSON.parse(vault.get(LIST)!.value).active).toBe(`own:${id}`);
    onFetch((c) => (c.method === 'PUT' || c.url.includes(`/vault/keys/${LIST}`) ? { status: 503, body: {} } : answer(c)));
    let last = '';
    await step(async () => { last = await pickTheme('full'); });
    expect(last).toBe('unknown');
  });
  it('one on this page only, another one on for the account: the page\'s is drawn, and each is read once', async () => {
    await signedIn();
    const h = shell();
    const reads = (id: string): number => calls.filter((c) => c.method === 'GET' && c.url.includes(`hoody.hub-theme.${id}`)).length;
    let [a, b] = ['', ''];
    await step(async () => { a = await own('Shop'); b = await own('Wall'); });
    calls.length = 0;
    await step(() => pickTheme(`own:${b}`));
    const account = h.result.current.theme;
    await step(() => setPageOnlyReadyTheme(`own:${a}`));
    for (let i = 0; i < 4; i++) await step(() => undefined);
    expect(h.result.current).toMatchObject({ word: `own:${a}`, on: { word: `own:${a}`, why: null } });
    expect(h.result.current.theme).not.toBeNull();
    expect(h.result.current.theme).not.toBe(account);
    expect([reads(a), reads(b)]).toEqual([1, 1]);
    await step(() => setPageOnlyReadyTheme(null));
    expect(h.result.current.theme).toBe(account);
    expect([reads(a), reads(b)]).toEqual([1, 1]);
  });
  it('the one that is on is deleted: Full', async () => {
    await signedIn();
    const h = shell();
    let id = '';
    await step(async () => { id = await own('Shop'); });
    await step(() => pickTheme(`own:${id}`));
    await step(() => deleteTheme(id));
    expect(h.result.current).toMatchObject({ word: 'full', theme: null });
  });
});

it('an API that was never written: the first pick goes there, and from then on its word counts', async () => {
  field = { ready: 'full', rev: 0 };
  vault.set(LIST, { value: '{"v":1,"active":"simple","themes":[]}', etag: '"a"' });
  await signedIn();
  const h = shell();
  expect(h.result.current.word).toBe('simple');
  await step(() => switchReadyTheme('full'));
  expect(puts()).toEqual(['/users/me/hub-ready-theme']);
  expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ ready: 'full', expected_rev: 0 });
  expect(h.result.current.word).toBe('full');
});

it('a preview gives the page what stands behind the design\'s own data', async () => {
  await signedIn();
  const h = renderHook(() => usePreviewTheme());
  const connections = connectionsFromBindings((doc.canonical as unknown as { own: OwnEntry[] }).own, [{ own: 'own-1', computer: 'a'.repeat(24), path: '/shop/orders', shape: 'values' }]);
  expect(Object.keys(connections)).toEqual(['own-1']);
  await step(() => { previewTheme(doc.value, { connections }); });
  expect(h.result.current?.layout).toMatchObject({ preview: true, connections });
  await step(() => { previewTheme(doc.value); });
  expect(h.result.current?.layout.connections).toBeUndefined();
});

describe('Keep', () => {
  it('in place of Home: kept, on, and the preview ends', async () => {
    await signedIn();
    const h = shell();
    const ended = vi.fn();
    let r = '';
    await step(async () => { previewTheme(doc.value, { onEnded: ended }); r = await keepTheme({ canonical: doc.canonical, normalized: doc.value }); });
    expect(r).toBe('kept');
    expect(ended).toHaveBeenCalledWith('kept');
    const id = hubThemes().list!.entries[0]!.id;
    expect(h.result.current.word).toBe(`own:${id}`);
  });
  it('a page of its own: kept, and Home stays as it is', async () => {
    await signedIn();
    const h = shell();
    await step(async () => { expect(await keepTheme({ canonical: doc.canonical, normalized: doc.value, place: 'beside' })).toBe('kept'); });
    expect(h.result.current.word).toBe('full');
    expect(hubThemes().list!.entries).toMatchObject([{ place: 'beside', draft: false }]);
  });
  it('an answer that never came, then Keep again: what is there is taken, never a second copy', async () => {
    await signedIn();
    let lost = true;
    onFetch((c) => {
      const r = answer(c);
      if (!c.url.includes('hoody.hub-theme.')) return r;
      return lost ? { status: 503, body: {} } : r; // stored, but neither the answer nor the look after it arrives
    });
    const keep = () => keepTheme({ canonical: doc.canonical, normalized: doc.value, place: 'beside' });
    await step(async () => { expect(await keep()).toBe('unknown'); });
    lost = false;
    await step(async () => { expect(await keep()).toBe('kept'); });
    expect(hubThemes().list!.entries).toHaveLength(1);
    expect([...vault.keys()].filter((k) => k.startsWith('hoody.hub-theme.'))).toHaveLength(1);
  });
  it('stored, but switching to it failed: the preview stays, and Keep again only switches', async () => {
    await signedIn();
    const h = shell();
    const ended = vi.fn();
    const keep = () => keepTheme({ canonical: doc.canonical, normalized: doc.value });
    let offline = true;
    // The list takes the new theme; the next write of it, the switch, is not taken.
    onFetch((c) => (offline && c.method === 'PUT' && c.url.endsWith(LIST) && c.body.value.includes('"active":"own:') ? { status: 500, body: {} } : answer(c)));
    await step(async () => { previewTheme(doc.value, { onEnded: ended }); expect(await keep()).toBe('failed'); });
    expect(ended).not.toHaveBeenCalled();
    expect(hubThemes().list!.entries).toHaveLength(1);
    offline = false;
    await step(async () => { expect(await keep()).toBe('kept'); });
    expect(ended).toHaveBeenCalledWith('kept');
    expect(hubThemes().list!.entries).toHaveLength(1);
    expect(h.result.current.word).toBe(`own:${hubThemes().list!.entries[0]!.id}`);
  });
  it('no room for another theme: said as such', async () => {
    await signedIn();
    await step(async () => { for (let i = 0; i < 20; i++) await own(`T${i}`, 'beside'); });
    await step(async () => { expect(await keepTheme({ canonical: doc.canonical, normalized: doc.value })).toBe('full'); });
    expect(hubThemes().list!.entries).toHaveLength(20);
  });
  it('without the switch nothing is kept and nothing is asked', async () => {
    vi.stubGlobal('__HUB_DESIGNER__', false);
    await signedIn();
    const before = calls.length;
    expect(await keepTheme({ canonical: doc.canonical, normalized: doc.value })).toBe('failed');
    expect(calls.length).toBe(before);
  });
});

describe('the dashboards of the pages', () => {
  const themeReads = (): number => calls.filter((c) => c.method === 'GET' && c.url.includes('hoody.hub-theme.')).length;
  it('the rows need no document; a draft is none; an opened one is read once; a connection is kept', async () => {
    await signedIn();
    let id = '';
    await step(async () => { id = await own('Shop', 'beside'); await own('Wall', 'beside'); await own('Later', 'beside', true); });
    const store = createDashboardStore();
    calls.length = 0;
    const off = store.subscribe(() => {});
    await step(() => undefined);
    expect(store.read()).toMatchObject({ failed: false, list: [{ id, name: 'Shop', place: 'beside' }, { name: 'Wall' }], open: {} });
    expect(themeReads()).toBe(0);
    await step(() => { store.open(id); store.open(id); });
    expect(themeReads()).toBe(1);
    expect(Object.keys(store.read().open)).toEqual([id]);
    expect(store.read().open[id]!.tiles.length).toBeGreaterThan(0);
    const entry = store.read().open[id]!.own.find((e) => e.shape === 'values')!;
    let ok = false;
    await step(async () => { ok = await store.connect(id, entry.id, { shape: 'values', computer: 'a'.repeat(24), folder: 1, path: '/shop' }); });
    expect(ok).toBe(true);
    expect(store.read().open[id]!.connections[entry.id]).toMatchObject({ path: '/shop' });
    off();
  });
  it('the one in place of Home is open at once: its document is not read a second time', async () => {
    await signedIn();
    shell();
    let id = '';
    await step(async () => { id = await own('Shop'); });
    calls.length = 0;
    const store = createDashboardStore();
    await step(() => pickTheme(`own:${id}`));
    expect(themeReads()).toBe(1);
    // Before the first tile listens: a tile that finds nothing here would ask to be connected.
    expect(store.read().open[id]!.tiles.length).toBeGreaterThan(0);
    const off = store.subscribe(() => {});
    expect(store.read().list).toMatchObject([{ id, active: true }]);
    expect(store.read().open[id]!.tiles.length).toBeGreaterThan(0);
    await step(() => store.open(id));
    expect(themeReads()).toBe(1);
    off();
  });
  it('one that is gone says so in its row and the others stay; one that could not be loaded is read again', async () => {
    await signedIn();
    let gone = '';
    let id = '';
    await step(async () => { gone = await own('Gone', 'beside'); id = await own('Shop', 'beside'); });
    vault.delete(`hoody.hub-theme.${gone}`);
    const store = createDashboardStore();
    const off = store.subscribe(() => {});
    await step(() => store.open(gone));
    expect(store.read()).toMatchObject({ failed: false, list: [{ id: gone, trouble: 'missing' }, { id }], open: {} });
    onFetch((c) => (c.url.includes(`hoody.hub-theme.${id}`) ? { status: 500, body: {} } : answer(c)));
    await step(() => store.open(id));
    expect(store.read()).toMatchObject({ failed: false, list: [{ id: gone, trouble: 'missing' }, { id, trouble: 'unloaded' }], open: {} });
    onFetch(answer);
    await step(() => store.again());
    expect(store.read().list!.find((d) => d.id === id)).not.toHaveProperty('trouble');
    expect(store.read().open[id]!.name).toBe('Shop');
    off();
  });
});
