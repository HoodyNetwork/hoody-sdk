// login-door.ts: when a program's own page waits, what the browser is told and what it never is, and how a new tab opens.
// With a stand-in for the computer's addresses (a password rule per program) and for the browser's memory (handLogin).
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { containersRoute } from './computer';
import { forgetLogin, LOGINS_KEY, loginWanted, noteRuleRows, resetComputerLogin, signIn, type LoginPlace } from './computer-login';
import type { Target } from './ctx';
import { cryptIdleForTests, cryptReady } from './cryptStore';
import { hostEnv, installHostEnv, openTab, resetHostEnvForTests } from './host-env';
import { targetOfPortUrl } from './hosts';
import { doorAt, doorNeeded, openReady, watchProgramLinks } from './login-door';
import './power';
import { accountPref } from './prefs';
import { defineQuery, queryClient } from './query';
import { shutOut } from './shut-out';
import { boot, calls, onFetch, PROXY, R1, tick, type Call, type Reply } from './test/env';

const P = 'a'.repeat(24), C = 'b'.repeat(24), D = 'd'.repeat(24);
const T: Target = { project: { id: P }, container: { id: C, server_name: 'sv1' } };
const address = (program: string, path = '/', computer = C): string => `https://${P}-${computer}-${program}.sv1.${PROXY}${path}`;
const at = (program: string): LoginPlace => ({ target: T, program });
const ADA = { user: 'ada', password: 'p@ss:/w' }, OLD = { user: 'ada', password: 'before' };
const header = (l: { user: string; password: string }): string => 'Basic ' + btoa(`${l.user}:${l.password}`);
const keep = { remember: true, project: false } as const, forProject = { remember: true, project: true } as const;

let wants: string | null;
/** Programs that ask; every other one is open. */
let asks: ReadonlySet<string>;
const programOfCall = (c: Call): string => new URL(c.url).hostname.split('.')[0]!.slice(50);
const edge = (c: Call): Reply => (wants !== null && asks.has(programOfCall(c)) && c.headers.authorization !== wants
  ? { status: 401, body: {}, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } }
  : { status: 200, body: {} });
/** The edge, but this program answers a request it lets in only after a minute. */
const slow = (program: string) => (c: Call): Reply => { const r = edge(c); return r.status === 200 && programOfCall(c) === program ? { ...r, delayMs: 60_000 } : r; };
const read = (): string[] => calls.map((c) => programOfCall(c) + (c.headers.authorization ? ' with login' : ''));
const hand = vi.fn((_host: string, _path: string, _user: string, _password: string): Promise<boolean> => Promise.resolve(true));
const told = (): string[] => hand.mock.calls.map(([host]) => host.split('.')[0]!.slice(50));
/** What the promise gave, or null while it is out. */
const watch = <T>(p: Promise<T>): (() => T | null) => { let got: T | null = null; void p.then((v) => { got = v; }); return () => got; };

