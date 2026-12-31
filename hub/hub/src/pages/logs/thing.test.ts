import { describe, expect, it } from 'vitest';
import { logsLinkFor } from './links';
import { matches } from './live';
import { searchFromView, viewFromSearch } from './logic';
import { kitPath, LIMITS, piece, predicate } from './rules';
import { addressOf, backOf, hostOf, keptThing, kindSearch, portOf, showsAddress } from './thing';

describe('the thing Logs was opened for', () => {
  it('a web address opens the visits of its last day', () => {
    const u = new URL(logsLinkFor({ computer: 'atlas.00a1', host: 'notes.link.example', behind: 3000, from: '/domains/addresses?address=notes.link.example' }), 'http://x');
    expect(Object.fromEntries(u.searchParams)).toEqual({ computer: 'atlas.00a1', src: 'visits', win: '24h', host: 'notes.link.example', behind: '3000', from: '/domains/addresses?address=notes.link.example' });
  });
  it('takes a host and nothing else', () => {
    expect(hostOf('Notes.Link.example')).toBe('notes.link.example');
    for (const x of [undefined, '', 'localhost', 'a.b/c', 'a b.example', 'https://a.example', '-a.example', '404', `${'a.'.repeat(130)}example`]) expect(hostOf(x), String(x)).toBeUndefined();
  });
  it('leads back to a page of the Hub that holds such things, never elsewhere', () => {
    expect(backOf('/schedules?sel=exec%3Aa')).toEqual({ page: 'schedules', path: '/schedules?sel=exec%3Aa' });
    expect(backOf('/vms/web-1')?.page).toBe('vms');
    for (const x of [undefined, '', 'https://evil.example', '//evil.example', '/domains//evil', '/domainsx', '/keys', '/bots/../keys', '/bots/%2e%2e/keys', '/bots/.%2e/keys', '/bots/%2E./keys','/bots\\x', '/bots#x']) expect(backOf(x), String(x)).toBeUndefined();
  });
  it('a port is a port', () => {
    expect([portOf('3000'), portOf('0'), portOf('65536'), portOf('3e3'), portOf(undefined)]).toEqual([3000, undefined, undefined, undefined, undefined]);
  });
  it('finds one address and no other that ends or begins the same; a port alone by its own addresses', () => {
    const seed = addressOf({ host: 'Notes.example', behind: '3000' }) ?? '';
    expect('https://notes.example/a'.includes(seed)).toBe(true);
    for (const url of ['https://release-notes.example/a', 'https://notes.example.org/', 'https://x.example/notes.example/']) expect(url.includes(seed), url).toBe(false);
    const port = addressOf({ behind: '3000' }) ?? '';
    expect(['https://6f1d-a27c-http-3000.n12.cloud.example/', 'https://6f1d-a27c-http-30001.n12.cloud.example/'].map((u) => u.includes(port))).toEqual([true, false]);
    expect(addressOf({ behind: '0' })).toBeUndefined();
    const fits = `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.ddddd`;
    expect(addressOf({ host: fits })?.length).toBe(LIMITS.searchLen);
    expect(addressOf({ host: `${fits}d`, behind: '3000' })).toBeUndefined();
  });
  it('a Bot is found by the id of its address, never by its host', () => {
    const bot = `bu_${'a1'.repeat(12)}`;
    const search = Object.fromEntries(new URL(logsLinkFor({ bot, host: 'chief.hoody.bot', from: '/bots?sel=chief' }), 'http://x').searchParams);
    expect(addressOf(search)).toBeUndefined();
    const view = viewFromSearch(search);
    expect(view).toMatchObject({ source: 'bots', search: '', bot });
    expect(searchFromView(view)).toMatchObject({ src: 'bots', bot });
    expect(searchFromView(view, { share: true })).not.toHaveProperty('bot');
    expect(keptThing(search, view)).toEqual({ host: 'chief.hoody.bot', from: '/bots?sel=chief' });
    expect(viewFromSearch({ ...search, src: 'visits' })).not.toHaveProperty('bot');
    expect(keptThing(search, viewFromSearch({ src: 'visits' }))).toEqual({});
    expect(viewFromSearch({ bot: 'bu_nothing' })).not.toHaveProperty('bot');
  });
  it('is read together with a path, a status or a request ID; other text looks at every line, and the address steps back', () => {
    const at = '//a.example/';
    const asked = (search: string, address: string = at): string => {
      const p = predicate({ source: 'visits', window: '24h', search, address }, 1e12);
      return p.ok ? (kitPath(p.P, null, 10) ?? '').replace(/^.*excludeService=bots&|&?sinceMs=.*$/g, '') : p.code;
    };
    const path = (x: string) => `path=${encodeURIComponent(x)}`;
    expect(asked('')).toBe(path(at));
    expect(asked('/december')).toBe(path('//a.example/december'));
    expect(asked('/')).toBe(path(at));
    expect(asked('502')).toBe(`status=502&${path(at)}`);
    expect(asked('cover')).toBe(path('cover'));
    expect(asked('/december', 'http-3000.')).toBe(path('/december'));
    expect(asked('//6f1d-http-3000.x.example/december', 'http-3000.')).toBe(path('//6f1d-http-3000.x.example/december'));
    expect(piece(at, `/${'x'.repeat(LIMITS.searchLen - at.length)}`)).toHaveLength(LIMITS.searchLen);
    expect(piece(at, `/${'x'.repeat(LIMITS.searchLen - at.length + 1)}`)).toBeNull(); // never cut: the page would say more than it asked
    const view = { source: 'visits', address: at };
    expect(['', '/december', '502', 'cover'].map((search) => showsAddress({ ...view, search }))).toEqual([true, true, true, false]);
    expect(showsAddress({ ...view, source: 'bots', search: '' })).toBe(false);
  });
  it('holds for the lines that come in live as well', () => {
    const p = predicate({ source: 'visits', window: '24h', search: '200', address: '//a.example/' }, 1e12);
    const line = (url: string) => ({ id: 1, tsMs: 1e12, source: 'edge', kind: 'request', status: 200, url });
    expect(p.ok && [line('https://a.example/x'), line('https://b.example/x')].map((e) => matches(p.P, e))).toEqual([true, false]);
  });
  it('a kind of problem is searched by its path, at a port inside the address its newest line names', () => {
    expect(kindSearch('//a.example/', '/december', 'https://a.example/december')).toBe('/december');
    expect(kindSearch(undefined, '/december', 'https://a.example/december')).toBe('/december');
    expect(kindSearch('http-3000.', '/december', 'https://6f1d-http-3000.x.example/december?a=1')).toBe('//6f1d-http-3000.x.example/december');
    expect(kindSearch('http-3000.', '/december', undefined)).toBe('/december');
  });
  it('belongs to the sources whose lines hold addresses', () => {
    expect(viewFromSearch({ host: 'a.example', src: 'visits' })).toMatchObject({ address: '//a.example/', search: '' });
    expect(viewFromSearch({ host: 'a.example' })).toMatchObject({ source: 'everything', address: '//a.example/' });
    for (const x of [{ src: 'programs' }, { src: 'bots' }, { program: '1' }] as Record<string, string>[]) expect(viewFromSearch({ host: 'a.example', ...x })).not.toHaveProperty('address');
  });
  it('stays in the link while the view is about it, also while a search looks elsewhere', () => {
    const link = { host: 'a.example', behind: '3000', from: '/domains' };
    const view = { source: 'visits', address: '//a.example/', program: null, script: null };
    expect(keptThing(link, view)).toEqual(link);
    expect(keptThing(link, { source: 'visits', program: null, script: null })).toEqual({});
    expect(keptThing(link, { ...view, source: 'decisions' })).toEqual({});
    expect(keptThing({ ...link, behind: 'x', from: 'https://evil.example' }, view)).toEqual({ host: 'a.example' });
    expect(keptThing({ program: '1', from: '/programs' }, { ...view, source: 'programs', program: '1' })).toEqual({ from: '/programs' });
    expect(keptThing({ program: '1', from: '/programs' }, { ...view, source: 'programs', program: '2' })).toEqual({});
  });
});
