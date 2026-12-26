// The account's own themes over the transport (hubThemes.ts): what is asked at start and when again, the vault's answers
// as the keeper's words, one change after the other, and an answer that comes for an account no longer shown.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dashboardExamples } from '../kit/theme/v3/examples';
import type { Kept, Listed } from '../kit/theme/v3/keeper';
import { setIdentity } from './ctx';
import { onPending } from './api';
import { hostEnv } from './host-env';
import { bringThemeBack, deleteTheme, hubThemes, keepTheme, openTheme, READ_GAP_MS, refreshHubThemes, renameTheme, startHubThemes } from './hubThemes';
import { boot, calls, deferred, onFetch, R1, settle, type Call, type Reply } from './test/env';

const LIST = 'hoody.hub-themes';
const keyOf = (c: Call): string | null => /\/api\/v1\/vault\/keys\/([^/?]+)/.exec(c.url)?.[1] ?? null;
const asked = (): string[] => calls.filter((c) => c.url.includes('/vault')).map((c) => `${c.method} ${keyOf(c) ?? 'names'}`);
const theme = (name: string) => ({ name, place: 'beside' as const, draft: false, document: dashboardExamples()[0]!.doc, connections: {} });

let vault: Map<string, { value: string; etag: string }>;
let first: ((c: Call) => Reply | Promise<Reply> | undefined) | null;
let n = 0;
/** The API's vault: a strong ETag per version, If-Match and If-None-Match, if_missing=empty. */
function answer(c: Call): Reply | Promise<Reply> {
  const own = first?.(c);
  if (own) return own;
  const key = keyOf(c);
  if (!c.url.includes('/vault')) return { status: 200, body: { data: {} } };
  if (key === null) return { status: 200, body: { data: [...vault.keys()].map((k) => ({ key: k })), next_cursor: null } };
  const had = vault.get(key);
  if (c.method === 'DELETE') return vault.delete(key) ? { status: 200, body: {} } : { status: 404, body: {} };
  if (c.method === 'GET') {
    return had
      ? { status: 200, body: { data: { key, value: had.value, created_at: 'x', updated_at: 'x' } }, headers: { etag: had.etag } }
      : { status: 200, body: { data: { key, value: null, created_at: null, updated_at: null } } };
  }
  if (c.headers['if-none-match'] === '*' ? had : c.headers['if-match'] !== had?.etag) return { status: 412, body: { error: 'PRECONDITION_FAILED' } };
  vault.set(key, { value: c.body.value, etag: `"v${++n}"` });
  return { status: 200, body: { data: { key, value: c.body.value } }, headers: { etag: `"v${n}"` } };
}
const good = <T extends Kept | Listed>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error(r.why); return r as Extract<T, { ok: true }>; };

let stop: () => void;
beforeEach(() => {
  vault = new Map();
  first = null;
  boot({ realm: R1 });
  onFetch(answer);
});
afterEach(() => { stop(); vi.useRealTimers(); });
const start = async (): Promise<void> => { stop = startHubThemes(); await settle(); };

describe('at start', () => {
  it('a person without a theme: one read of one key, Global, and nothing more', async () => {
    await start();
    expect(asked()).toEqual([`GET ${LIST}`]);
    expect(calls[0]!.url).toMatch(/hoody\.hub-themes\?if_missing=empty$/);
    expect(hubThemes()).toMatchObject({ s: 'none', list: null });
  });
  it('with themes: the list alone, no document', async () => {
    await start();
    good(await keepTheme(theme('Shop')));
    stop();
    calls.length = 0;
    await start();
    expect(asked()).toEqual([`GET ${LIST}`]);
    expect(hubThemes()).toMatchObject({ s: 'ready', list: { entries: [{ name: 'Shop' }] } });
  });
  it('nobody signed in: nothing is asked', async () => {
    boot({ signedIn: false });
    onFetch(answer);
    await start();
    expect(asked()).toEqual([]);
  });
  it.each<[string, Reply, string]>([
    ['refused', { status: 403, body: { error: 'INSUFFICIENT_PERMISSIONS' } }, 'right'],
    ['not reached', { status: 503, body: {} }, 'failed'],
    ['no answer of its own kind', { status: 200, body: { data: { value: 7 } } }, 'failed'],
    ['a list that is none', { status: 200, body: { data: { value: '[]', created_at: 'x', updated_at: 'x' } }, headers: { etag: '"a"' } }, 'broken'],
  ])('%s', async (_what, reply, s) => {
    first = (c) => (c.method === 'GET' && c.url.includes('/vault') ? reply : undefined);
    await start();
    expect(hubThemes()).toMatchObject({ s, list: null });
  });
  it('again on focus, not sooner than the gap; a list that was known stays when it fails', async () => {
    await start();
    good(await keepTheme(theme('Shop')));
    await refreshHubThemes();
    calls.length = 0;
    window.dispatchEvent(new Event('focus'));
    await settle();
    expect(asked()).toEqual([]);
    first = (c) => (c.url.includes('/vault') ? { status: 503, body: {} } : undefined);
    const now = Date.now() + READ_GAP_MS;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    window.dispatchEvent(new Event('focus'));
    await settle();
    clock.mockRestore();
    expect(asked().length).toBeGreaterThan(0);
    expect(hubThemes()).toMatchObject({ s: 'failed', list: { entries: [{ name: 'Shop' }] } });
    expect(hostEnv()).toBeTruthy();
  });
});