beforeEach(async () => {
  const env = { ...hostEnv(), handLogin: hand };
  resetHostEnvForTests({ unresolved: true });
  installHostEnv(env);
  boot({ realm: R1 });
  await cryptReady();
  wants = header(ADA);
  asks = new Set(['agent-1', 'files-1', 'display-3', 'n-3', 'terminal-1', 'http-3000']);
  onFetch(edge);
  calls.length = 0;
  hand.mockReset().mockResolvedValue(true);
});
afterEach(() => { vi.useRealTimers(); resetHostEnvForTests(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the address of a program', () => {
  it('gives back the target it was made for; nothing else has one', () => {
    expect(targetOfPortUrl(address('files-1', '/x?y=1'))).toEqual(T);
    for (const other of ['https://example.com/', address('files-1').replace('https:', 'http:'), address('files-1').replace(PROXY, 'evil.test'), address('files-1').replace('https://', 'https://u:p@'), 'no address']) expect(targetOfPortUrl(other)).toBeNull();
    expect(doorAt(address('files-1'))).toBe(`${C}/files-1`);
    expect(doorAt('https://example.com/')).toBeUndefined();
  });
});

describe('a program\'s page in a frame', () => {
  it('opens at once, with no request, where the computer\'s row says that it has no access rules', async () => {
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: false }]);
    expect(doorNeeded(address('files-1'))).toBe(false);
    expect(doorNeeded('https://example.com/')).toBe(false);
    expect(await openReady(address('files-1'))).toBe('open');
    expect(calls).toEqual([]);
    expect(hand).not.toHaveBeenCalled();
  });
  it('a computer with access rules is read first: a program that is open opens, and is not read a second time', async () => {
    noteRuleRows([{ id: C, has_proxy_permissions: true }]);
    expect(doorNeeded(address('code-1'))).toBe(true);
    expect(await openReady(address('git-1'))).toBe('open');
    expect(read()).toEqual(['git-1']);
    expect(doorNeeded(address('git-1'))).toBe(false);
    expect(hand).not.toHaveBeenCalled();
  });
  it('a page that just loaded has no rows yet: the list tells first, and nothing is read of a computer without access rules', async () => {
    const found = watch(openReady(address('http-8080')));
    await tick();
    expect(found()).toBeNull();
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: false }]);
    await vi.waitFor(() => expect(found()).toBe('open'));
    expect(calls).toEqual([]);
  });
  it('the list says that it has access rules, or does not come: the address is read, so the browser never asks before the Hub knows', async () => {
    const found = watch(openReady(address('files-1')));
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: true }]);
    await vi.waitFor(() => expect(found()).toBe('asks'));
    resetComputerLogin();
    vi.useFakeTimers();
    const late = watch(openReady(address('files-1')));
    await vi.advanceTimersByTimeAsync(1_400);
    expect(read()).toEqual(['files-1']);
    await vi.advanceTimersByTimeAsync(200);
    expect(late()).toBe('asks');
  });
  it('the Hub loads again: a computer known to have no access rules opens at once, with no wait and no request', async () => {
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: false }, { id: D, project_id: P, has_proxy_permissions: false }]);
    resetComputerLogin();
    expect(doorNeeded(address('http-8080'))).toBe(false);
    expect(doorNeeded(address('http-8080', '/', D))).toBe(false);
    // Rules were set since: from the next list on it is asked first, also after another load.
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: true }]);
    expect(doorNeeded(address('http-8080'))).toBe(true);
    resetComputerLogin();
    expect(doorNeeded(address('http-8080'))).toBe(true);
    expect(doorNeeded(address('http-8080', '/', D))).toBe(false);
    expect(calls).toEqual([]);
  });
  it('a computer that was open and asks a call of the Hub\'s is no longer remembered as open', async () => {
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: false }]);
    await signIn(at('files-1'), ADA, keep);
    forgetLogin(T);
    // Another page of the list: it says nothing new about this computer, and its old row is no longer true.
    noteRuleRows([{ id: D, project_id: P, has_proxy_permissions: false }]);
    expect(doorNeeded(address('http-8080'))).toBe(true);
    resetComputerLogin();
    expect(doorNeeded(address('http-8080'))).toBe(true);
    expect(doorNeeded(address('http-8080', '/', D))).toBe(false);
    // A row read since says so again.
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: false }]);
    expect(doorNeeded(address('http-8080'))).toBe(false);
  });
  it('a computer the list that was read does not hold is read at every load, also one remembered as open: nothing would tell when its rules change', async () => {
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: false }]);
    for (let i = 0; i < 2; i++) {
      resetComputerLogin();
      noteRuleRows([{ id: D, project_id: P, has_proxy_permissions: false }]);
      expect(await openReady(address('http-8080'))).toBe('open');
    }
    expect(read()).toEqual(['http-8080', 'http-8080']);
  });
  it('the wait for the list takes nothing from the time an address has to answer', async () => {
    onFetch((c) => ({ ...edge(c), delayMs: 3_000 }));
    vi.useFakeTimers();
    const found = watch(openReady(address('files-1')));
    await vi.advanceTimersByTimeAsync(4_400);
    expect(found()).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(found()).toBe('asks');
  });
  it.each([['the first page of the list', 1], ['a later page', 2]] as const)('hears of access rules from the read itself, before any page draws it: %s', async (_name, page) => {
    onFetch((c) => (c.url.includes('/computers') ? { status: 200, body: { data: { computers: [{ id: C, project_id: P, has_proxy_permissions: false }] } } } : edge(c)));
    const list = defineQuery(containersRoute, { input: (n: number) => ({ query: { page: n, limit: 100 } }) });
    let needed: boolean | null = null;
    const off = queryClient.getQueryCache().subscribe((e) => { if (e.type === 'updated' && e.action.type === 'success') needed = doorNeeded(address('files-1')); });
    await list.fetch(page);
    off();
    expect(needed).toBe(false);
  });
  it('no login kept: it says that the address asks, and the Hub wants one there', async () => {
    noteRuleRows([{ id: C, has_proxy_permissions: null }]);
    expect(await openReady(address('files-1'))).toBe('asks');
    expect(loginWanted(`${C}/files-1`)).toMatchObject(at('files-1'));
    expect(hand).not.toHaveBeenCalled();
  });
  it('tells the browser the login once the address took it, with the program\'s siblings, and not again right after', async () => {
    await signIn(at('agent-1'), ADA, keep);
    calls.length = 0;
    expect(doorNeeded(address('display-3'))).toBe(true);
    expect(await openReady(address('display-3', '/?x=1'))).toBe('open');
    expect(read().sort()).toEqual(['display-3', 'display-3 with login', 'n-3', 'n-3 with login']);
    expect(hand.mock.calls.map((c) => c.slice(1))).toEqual([['/api/v1/display/health', 'ada', ADA.password], ['/api/v1/notifications/health', 'ada', ADA.password]]);
    expect(told().sort()).toEqual(['display-3', 'n-3']);
    calls.length = 0;
    expect(await openReady(address('display-3'))).toBe('open');
    expect(calls).toEqual([]);
    expect(hand).toHaveBeenCalledTimes(2);
  });
  it('a login stored under the short name before is the login of Notifications', async () => {
    accountPref<unknown>(LOGINS_KEY, (raw) => raw).set({ [`c:${C}/n-3`]: { ...ADA, at: Date.now(), opened: [`${C}/n-3`] } });
    await cryptIdleForTests();
    expect(doorAt(address('n-3'))).toBe(`${C}/notifications-3`);
    expect(await openReady(address('n-3'))).toBe('open');
    expect(hand.mock.calls).toEqual([[address('n-3').split('/')[2], '/api/v1/notifications/health', 'ada', ADA.password]]);
  });
  it('a login the address refuses never reaches the browser; the new one does', async () => {
    wants = header(OLD);
    await signIn(at('files-1'), OLD, keep);
    wants = header(ADA);
    expect(await openReady(address('files-1'))).toBe('asks');
    expect(hand).not.toHaveBeenCalled();
    await signIn(at('files-1'), ADA, keep);
    expect(await openReady(address('files-1'))).toBe('open');
    expect(hand.mock.calls.map((c) => c[3])).toEqual([ADA.password]);
  });
  it('a page on a port whose answers the Hub cannot read still gets a login that was not refused', async () => {
    await signIn(at('agent-1'), ADA, keep);
    onFetch((c) => (programOfCall(c) === 'http-3000' && c.headers.authorization === wants ? { status: 0, network: true } : edge(c)));
    expect(await openReady(address('http-3000'))).toBe('open');
    expect(told()).toEqual(['http-3000']);
  });
  it('a program that is only starting answers late: a refused login would have been answered, so this one is told', async () => {
    await signIn(at('files-1'), ADA, keep);
    onFetch(slow('files-1'));
    vi.useFakeTimers();
    const found = watch(openReady(address('files-1')));
    await vi.advanceTimersByTimeAsync(3_900);
    expect(found()).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(found()).toBe('open');
    expect(told()).toEqual(['files-1']);
  });
  it('a sibling that is only starting holds the page up for a moment, and is told too; the Hub asks nobody for a sibling', async () => {
    await signIn(at('agent-1'), ADA, keep);
    onFetch(slow('n-3'));
    vi.useFakeTimers();
    const found = watch(openReady(address('display-3')));
    await vi.advanceTimersByTimeAsync(1_600);
    expect(found()).toBe('open');
    expect(told()).toEqual(['display-3']);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(told()).toEqual(['display-3', 'n-3']);
    vi.useRealTimers();
    asks = new Set(['n-7', 'display-7']);
    onFetch((c) => (programOfCall(c) === 'n-7' ? { status: 401, body: {}, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } } : edge(c)));
    expect(await openReady(address('display-7'))).toBe('open');
    expect(told()).toEqual(['display-3', 'n-3', 'display-7']);
    expect(loginWanted(`${C}/notifications-7`)).toBeNull();
  });
  it('the browser gave no answer, or that part of the Hub did not load: the page opens, and the next opening tells it again', async () => {
    await signIn(at('files-1'), ADA, keep);
    hand.mockResolvedValueOnce(false);
    expect(await openReady(address('files-1'))).toBe('open');
    hand.mockRejectedValueOnce(new Error('did not load'));
    expect(await openReady(address('files-1'))).toBe('open');
    vi.useFakeTimers();
    hand.mockReturnValueOnce(new Promise(() => undefined));
    const found = watch(openReady(address('files-1')));
    await vi.advanceTimersByTimeAsync(3_100);
    expect(found()).toBe('open');
    vi.useRealTimers();
    expect(await openReady(address('files-1'))).toBe('open');
    expect(hand).toHaveBeenCalledTimes(4);
    expect(await openReady(address('files-1'))).toBe('open');
    expect(hand).toHaveBeenCalledTimes(4);
  });
  it('access rules that keep the Hub out, with a login or without one: the frame is not opened on a bare refusal, and the reason is noted', async () => {
    noteRuleRows([{ id: C, has_proxy_permissions: true }]);
    onFetch(() => ({ status: 403, body: {}, headers: { 'x-hoody-error-code': 'ACCESS_DENIED' } }));
    expect(await openReady(address('terminal-1'))).toBe('shut');
    expect(hand).not.toHaveBeenCalled();
    expect(shutOut(C)).not.toBeNull();
    // A program that refuses for itself has its own page to say so.
    onFetch(() => ({ status: 403, body: { error: 'forbidden' } }));
    expect(await openReady(address('files-1'))).toBe('open');
  });
  it('no answer at all: the page opens and says so itself', async () => {
    noteRuleRows([{ id: C, has_proxy_permissions: true }]);
    onFetch(() => ({ status: 0, network: true }));
    expect(await openReady(address('files-1'))).toBe('open');
    expect(hand).not.toHaveBeenCalled();
  });
  it('a page that left: nothing is read for it, and one that leaves meanwhile has nothing told', async () => {
    await signIn(at('files-1'), ADA, keep);
    calls.length = 0;
    expect(await openReady(address('files-1'), AbortSignal.abort())).toBe('open');
    expect(calls).toEqual([]);
    const ac = new AbortController();
    onFetch((c) => { if (c.headers.authorization) ac.abort(); return edge(c); });
    await openReady(address('files-1'), ac.signal);
    expect(read()).toContain('files-1 with login');
    expect(hand).not.toHaveBeenCalled();
  });
  // location.origin there: "null" in Firefox, "file://" in Chromium and Safari.
  it.each(['null', 'file://'])('a Hub opened from disk (origin %s) tells the browser no login, kept or not: a frame, a picture and a link get the plain address', async (origin) => {
    await signIn(at('files-1'), ADA, keep);
    expect(doorNeeded(address('files-1', '/a.png'))).toBe(true);
    const env = { ...hostEnv(), pageAddress: { origin, pathname: '/hub.html', search: '', protocol: 'file:' } };
    resetHostEnvForTests({ unresolved: true });
    installHostEnv(env);
    calls.length = 0;
    const open = vi.fn(() => null), url = address('files-1', '/a.png');
    vi.stubGlobal('open', open);
    expect(doorNeeded(url)).toBe(false);
    expect(await openReady(url)).toBe('open');
    openTab(url, 'noopener');
    expect(open.mock.calls).toEqual([[url, '_blank', 'noopener']]);
    expect(calls).toEqual([]);
    expect(hand).not.toHaveBeenCalled();
  });
  it('a host that draws no pages (a terminal) has nothing to make ready', async () => {
    await signIn(at('files-1'), ADA, keep);
    const { handLogin: _none, ...bare } = hostEnv();
    resetHostEnvForTests({ unresolved: true });
    installHostEnv(bare);
    expect(doorNeeded(address('files-1'))).toBe(false);
  });
});

