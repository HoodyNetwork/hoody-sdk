import { describe, expect, it } from 'vitest';
import { BOARD_BROWSER_IDS, fixtureWorld } from '@core';
import { USUAL, changed, moreFault, moreQuery } from './inside/start';
import { changeOf, isSame, startedOf } from './inside/started';
import { EACH, addressList, byServer, filesOf, freeNumber, machine, memoryTight, metadataOf, numbersToAsk, pageOf, recordingOf, selection, siteOf, statusOf, stillDue, tabsOf, validIndex, type Item } from './logic';

const generation = 'gen_0123456789abcdef';
const running = {
  state: 'running', routed: true, attached: false, tabs: 1, browserName: 'chromium',
  instanceGeneration: generation, uptimeSec: 25, headless: false, handoff: null, cdpUrl: null,
};
const handoff = {
  handoffId: 'hof_' + 'b'.repeat(48), reason: 'verification', private: true, tabId: 1,
  expiresAt: '2026-10-23T09:10:00Z', challengeId: 'ch_' + generation + ':1',
};

describe('Browser addresses and observations', () => {
  it('keeps full computer ids out of a selection and uses the Board number range', () => {
    const computer = machine(fixtureWorld.computer('atlas'))[0]!;
    expect(selection({ computer, index: 1 })).not.toContain(computer.id);
    expect(validIndex(BOARD_BROWSER_IDS[1])).toBe(true);
    for (const n of [0, 1.5, NaN, BOARD_BROWSER_IDS[1] + 1]) expect(validIndex(n)).toBe(false);
  });

  it('recognizes a waiting CAPTCHA only in the selected browser generation', () => {
    expect(statusOf({ ...running, handoff }, 1).handoff).toMatchObject({ challenge: true, private: true, tab: 1 });
    for (const change of [{ private: 1 }, { tabId: 0 }, { handoffId: '' }, { reason: null }, { expiresAt: '' },
      { challengeId: 'ch_gen_aaaaaaaaaaaaaaaa:1' }]) {
      expect(() => statusOf({ ...running, handoff: { ...handoff, ...change } }, 1)).toThrow();
    }
  });

  it.each([
    { state: 'unknown' }, { routed: false }, { attached: 1 }, { tabs: -1 }, { uptimeSec: null },
    { instanceGeneration: null }, { browserName: null }, { headless: null }, { cdpUrl: true },
    { state: 'stopped' }, { headless: true, handoff }, { handoff: [] },
  ])('refuses incomplete or contradictory status %o', change => {
    expect(() => statusOf({ ...running, ...change }, 1)).toThrow();
  });

  it.each(['attached', 'handoff', 'cdpUrl'] as const)('reads the status of an older program that does not send %s', field => {
    const { [field]: _left, ...older } = running;
    expect(statusOf(older, 1)).toEqual(statusOf(running, 1));
    expect(statusOf({ state: 'stopped', routed: true, tabs: 0, browserName: null, instanceGeneration: null, uptimeSec: null, headless: null }, 1))
      .toMatchObject({ state: 'stopped', attached: false, handoff: null, cdp: null });
  });

  it('finds a number for the preview also when the last one is in use', () => {
    const at = (index: number, state = 'running') => ({ index, entry: { session: { state } } }) as unknown as Item;
    const last = BOARD_BROWSER_IDS[1];
    expect(freeNumber([])).toBe(1);
    expect(freeNumber([at(1), at(2)])).toBe(3);
    expect(freeNumber([at(last)])).toBe(1);
    expect(freeNumber([at(1), at(2, 'stopped'), at(last)])).toBe(2);
    // One that did not answer may be in use.
    expect(freeNumber([{ index: 1, entry: undefined } as unknown as Item])).toBe(2);
    expect(validIndex(freeNumber(Array.from({ length: last }, (_, i) => at(i + 1))))).toBe(true);
  });

  it('keeps a site only and refuses ambiguous active tabs', () => {
    const tab = { id: 1, isActive: true, url: 'https://hoody.com/path?x=1#part' };
    expect(siteOf(tab.url)).toBe('hoody.com');
    expect(() => tabsOf([tab, { ...tab, id: 2 }])).toThrow();
    expect(() => tabsOf([tab, { ...tab, isActive: false }])).toThrow();
    for (const change of [{ id: -1 }, { url: 1 }, { isActive: 'yes' }]) expect(() => tabsOf([{ ...tab, ...change }])).toThrow();
  });

  it('does not mix metadata, recordings or files across a restart', () => {
    const other = { instanceGeneration: 'gen_aaaaaaaaaaaaaaaa' };
    expect(() => metadataOf(other, generation)).toThrow();
    expect(() => filesOf({ ...other, artifacts: [], count: 0 }, generation)).toThrow();
    expect(() => recordingOf({ ...other, recordingId: 'rec_' + 'a'.repeat(48), mode: 'events', eventCount: 1, state: 'active' }, generation)).toThrow();
  });

  it('says which proxy a browser has, and never "none" where it did not say', () => {
    const of = (more: object) => metadataOf({ instanceGeneration: generation, ...more }, generation).proxy;
    expect(of({ proxy: { server: 'socks5://fra1.proxy.example:1080', bypass: null, hasAuth: true } })).toEqual({ at: 'fra1.proxy.example:1080' });
    expect(of({ proxy: { server: 'http://[2001:db8::1]:8080' } })).toEqual({ at: '[2001:db8::1]:8080' });
    expect(of({ proxy: null })).toBeNull();
    expect(of({})).toBeUndefined();
    expect(of({ proxy: null, launchArguments: ['--proxy-server=***'] })).toEqual({ at: '' });
    expect(of({ proxy: null, launchArguments: ['-proxy-server=***'] })).toEqual({ at: '' });
    expect(of({ proxy: null, launchArguments: ['--proxy-bypass-list=localhost'] })).toBeNull();
    expect(of({ proxy: null, profileKeys: ['launch.firefoxUserPrefs'] })).toBeUndefined();
  });

  it('never shows a name or password of a proxy, nor an id of a computer', () => {
    const at = (server: unknown) => metadataOf({ instanceGeneration: generation, proxy: { server } }, generation).proxy;
    for (const server of ['http://user:pass@proxy.example:8080', 'user:pass@proxy.example:8080', 'http://proxy.example:8080/?token=x', 'http://' + 'a'.repeat(24) + '-http-1.node.example.com:80', 7])
      expect(at(server)).toEqual({ at: '' });
  });

  it('shows no id of a computer as a site or as a name', () => {
    const own = 'https://' + 'a'.repeat(24) + '-' + 'b'.repeat(24);
    expect(siteOf(own + '-http-8080.node.example.com/x')).toBe(':8080');
    expect(siteOf(own + '-notes-1.node.example.com/')).toBe('notes-1');
    expect(metadataOf({ instanceGeneration: generation, sessionId: 's1', sessionName: 's1' }, generation).name).toBe('');
    expect(metadataOf({ instanceGeneration: generation, sessionId: 's1', sessionName: 'prices-1' }, generation).name).toBe('prices-1');
  });
});