describe('a change', () => {
  it('sends the version it read; never a realm, never metadata', async () => {
    await start();
    calls.length = 0;
    const { id } = good(await keepTheme(theme('Shop')));
    const puts = calls.filter((c) => c.method === 'PUT');
    expect(puts.map(keyOf)).toEqual([`hoody.hub-theme.${id}`, LIST]);
    expect(puts.map((c) => c.headers['if-none-match'])).toEqual(['*', '*']);
    good(await renameTheme(id, 'Wall'));
    expect(calls.at(-1)!.headers['if-match']).toMatch(/^"v\d+"$/);
    expect(calls.some((c) => c.url.includes('realm_id'))).toBe(false);
    expect(calls.filter((c) => c.method === 'PUT').every((c) => Object.keys(c.body).join() === 'value')).toBe(true);
    expect(await openTheme(id)).toMatchObject({ ok: true, theme: { id } });
  });
  it('two at once run one after the other, and both hold', async () => {
    await start();
    const both = await Promise.all([keepTheme(theme('One')), keepTheme(theme('Two'))]);
    both.forEach(good);
    expect(hubThemes()).toMatchObject({ busy: false, list: { entries: [{ name: 'One' }, { name: 'Two' }] } });
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(4);
  });
  it('overtaken on the list by another device: laid on theirs', async () => {
    await start();
    const { id } = good(await keepTheme(theme('One')));
    let once = true;
    first = (c) => {
      if (once && c.method === 'PUT' && keyOf(c) === LIST) {
        once = false;
        const at = vault.get(LIST)!;
        vault.set(LIST, { value: JSON.stringify({ ...JSON.parse(at.value), active: 'simple' }), etag: '"theirs"' });
      }
      return undefined;
    };
    expect(good(await renameTheme(id, 'Two')).list).toMatchObject({ active: 'simple', entries: [{ name: 'Two' }] });
  });
  it.each<[string, Reply, string]>([
    ['the vault is full', { status: 400, body: { error: 'VAULT_LIMIT_EXCEEDED' } }, 'room'],
    ['no right', { status: 403, body: { error: 'INSUFFICIENT_PERMISSIONS' } }, 'right'],
  ])('%s', async (_what, reply, why) => {
    await start();
    first = (c) => (c.method === 'PUT' ? reply : undefined);
    expect(await keepTheme(theme('One'))).toMatchObject({ ok: false, why });
    expect(vault.size).toBe(0);
  });
  it('a lost answer: read back, sent once, and no notice of core', async () => {
    const notice = vi.fn();
    const off = onPending(notice);
    await start();
    first = (c) => {
      if (c.method !== 'PUT' || keyOf(c) === LIST) return undefined;
      vault.set(keyOf(c)!, { value: c.body.value, etag: '"landed"' });
      return { status: 0, network: true };
    };
    const { id } = good(await keepTheme(theme('One')));
    off();
    expect(calls.filter((c) => c.method === 'PUT' && keyOf(c) === `hoody.hub-theme.${id}`)).toHaveLength(1);
    expect(hubThemes().list?.entries).toHaveLength(1);
    expect(notice).not.toHaveBeenCalled();
  });
  it('deleted and brought back: nothing is removed from the vault', async () => {
    await start();
    const { id } = good(await keepTheme(theme('One')));
    good(await deleteTheme(id));
    good(await bringThemeBack(id));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(hubThemes().list?.entries).toMatchObject([{ id, gone: null }]);
  });
});

it('an answer for an account that is no longer shown is dropped', async () => {
  const held = deferred<Reply>();
  first = (c) => (keyOf(c) === LIST ? held.p : undefined);
  await start();
  first = null;
  setIdentity({ id: 'f'.repeat(24), banned: false });
  held.res({ status: 200, body: { data: { value: '{"v":1,"themes":[],"active":"simple"}', created_at: 'x', updated_at: 'x' } }, headers: { etag: '"a"' } });
  await settle();
  expect(hubThemes().list?.active ?? null).toBeNull();
});