describe('a login kept for the project', () => {
  const other = address('files-1', '/', D);
  const loginsTo = (computer: string): string[] => calls.filter((c) => c.url.includes(computer) && c.headers.authorization).map(programOfCall);
  it('goes to another computer only once its row says that it is in the project', async () => {
    await signIn(at('agent-1'), ADA, forProject);
    vi.useFakeTimers();
    const first = watch(openReady(other));
    await vi.advanceTimersByTimeAsync(1_600);
    expect(first()).toBe('asks');
    expect(loginsTo(D)).toEqual([]);
    const second = watch(openReady(other));
    await vi.advanceTimersByTimeAsync(500);
    expect(second()).toBeNull();
    noteRuleRows([{ id: D, project_id: P, has_proxy_permissions: true }]);
    await vi.advanceTimersByTimeAsync(100);
    expect(second()).toBe('open');
    expect(told()).toEqual(['files-1']);
    // What asked before the row came is answered too.
    expect(loginWanted(`${D}/files-1`)).toBeNull();
  });
  it('the programs its page calls are told too when the row comes only while the page is made ready', async () => {
    await signIn(at('agent-1'), ADA, forProject);
    noteRuleRows([{ id: C, project_id: P, has_proxy_permissions: true }]);
    const found = watch(openReady(address('display-3', '/', D)));
    await tick();
    expect(found()).toBeNull();
    noteRuleRows([{ id: D, project_id: P, has_proxy_permissions: true }]);
    await vi.waitFor(() => expect(found()).toBe('open'));
    expect(told()).toEqual(['display-3', 'n-3']);
  });
  it('never where the row names another project: such an address opens as any other page', async () => {
    await signIn(at('agent-1'), ADA, forProject);
    noteRuleRows([{ id: D, project_id: 'e'.repeat(24), has_proxy_permissions: true }]);
    calls.length = 0;
    expect(doorNeeded(other)).toBe(false);
    expect(await openReady(other)).toBe('open');
    expect(calls).toEqual([]);
  });
  it('a computer it opened before needs no row; one without access rules is not held up by it', async () => {
    await signIn(at('agent-1'), ADA, forProject);
    expect(await openReady(address('files-1'))).toBe('open');
    expect(told()).toEqual(['files-1']);
    noteRuleRows([{ id: D, project_id: P, has_proxy_permissions: false }]);
    expect(doorNeeded(other)).toBe(false);
  });
});