describe('Starting several browsers', () => {
  const plan = (name: string, server_name: string, count = 1) => ({ computer: { name, server_name }, count });

  it('never starts two at once on one server, and runs four servers at most', async () => {
    const now = new Map<string, number>();
    let most = 0;
    const plans = ['a', 'a', 'b', 'c', 'd', 'e', 'f'].map((server, i) => plan('c' + i, server));
    const ran: string[] = [];
    await byServer(plans, async ({ computer }) => {
      now.set(computer.server_name, (now.get(computer.server_name) ?? 0) + 1);
      expect(now.get(computer.server_name)).toBe(1);
      most = Math.max(most, [...now.values()].reduce((sum, n) => sum + n, 0));
      await new Promise(done => { setTimeout(done, 1); });
      now.set(computer.server_name, 0);
      ran.push(computer.name);
      return true;
    }, () => { throw new Error('nothing is skipped'); });
    expect(ran.sort()).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    expect(most).toBe(4);
  });

  it('gives a server no more after a start there went wrong, and the others go on', async () => {
    const ran: [string, number][] = [];
    const skipped: string[] = [];
    await byServer([plan('one', 'a', 2), plan('two', 'b', 3), plan('three', 'a')],
      async ({ computer }, before) => { ran.push([computer.name, before]); return computer.name !== 'one'; }, ({ computer }) => skipped.push(computer.name));
    expect(ran).toEqual([['one', 0], ['two', 2]]);
    expect(skipped).toEqual(['three']);
  });

  it('warns when the chosen number does not fit into the memory left', () => {
    const memory = { used: 0, total: EACH * 4 };
    expect(memoryTight(memory, 4)).toBe(false);
    expect(memoryTight(memory, 5)).toBe(true);
    expect(memoryTight({ used: 95, total: 100 })).toBe(true);
  });

  it('takes each address once and names the lines that are none', () => {
    expect(addressList('example.com\nhttps://example.com, example.org/news')).toEqual({ urls: ['https://example.com/', 'https://example.org/news'], wrong: [] });
    expect(addressList('ftp://example.com').wrong).toEqual(['ftp://example.com']);
  });

  it('asks four numbers more only while one of the last four may run', () => {
    expect(numbersToAsk(() => undefined)).toEqual([1, 2, 3, 4]);
    expect(numbersToAsk(n => (n === 3 ? 'on' : 'off'))).toHaveLength(8);
  });

  it('takes pictures of a browser at work, but does not keep a forgotten one alive', () => {
    const now = 1_000_000;
    const at = (part: Partial<Parameters<typeof stillDue>[0]>) =>
      stillDue({ doing: 'free', pointed: false, changed: false, wrong: false, kept: false, used: undefined, tried: now - 11_000, ...part }, now);
    expect(at({ doing: 'waits', changed: true })).toBe(false);
    expect(at({ doing: 'works' })).toBe(true);
    expect(at({ doing: 'works', tried: now - 9000 })).toBe(false);
    // Free: while its last use is less than ten minutes ago, and none once it is forgotten, also no first one.
    expect(at({ used: now - 9 * 60_000 })).toBe(true);
    expect(at({ used: now - 11 * 60_000 })).toBe(false);
    expect(at({ used: now - 11 * 60_000, tried: undefined })).toBe(false);
    expect(at({ pointed: true, tried: undefined })).toBe(true);
    expect(at({})).toBe(false);
    // Another page opened in it, also long after its last picture: at once.
    expect(at({ changed: true, tried: now - 2000 })).toBe(true);
    expect(at({ changed: true, tried: now - 1000 })).toBe(false);
    // The picture shows another page than the one named.
    expect(at({ wrong: true })).toBe(true);
    // A page the person had to themselves is asked rarely, until another one opens.
    expect(at({ kept: true, doing: 'works' })).toBe(false);
    expect(at({ kept: true, changed: true, tried: now - 2000 })).toBe(true);
    // The person points at it.
    expect(at({ pointed: true, tried: now - 3000 })).toBe(true);
    expect(at({ pointed: true, tried: now - 1000 })).toBe(false);
  });

  it('knows a picture by the tab and site it shows', () => {
    const tab = (id: number, active: boolean, site: string) => ({ id, active, site });
    expect(pageOf(undefined)).toBe('');
    expect(pageOf([tab(1, false, 'www.google.com'), tab(2, true, 'news.ycombinator.com')])).toBe('2 news.ycombinator.com');
    expect(pageOf([tab(1, true, 'www.google.com')])).not.toBe(pageOf([tab(1, true, 'news.ycombinator.com')]));
  });

  // As hoody-browser answered on hoody.com, 30 December.
  const said = (options: Record<string, unknown>, more: Record<string, unknown> = {}) => startedOf({
    browserName: 'chromium', headless: false, locale: 'en-US', timezoneId: 'UTC', proxy: null, isMobile: null, permissions: [], allowedOrigins: null, viewport: null, ...options, ...more,
    optionSources: { browser: 'default', stealth: 'default', display: 'explicit', showBrowser: 'explicit', viewport: 'explicit', launchArguments: 'explicit', locale: 'default', timezoneId: 'default', proxy: 'default', allowedOrigins: 'default',
      ...Object.fromEntries(Object.keys(options).map(key => [key, 'explicit'])) },
  });

  it('knows what a browser was started with, and an older program that does not say', () => {
    expect(said({})).toMatchObject({ more: USUAL, others: 0, login: false, hidden: false, limits: true });
    expect(startedOf({ locale: 'de-DE', proxy: null })).toBeUndefined();
    const chosen = said({ locale: 'de-DE', timezoneId: 'Europe/Berlin', proxy: { server: 'socks5://127.0.0.1:1080', hasAuth: true }, colorScheme: 'dark', permissions: ['geolocation', 'midi'], allowedOrigins: ['http://localhost:3000', 'https://github.com'], userAgent: 'x' }, { defaultMotion: 'smooth' });
    expect(chosen).toMatchObject({ login: true, others: 2, more: { ...USUAL, locale: 'de-DE', zone: 'Europe/Berlin', proxy: 'socks5://127.0.0.1:1080', look: 'dark', allow: ['geolocation'], only: 'http://localhost:3000\ngithub.com', natural: true } });
    // The ids in an address of one's own computer never show.
    expect(said({ proxy: { server: 'socks5://' + 'a1'.repeat(12) + '.hoody.com:1080', hasAuth: false } })).toMatchObject({ hidden: true, more: { proxy: '' } });
  });

  it('a change names only what changes, and clears what was emptied', () => {
    const was = said({ locale: 'de-DE', proxy: { server: 'socks5://a.example:1080', hasAuth: true }, colorScheme: 'dark', permissions: ['geolocation', 'midi'], isMobile: true, hasTouch: true, webrtcPolicy: 'disable_non_proxied_udp' })!;
    expect(isSame(changeOf(was, was.more))).toBe(true);
    expect(changeOf(was, { ...was.more, locale: 'fr-FR' })).toEqual({ set: { locale: 'fr-FR' }, unset: [] });
    expect(changeOf(was, { ...was.more, locale: '', look: 'usual', phone: false })).toEqual({ set: { noViewport: true }, unset: ['locale', 'isMobile', 'hasTouch', 'colorScheme'] });
    // Without its proxy the browser hides the address another way, and a new proxy never gets the old one's password.
    expect(changeOf(was, { ...was.more, proxy: '' })).toEqual({ set: { webrtcPolicy: 'default_public_interface_only' }, unset: ['proxyServer'] });
    expect(changeOf(was, { ...was.more, proxy: 'http://b.example:80' })).toEqual({ set: { proxyServer: 'http://b.example:80' }, unset: ['proxyUsername', 'proxyPassword'] });
    // What this page has no box for stays allowed.
    expect(changeOf(was, { ...was.more, allow: ['camera'] })).toEqual({ set: { permissions: ['midi', 'camera'] }, unset: [] });
    expect(changeOf(was, { ...was.more, only: 'github.com' })).toEqual({ set: { allowedOrigins: ['https://github.com'] }, unset: [] });
    // The list of sites that go past a proxy goes with that proxy.
    const past = said({ proxy: { server: 'socks5://a.example:1080', bypass: '*.local', hasAuth: false } })!;
    expect(changeOf(past, { ...past.more, proxy: 'http://b.example:80' })).toEqual({ set: { proxyServer: 'http://b.example:80' }, unset: ['proxyBypass'] });
  });

  it('a limit an agent set can be changed here: names without a dot stay, and so does what is no site', () => {
    const was = said({ allowedOrigins: ['http://localhost:3000', 'https://intranet', 'https://github.com', 'data:'] })!;
    expect(was).toMatchObject({ others: 1, more: { only: 'http://localhost:3000\nhttps://intranet\ngithub.com' } });
    const only = was.more.only + '\ndocs.hoody.com';
    expect(moreFault({ ...was.more, only })).toBeUndefined();
    expect(changeOf(was, { ...was.more, only })).toEqual({ set: { allowedOrigins: ['http://localhost:3000', 'https://intranet', 'https://github.com', 'https://docs.hoody.com', 'data:'] }, unset: [] });
    expect(moreFault({ ...USUAL, only: 'localhost:3000' })).toBeUndefined();
    expect(moreFault({ ...USUAL, only: 'github' })).toBe('only');
  });

  it('sends only the start options that differ from the usual', () => {
    // The limit on sites travels in the body: in the address the program refuses the start.
    expect(moreQuery({ ...USUAL, only: 'github.com' }, '')).not.toHaveProperty('allowedOrigins');
    expect(changed(USUAL)).toBe(0);
    expect(moreQuery(USUAL, '')).toEqual({ start: true, showBrowser: true, noViewport: true, launchArguments: '["--window-size=1100,823","--window-position=0,0"]' });
    expect(moreQuery({ ...USUAL, engine: 'firefox' }, '')).not.toHaveProperty('launchArguments');
    expect(moreQuery({ ...USUAL, phone: true, locale: 'de-DE' }, 'prices')).toMatchObject({ sessionName: 'prices', locale: 'de-DE', isMobile: true });
    // Signs without a site would start without any limit.
    expect(moreFault({ ...USUAL, only: ' , ' })).toBe('only');
    expect(moreFault({ ...USUAL, proxy: 'no address' })).toBe('proxy');
    expect(moreFault({ ...USUAL, engine: 'firefox', phone: true })).toBe('firefox');
  });
});