describe('a new tab', () => {
  const blank = () => {
    const doc = document.implementation.createHTMLDocument('');
    const went: string[] = [];
    doc.addEventListener('click', (e) => { const a = e.target as HTMLAnchorElement; went.push(`${a.href} ${a.rel}`); e.preventDefault(); });
    return { tab: { document: doc, closed: false, opener: {} as unknown }, went };
  };
  /** Presses the link; whether the press was taken over from the browser (which follows none here). */
  const press = (selector: string, type: 'click' | 'auxclick' | 'contextmenu' = 'click', init: MouseEventInit = {}): boolean => {
    let taken = false;
    const end = (e: Event): void => { taken = e.defaultPrevented; e.preventDefault(); };
    document.addEventListener(type, end);
    document.querySelector(selector)!.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
    document.removeEventListener(type, end);
    return taken;
  };

  it('opens in the press, blank, and goes to the plain address once the browser knows the login', async () => {
    await signIn(at('files-1'), ADA, keep);
    const { tab, went } = blank(), open = vi.fn((..._a: unknown[]) => tab);
    vi.stubGlobal('open', open);
    openTab(address('files-1', '/a?b=1'), 'noopener');
    expect(open.mock.calls).toEqual([['', '_blank']]);
    expect(went).toEqual([]);
    await vi.waitFor(() => expect(went).toEqual([`${address('files-1', '/a?b=1')} noreferrer`]));
    expect(told()).toEqual(['files-1']);
    expect(tab.opener).toBeNull();
  });
  it('without a kept login, or for any other address, it opens as it always did', () => {
    const open = vi.fn(() => null);
    vi.stubGlobal('open', open);
    noteRuleRows([{ id: C, has_proxy_permissions: true }]);
    openTab(address('files-1'), 'noopener');
    openTab('https://example.com/', 'noopener,noreferrer');
    expect(open.mock.calls).toEqual([[address('files-1'), '_blank', 'noopener'], ['https://example.com/', '_blank', 'noopener,noreferrer']]);
  });
  it('a plain link to a program goes the same way, even where its row keeps the click to itself; one that is off does not', async () => {
    await signIn(at('files-1'), ADA, keep);
    const { tab, went } = blank(), open = vi.fn(() => tab);
    vi.stubGlobal('open', open);
    const off = watchProgramLinks(document);
    document.body.innerHTML = `<div><a id="on" target="_blank" href="${address('files-1')}"><b>x</b></a><a id="off" aria-disabled="true" target="_blank" href="${address('files-1')}">x</a><a id="else" target="_blank" href="https://example.com/">x</a></div>`;
    document.querySelector('div')!.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); });
    press('#off');
    press('#else');
    press('#on', 'click', { altKey: true });
    expect(open).not.toHaveBeenCalled();
    press('#on b');
    expect(open).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(went).toHaveLength(1));
    off();
    press('#on');
    expect(open).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['the middle button', 'auxclick', { button: 1 }],
    ['Ctrl', 'click', { ctrlKey: true }],
    ['Cmd', 'click', { metaKey: true }],
  ] as const)('%s: the first press goes through the door too; once the browser knows the login the press is its own', async (_name, type, init) => {
    await signIn(at('files-1'), ADA, keep);
    const { tab, went } = blank(), open = vi.fn(() => tab);
    vi.stubGlobal('open', open);
    const off = watchProgramLinks(document);
    document.body.innerHTML = `<a target="_blank" href="${address('files-1')}">x</a>`;
    expect(press('a', type, init)).toBe(true);
    await vi.waitFor(() => expect(went).toHaveLength(1));
    expect(told()).toEqual(['files-1']);
    expect(press('a', type, init)).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
    off();
  });
  it('a program that needs no login on a computer that asks: after the first press they are the browser\'s own, until it asks', async () => {
    await signIn(at('agent-1'), ADA, keep);
    // A port of the person's own: open, and its answers are not for this page to read.
    asks = new Set(['agent-1']);
    onFetch((c) => (programOfCall(c) === 'http-3000' && !asks.has('http-3000') ? { status: 0, network: true } : edge(c)));
    const { tab, went } = blank(), open = vi.fn(() => tab);
    vi.stubGlobal('open', open);
    const off = watchProgramLinks(document);
    document.body.innerHTML = `<a target="_blank" href="${address('http-3000')}">x</a>`;
    expect(press('a', 'auxclick', { button: 1 })).toBe(true);
    await vi.waitFor(() => expect(went).toHaveLength(1));
    expect(press('a', 'auxclick', { button: 1 })).toBe(false);
    expect(press('a', 'click', { ctrlKey: true })).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
    expect(hand).not.toHaveBeenCalled();
    // The rule covers it now, and the browser took no login.
    asks = new Set(['agent-1', 'http-3000']);
    hand.mockResolvedValue(false);
    expect(await openReady(address('http-3000'))).toBe('open');
    expect(press('a', 'auxclick', { button: 1 })).toBe(true);
    off();
  });
  it.each([
    ['gave no answer before the cut', { status: 200, body: {}, delayMs: 60_000 }],
    ['refused every call for now', { status: 429, body: {} }],
    ['refused this one', { status: 403, body: {} }],
    ['failed', { status: 502, body: {} }],
  ] as const)('an address that %s was not seen open: the next press goes through the door as well', async (_name, answer) => {
    await signIn(at('agent-1'), ADA, keep);
    onFetch((c) => (programOfCall(c) === 'files-1' ? answer : edge(c)));
    const { tab, went } = blank();
    vi.stubGlobal('open', vi.fn(() => tab));
    onTestFinished(watchProgramLinks(document));
    document.body.innerHTML = `<a target="_blank" href="${address('files-1')}">x</a>`;
    vi.useFakeTimers();
    expect(press('a', 'auxclick', { button: 1 })).toBe(true);
    await vi.advanceTimersByTimeAsync(4_200);
    expect(went).toHaveLength(1);
    expect(hand).not.toHaveBeenCalled();
    expect(press('a', 'auxclick', { button: 1 })).toBe(true);
  });
  it('a computer that starts to ask: what opened there without a login goes through the door again, whichever program asked', async () => {
    await signIn(at('agent-1'), ADA, keep);
    resetComputerLogin();
    asks = new Set();
    const { tab, went } = blank();
    vi.stubGlobal('open', vi.fn(() => tab));
    onTestFinished(watchProgramLinks(document));
    document.body.innerHTML = `<a target="_blank" href="${address('files-1')}">x</a>`;
    expect(press('a', 'auxclick', { button: 1 })).toBe(true);
    await vi.waitFor(() => expect(went).toHaveLength(1));
    expect(press('a', 'auxclick', { button: 1 })).toBe(false);
    // The person signs in at another program of it.
    asks = new Set(['agent-1', 'files-1']);
    await signIn(at('agent-1'), ADA, keep);
    expect(press('a', 'auxclick', { button: 1 })).toBe(true);
  });
  it('the browser\'s own menu: it opens as always, and the address is made ready meanwhile', async () => {
    await signIn(at('files-1'), ADA, keep);
    const open = vi.fn(() => null);
    vi.stubGlobal('open', open);
    const off = watchProgramLinks(document);
    document.body.innerHTML = `<a target="_blank" href="${address('files-1')}">x</a>`;
    expect(press('a', 'auxclick', { button: 2 })).toBe(false);
    expect(press('a', 'contextmenu', { button: 2 })).toBe(false);
    await vi.waitFor(() => expect(told()).toEqual(['files-1']));
    expect(open).not.toHaveBeenCalled();
    off();
  });
  it('after Forget nothing more is handed over', async () => {
    await signIn(at('files-1'), ADA, keep);
    forgetLogin(T);
    const open = vi.fn(() => null);
    vi.stubGlobal('open', open);
    openTab(address('files-1'), 'noopener');
    expect(open.mock.calls).toEqual([[address('files-1'), '_blank', 'noopener']]);
    expect(hand).not.toHaveBeenCalled();
  });
});
