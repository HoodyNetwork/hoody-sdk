// computer-login.ts: which calls carry a computer's login, when the Hub asks for one, and what ends a kept one. Through the
// real api() and the kit's exchange, with a stand-in for the computer's address (a password rule per program).
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agentHeld } from './agent-backoff';
import { api, type HubError } from './api';
import {
  ASKED_MS, changeLogin, closeLogin, forgetLogin, fromDisk, loginHeaderFor, loginLapsed, loginPutOff, loginShown, loginWanted, LOGINS_KEY, noteProgramAnswer, onLoginSaved, openLogin, putOffLogin, resetComputerLogin, signIn, useLoginPrompt,
  type LoginPlace, type LoginPrompt,
} from './computer-login';
import { setIdentity, snapshot, type Target } from './ctx';
import { cryptReady } from './cryptStore';
import { hostEnv, installHostEnv, resetHostEnvForTests } from './host-env';
import { programOf } from './hosts';
import { run, stream } from './kit-io';
import { accountPref } from './prefs';
import { defineRoute } from './routes';
import { noteRoutingRows } from './routing';
import { AGENT, boot, calls, onFetch, OTHER, PROXY, R1, TARGET, tick, type Call, type Reply } from './test/env';

const version = defineRoute({ method: 'GET', path: '/version', scope: 'agent' });
const send = defineRoute({ method: 'POST', path: '/sessions', scope: 'agent', body: ['x'] });
const keySet = defineRoute({ method: 'POST', path: '/auth/key', scope: 'agent', body: ['x'], secret: true });
const files = defineRoute({ method: 'GET', path: '/api/v1/files/list', scope: 'kit', kit: 'files', index: 1 });
const logs = defineRoute({ method: 'GET', path: '/_logs', scope: 'kit', kit: 'logs', index: 1 });
const script = defineRoute({ method: 'GET', path: '/', scope: 'kit', kit: 'exec', index: 1, run: true });
const SECOND: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
const ELSEWHERE: Target = { project: { id: 'p2' }, container: { id: 'c3', server_name: 'sv1' } };
const at = (t: Target, program: string): LoginPlace => ({ target: t, program });
const ADA = { user: 'ada', password: 'näv:y' };
const header = (l: { user: string; password: string }): string => 'Basic ' + Buffer.from(`${l.user}:${l.password}`, 'utf8').toString('base64');
const outcome = (p: Promise<unknown>) => p.then((v) => ({ ok: v }), (e: HubError) => e);

// The stand-in: which login (header) each host takes; a host that is not named is open.
let rules: Record<string, string>;
const hostOf = (c: Call): string => new URL(c.url).hostname.split('.')[0]!;
const edge = (c: Call): Reply => {
  const wants = rules[hostOf(c)];
  if (wants !== undefined && c.headers.authorization !== wants) return { status: 401, body: { error: 'Authentication required.', errorCode: 'AUTH_REQUIRED' }, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } };
  return { status: 200, body: { fine: true } };
};
const sent = (): string[] => calls.map((c) => `${c.method} ${hostOf(c)}${c.headers.authorization ? ' ' + c.headers.authorization : ''}`);
const none = { remember: true, project: false } as const;
/** What the form would be drawn with. */
const promptSeen = (): LoginPrompt => { const r = renderHook(() => useLoginPrompt()), v = r.result.current; r.unmount(); return v; };

beforeEach(async () => {
  boot({ realm: R1 });
  await cryptReady();
  rules = { 'p1-c1-agent-1': header(ADA), 'p1-c1-files-1': header(ADA) };
  onFetch(edge);
  calls.length = 0;
});

describe('a computer that asks for a login', () => {
  it('no login: one call without credentials, a plain refusal, and the Hub knows where to ask', async () => {
    const e = await outcome(api(version, {}));
    expect(e).toMatchObject({ status: 401, kind: 'private', code: 'COMPUTER_LOGIN' });
    expect(calls.map((c) => c.credentials)).toEqual(['omit']);
    expect(sent()).toEqual(['GET p1-c1-agent-1']);
    expect(loginWanted()).toEqual(at(TARGET, 'agent-1'));
    expect(loginWanted('c1')).toEqual(at(TARGET, 'agent-1'));
    expect(loginWanted('c2')).toBeNull();
  });
  it('a change that carries a secret names the missing login too, and the address for its Sign in', async () => {
    const e = await outcome(api(keySet, { body: { x: 'k-1' } })) as HubError;
    expect(e).toMatchObject({ status: 401, kind: 'private', code: 'COMPUTER_LOGIN' });
    expect(loginWanted(e.loginAt)).toEqual(at(TARGET, 'agent-1'));
    // The computer stays named too, for the way to its permissions (errors.ts errorComputer).
    expect(e.computer).toBe('c1');
    expect(e.loginAt).toBe((await outcome(api(send, { body: { x: 1 } })) as HubError).loginAt);
    expect(JSON.stringify(e)).not.toContain('k-1');
  });
  it('a typed login is checked first: a wrong one is kept nowhere, the right one opens every program of the computer', async () => {
    await outcome(api(version, {}));
    expect(agentHeld(TARGET)).toBe(true);
    expect(await signIn(at(TARGET, 'agent-1'), { user: 'ada', password: 'no' }, none)).toBe('wrong');
    expect(loginShown(TARGET)).toBeNull();
    const told: string[] = [];
    const off = onLoginSaved((has) => { for (const c of ['c1', 'c2']) if (has(c)) told.push(c); });
    expect(await signIn(at(TARGET, 'agent-1'), ADA, none)).toBe('ok');
    off();
    expect(told).toEqual(['c1']);
    expect(agentHeld(TARGET)).toBe(false);
    expect(loginWanted()).toBeNull();
    expect(loginShown(TARGET)).toEqual({ user: 'ada', scope: 'computer', remembered: true });
    calls.length = 0;
    await api(version, {});
    await api(files, {});
    await api(files, {});
    // The agent asked before: the login goes at once. Files is asked first, once.
    expect(sent()).toEqual([`GET p1-c1-agent-1 ${header(ADA)}`, 'GET p1-c1-files-1', `GET p1-c1-files-1 ${header(ADA)}`, `GET p1-c1-files-1 ${header(ADA)}`]);
  });
  it('a change the address refused goes out once more with the login, the same body, and reads as done', async () => {
    await signIn(at(TARGET, 'files-1'), ADA, none);
    calls.length = 0;
    expect(await api(send, { body: { x: 1 } })).toEqual({ fine: true });
    expect(calls.map((c) => [c.headers.authorization ?? null, c.body])).toEqual([[null, { x: 1 }], [header(ADA), { x: 1 }]]);
  });
  it('the browser\'s question before a change was refused: a plain read finds that out, then the change goes with the login', async () => {
    await signIn(at(TARGET, 'files-1'), ADA, none);
    calls.length = 0;
    // As a browser: a request with a JSON body and no login never gets past the question.
    onFetch((c) => (c.method === 'POST' && !c.headers.authorization ? { status: 0, network: true } : edge(c)));
    expect(await api(send, { body: { x: 1 } })).toEqual({ fine: true });
    expect(sent()).toEqual(['POST p1-c1-agent-1', 'GET p1-c1-agent-1', `POST p1-c1-agent-1 ${header(ADA)}`]);
  });
  it('a lost connection stays a lost connection: nothing is sent twice', async () => {
    await signIn(at(TARGET, 'files-1'), ADA, none);
    delete rules['p1-c1-agent-1'];
    onFetch((c) => (c.method === 'POST' ? { status: 0, network: true } : edge(c)));
    calls.length = 0;
    expect(await outcome(api(send, { body: { x: 1 } }))).toMatchObject({ kind: 'pending' });
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });
});

describe('where a login goes', () => {
  it('only to the computer it was given for; with the tick, to the computers of that project that ask', async () => {
    rules['p1-c2-agent-1'] = header(ADA);
    rules['p2-c3-agent-1'] = header(ADA);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    calls.length = 0;
    await outcome(api(version, { target: SECOND }));
    expect(sent()).toEqual(['GET p1-c2-agent-1']);
    expect(await signIn(at(TARGET, 'agent-1'), ADA, { remember: true, project: true })).toBe('ok');
    expect(loginShown(SECOND)).toBeNull();
    calls.length = 0;
    await api(version, { target: SECOND });
    await api(logs, { target: SECOND });
    await outcome(api(version, { target: ELSEWHERE }));
    // The second computer asked above; its Logs program does not, and the other project's computer gets nothing.
    expect(sent()).toEqual([`GET p1-c2-agent-1 ${header(ADA)}`, 'GET p1-c2-logs-1', 'GET p2-c3-agent-1']);
    expect(loginShown(SECOND)).toEqual({ user: 'ada', scope: 'project', remembered: true });
  });
  it('programOf names a program only for exactly the address the target gives', () => {
    expect(programOf(`${AGENT}/version`, TARGET)).toBe('agent-1');
    expect(programOf(`https://p1-c1-files-1.sv1.${PROXY}/x`, TARGET)).toBe('files-1');
    for (const url of [
      `http://p1-c1-agent-1.sv1.${PROXY}/`, `https://p1-c1-agent-1.sv2.${PROXY}/`, `https://p1-c2-agent-1.sv1.${PROXY}/`, `https://p1-c1-agent-1.sv1.${PROXY}:8443/`,
      `https://p1-c1-agent-1.sv1.${PROXY}.evil.test/`, `https://evil.test/?u=https://p1-c1-agent-1.sv1.${PROXY}/`, 'nonsense',
    ]) expect(programOf(url, TARGET), url).toBeNull();
  });
  it('a script run with its own Authorization is sent as it is, refused or not', async () => {
    rules['p1-c1-exec-1'] = header(ADA);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    calls.length = 0;
    const answer = await run(script, TARGET, '/hello', { headers: { Authorization: 'Bearer mine' } });
    expect(sent()).toEqual(['GET p1-c1-exec-1 Bearer mine']);
    expect(answer.status).toBe(401);
  });
  it('the file worker gets the login only for a computer that asked', async () => {
    const url = `https://p1-c1-files-1.sv1.${PROXY}/api/v1/files/a`;
    expect(loginHeaderFor(url, TARGET)).toBeNull();
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    expect(loginHeaderFor(url, TARGET)).toBe(header(ADA));
    expect(loginHeaderFor(url, SECOND)).toBeNull();
    expect(loginHeaderFor(`https://p1-c2-files-1.sv1.${PROXY}/api/v1/files/a`, SECOND)).toBeNull();
  });
});

describe('the rule changes', () => {
  it('a new password: the old login is sent once more, never again, and the form starts with the user name', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    const next = { user: 'ada', password: 'new' };
    rules = { 'p1-c1-agent-1': header(next), 'p1-c1-files-1': header(next) };
    calls.length = 0;
    for (let i = 0; i < 3; i++) await outcome(api(version, {}));
    expect(sent().filter((s) => s.endsWith(header(ADA)))).toHaveLength(1);
    expect(loginShown(TARGET)).toBeNull();
    const want = loginWanted()!;
    openLogin(want);
    expect(await signIn(want, next, none)).toBe('ok');
    closeLogin();
    calls.length = 0;
    await api(version, {});
    expect(sent()).toEqual([`GET p1-c1-agent-1 ${header(next)}`]);
  });
  it('no rule any more: the login stops being sent', async () => {
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(1000);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    rules = {};
    now.mockReturnValue(1000 + ASKED_MS);
    calls.length = 0;
    await api(version, {});
    await api(version, {});
    expect(sent()).toEqual(['GET p1-c1-agent-1', 'GET p1-c1-agent-1']);
    now.mockRestore();
  });
  it('an address that gives no answer to the login gets the next call without it', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    rules = {};
    onFetch((c) => (c.headers.authorization ? { status: 0, network: true } : edge(c)));
    calls.length = 0;
    await outcome(api(version, {}));
    expect(await api(version, {})).toEqual({ fine: true });
    expect(sent()).toEqual([`GET p1-c1-agent-1 ${header(ADA)}`, 'GET p1-c1-agent-1']);
  });
  it('a login that opens one program and not another stays; a second one is kept beside it', async () => {
    const bob = { user: 'bob', password: 'b' };
    rules['p1-c1-files-1'] = header(bob);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    await outcome(api(files, {}));
    expect(loginWanted('c1')).toEqual(at(TARGET, 'files-1'));
    expect(loginShown(TARGET)?.user).toBe('ada');
    expect(await signIn(at(TARGET, 'files-1'), bob, none)).toBe('ok');
    calls.length = 0;
    await api(version, {});
    await api(files, {});
    expect(sent()).toEqual([`GET p1-c1-agent-1 ${header(ADA)}`, `GET p1-c1-files-1 ${header(bob)}`]);
  });
  it('a new password for the whole computer is asked for once: the login it replaces no longer opens the other programs', async () => {
    const next = { user: 'ada', password: 'new' };
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    await api(files, {});
    rules = { 'p1-c1-agent-1': header(next), 'p1-c1-files-1': header(next) };
    await outcome(api(version, {}));
    expect(await signIn(at(TARGET, 'agent-1'), next, none)).toBe('ok');
    calls.length = 0;
    expect(await api(files, {})).toEqual({ fine: true });
    expect(sent()).toEqual([`GET p1-c1-files-1 ${header(next)}`]);
    expect(loginWanted()).toBeNull();
  });
  it('changed from the computer\'s page: the new login takes the place of every one kept for it', async () => {
    const bob = { user: 'bob', password: 'b' }, next = { user: 'eve', password: 'e' };
    rules['p1-c1-files-1'] = header(bob);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    await signIn(at(TARGET, 'files-1'), bob, none);
    rules = { 'p1-c1-agent-1': header(next), 'p1-c1-files-1': header(next) };
    expect(await signIn(at(TARGET, 'agent-1'), next, { ...none, replace: true })).toBe('ok');
    calls.length = 0;
    await api(version, {});
    await api(files, {});
    expect(sent()).toEqual([`GET p1-c1-agent-1 ${header(next)}`, `GET p1-c1-files-1 ${header(next)}`]);
  });
  it('a login refused at one program is tried there again once it was given anew', async () => {
    rules['p1-c1-files-1'] = header({ user: 'x', password: 'y' });
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    await outcome(api(files, {}));
    rules['p1-c1-files-1'] = header(ADA);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    expect(await api(files, {})).toEqual({ fine: true });
  });
  it('a project login that lapsed: the form starts with its user name and its project tick', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, { remember: true, project: true });
    rules['p1-c1-agent-1'] = 'other';
    await outcome(api(version, {}));
    openLogin(loginWanted()!);
    expect(promptSeen()).toMatchObject({ user: 'ada', project: true, again: true, replace: false });
    changeLogin(TARGET);
    expect(promptSeen()).toMatchObject({ replace: true });
    closeLogin();
  });
  it('the password was changed: every program of the computer that asks then says that the saved login no longer works', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    rules = { 'p1-c1-agent-1': 'other', 'p1-c1-files-1': 'other', 'p1-c1-logs-1': 'other', 'p1-c2-agent-1': 'other' };
    await outcome(api(version, {}));
    // This login never opened Files, and nothing is kept any more: still the same login that ended.
    await outcome(api(files, {}));
    expect(loginLapsed(loginWanted('c1/files-1')!)).toBe(true);
    openLogin(loginWanted('c1/files-1')!);
    expect(promptSeen()).toMatchObject({ user: 'ada', again: true });
    closeLogin();
    await outcome(api(version, { target: SECOND }));
    expect(loginLapsed(loginWanted('c2')!)).toBe(false);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    forgetLogin(TARGET);
    await outcome(api(logs, {}));
    expect(loginLapsed(loginWanted('c1/logs-1')!)).toBe(false);
  });
  it('the rule is gone: whoever waited for the login is told', async () => {
    await outcome(api(version, {}));
    const told = vi.fn();
    const off = onLoginSaved((has) => { if (has('c1')) told(); });
    rules = {};
    await api(version, {});
    await api(version, {});
    off();
    expect(told).toHaveBeenCalledTimes(1);
    expect(loginWanted()).toBeNull();
  });
  it('a call stopped by the page says nothing about the rule: the next one still takes the login along', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    const ac = new AbortController();
    onFetch((c) => { ac.abort(); return edge(c); });
    await outcome(api(version, { signal: ac.signal }));
    onFetch(edge);
    calls.length = 0;
    await api(version, {});
    expect(sent()).toEqual([`GET p1-c1-agent-1 ${header(ADA)}`]);
  });
  it('forgotten: gone at once, and the Hub asks again', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    forgetLogin(TARGET);
    expect(loginShown(TARGET)).toBeNull();
    calls.length = 0;
    await outcome(api(version, {}));
    expect(sent()).toEqual(['GET p1-c1-agent-1']);
    expect(loginWanted()).toEqual(at(TARGET, 'agent-1'));
  });
});

describe('many calls at once', () => {
  // The address counts one wrong login once, however often it comes.
  it('a login that does not open a program: no call sends it twice, and none does once it was refused', async () => {
    rules['p1-c1-files-1'] = header({ user: 'x', password: 'y' });
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    calls.length = 0;
    const all = await Promise.all(Array.from({ length: 6 }, () => outcome(api(files, {}))));
    expect(all.every((e) => (e as HubError).code === 'COMPUTER_LOGIN')).toBe(true);
    expect(sent().filter((s) => s.endsWith(header(ADA))).length).toBeLessThanOrEqual(6);
    expect(loginWanted('c1')).toEqual(at(TARGET, 'files-1'));
    calls.length = 0;
    await outcome(api(files, {}));
    expect(sent()).toEqual(['GET p1-c1-files-1']);
  });
  it('one that does opens it for all of them', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    expect(await Promise.all(Array.from({ length: 6 }, () => api(files, {})))).toEqual(Array.from({ length: 6 }, () => ({ fine: true })));
  });
});

describe('which login, and where the form signs in', () => {
  const bob = { user: 'bob', password: 'b' };
  it('two programs ask: the notice of one signs in to that one, not to the first that asked', async () => {
    rules['p1-c1-files-1'] = header(bob);
    await outcome(api(version, {}));
    const e = (await outcome(api(files, {}))) as HubError;
    expect(e.loginAt).toBe('c1/files-1');
    expect(loginWanted('c1')).toEqual(at(TARGET, 'agent-1'));
    expect(loginWanted(e.loginAt)).toEqual(at(TARGET, 'files-1'));
    // An address nothing is wanted for has no form, whatever else of that computer asks.
    expect(loginWanted('c1/logs-1')).toBeNull();
    expect(await signIn(loginWanted(e.loginAt)!, bob, none)).toBe('ok');
    expect(await api(files, {})).toEqual({ fine: true });
  });
  it('after a reload a second login still stands beside the remembered one, also beside a project\'s', async () => {
    for (const project of [false, true]) {
      forgetLogin(TARGET);
      rules = { 'p1-c1-agent-1': header(ADA), 'p1-c1-files-1': header(bob) };
      await signIn(at(TARGET, 'agent-1'), ADA, { remember: true, project });
      resetComputerLogin();
      expect(await signIn(at(TARGET, 'files-1'), bob, none)).toBe('ok');
      calls.length = 0;
      await api(files, {});
      await api(version, {});
      expect(sent(), String(project)).toEqual([`GET p1-c1-files-1 ${header(bob)}`, 'GET p1-c1-agent-1', `GET p1-c1-agent-1 ${header(ADA)}`]);
    }
  });
  it('another tab remembered a newer login while this page holds its own: the newer one is tried too', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, { remember: false, project: false });
    rules = { 'p1-c1-agent-1': header(bob), 'p1-c1-files-1': header(bob) };
    accountPref<unknown>(LOGINS_KEY, (raw) => raw).set({ 'c:c1': { ...bob, at: Date.now(), opened: ['c1/agent-1'] } });
    expect(await api(version, {})).toEqual({ fine: true });
    expect(await api(files, {})).toEqual({ fine: true });
    expect(loginWanted()).toBeNull();
  });
  it('this device\'s clock was set back: a login typed or forgotten now still takes the place of the one before', async () => {
    const real = Date.now(), clock = vi.spyOn(Date, 'now');
    try {
      await signIn(at(TARGET, 'agent-1'), ADA, none);
      clock.mockReturnValue(real - 86_400_000);
      rules = { 'p1-c1-agent-1': header(bob), 'p1-c1-files-1': header(bob) };
      expect(await signIn(at(TARGET, 'agent-1'), bob, { ...none, replace: true })).toBe('ok');
      expect(loginShown(TARGET)?.user).toBe('bob');
      forgetLogin(TARGET);
      expect(loginShown(TARGET)).toBeNull();
    } finally { clock.mockRestore(); }
  });
  it('only a login for one program is kept: Change checks the new one there', async () => {
    rules['p1-c1-files-1'] = header(bob);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    await signIn(at(TARGET, 'files-1'), bob, none);
    // The computer's own login stops working and is gone; the one for Files stays.
    rules['p1-c1-agent-1'] = header({ user: 'x', password: 'y' });
    await outcome(api(version, {}));
    expect(loginShown(TARGET)?.user).toBe('bob');
    changeLogin(TARGET);
    expect(promptSeen()).toMatchObject({ place: at(TARGET, 'files-1'), user: 'bob', again: false, replace: true });
    closeLogin();
    // The address that refused says that its login no longer works, and no other one does.
    openLogin(loginWanted('c1')!);
    expect(promptSeen()).toMatchObject({ place: at(TARGET, 'agent-1'), user: 'ada', again: true });
    closeLogin();
  });
  it('a computer that moved to another server: its login does not go to the old address', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    noteRoutingRows(snapshot().account, [{ id: 'c1', server_name: 'sv2' }]);
    calls.length = 0;
    await outcome(api(version, { target: TARGET }));
    expect(sent().filter((s) => s.includes('Basic'))).toEqual([]);
  });
});

describe('streams and files', () => {
  const live = defineRoute({ method: 'GET', path: '/_logs/stream', scope: 'kit', kit: 'logs', index: 1, query: ['afterId'], maxBytes: 1 << 20, stream: { id: 512, noId: 4096 } });
  it('a live stream waits for the login and then opens; no end is told meanwhile', async () => {
    rules['p1-c1-logs-1'] = header(ADA);
    onFetch((c) => { const r = edge(c); return r.status === 200 && c.url.includes('/stream') ? { status: 200, text: 'data: hello\n\n', headers: { 'content-type': 'text/event-stream' } } : r; });
    const states: string[] = [], events: string[] = [];
    stream(live, { target: TARGET, index: 1, onEvent: (_n, d) => { events.push(d); }, onState: (s) => { states.push(s.state); } });
    await vi.waitFor(() => expect(loginWanted('c1')).toEqual(at(TARGET, 'logs-1')));
    await tick();
    expect(states).toEqual([]);
    expect(await signIn(loginWanted('c1')!, ADA, none)).toBe('ok');
    await vi.waitFor(() => expect(events).toEqual(['hello']));
    expect(states).toEqual(['open', 'closed']);
  });
  it('a file refused for its login is told from one the program refused; the login stops where the rule is gone', async () => {
    const url = `https://p1-c1-files-1.sv1.${PROXY}/api/v1/files/a`;
    expect(noteProgramAnswer(url, TARGET, null, 401, null)).toBe(false);
    expect(loginWanted()).toBeNull();
    expect(noteProgramAnswer(url, TARGET, null, 401, 'AUTH_REQUIRED')).toBe(true);
    expect(loginWanted()).toEqual(at(TARGET, 'files-1'));
    await signIn(at(TARGET, 'files-1'), ADA, none);
    expect(loginHeaderFor(url, TARGET)).toBe(header(ADA));
    rules = {};
    noteProgramAnswer(url, TARGET, null, 201, null);
    expect(loginHeaderFor(url, TARGET)).toBeNull();
  });
});

describe('what is kept', () => {
  it('remembered: encrypted in this browser, read again after a reload; not remembered: only this page', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    await vi.waitFor(() => expect(localStorage.getItem(LOGINS_KEY)).toBeTruthy());
    const kept = localStorage.getItem(LOGINS_KEY)!;
    for (const word of [ADA.password, 'ada', 'Basic', btoa('ada')]) expect(kept).not.toContain(word);
    localStorage.removeItem(LOGINS_KEY);
    forgetLogin(TARGET);
    await signIn(at(TARGET, 'agent-1'), ADA, { remember: false, project: false });
    expect(loginShown(TARGET)).toEqual({ user: 'ada', scope: 'computer', remembered: false });
    await cryptReady();
    expect(localStorage.getItem(LOGINS_KEY) ?? '').not.toContain('ada');
  });
  it('another account shown: nothing of the one before is used or wanted', async () => {
    await signIn(at(TARGET, 'agent-1'), ADA, { remember: false, project: false });
    await outcome(api(logs, { target: SECOND }));
    setIdentity({ id: OTHER } as Parameters<typeof setIdentity>[0]);
    expect(loginShown(TARGET)).toBeNull();
    expect(loginWanted()).toBeNull();
    expect(loginHeaderFor(`${AGENT}/version`, TARGET)).toBeNull();
  });
  it('"Not now" holds for this page, until a login is given', async () => {
    await outcome(api(version, {}));
    expect(loginPutOff('c1')).toBe(false);
    putOffLogin('c1');
    expect(loginPutOff('c1')).toBe(true);
    changeLogin(TARGET);
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    expect(loginPutOff('c1')).toBe(false);
  });
});

describe('answers that are not a missing login', () => {
  it('the check: right but closed, too many wrong ones, no answer', async () => {
    const p = at(TARGET, 'agent-1');
    onFetch(() => ({ status: 403, headers: { 'x-hoody-error-code': 'ACCESS_DENIED' } }));
    expect(await signIn(p, ADA, none)).toBe('closed');
    onFetch(() => ({ status: 429 }));
    expect(await signIn(p, ADA, none)).toBe('busy');
    onFetch(() => ({ status: 502 }));
    expect(await signIn(p, ADA, none)).toBe('unreachable');
    onFetch(() => ({ status: 0, network: true }));
    expect(await signIn(p, ADA, none)).toBe('unreachable');
    expect(loginShown(TARGET)).toBeNull();
  });
  it('a program that is down behind the rule does not keep the person out: the login was taken', async () => {
    onFetch((c) => { const r = edge(c); return r.status === 200 ? { status: 503 } : r; });
    expect(await signIn(at(TARGET, 'agent-1'), { user: 'ada', password: 'no' }, none)).toBe('wrong');
    expect(await signIn(at(TARGET, 'agent-1'), ADA, none)).toBe('ok');
    expect(loginShown(TARGET)?.user).toBe('ada');
  });
  it('a login the computer knows but does not let into this program: the Hub asks for another; a closed computer asks nothing', async () => {
    const bob = { user: 'bob', password: 'b' };
    await signIn(at(TARGET, 'agent-1'), ADA, none);
    rules['p1-c1-files-1'] = header(bob);
    const denied: Reply = { status: 403, body: {}, headers: { 'x-hoody-error-code': 'ACCESS_DENIED' } };
    onFetch((c) => (hostOf(c) === 'p1-c1-files-1' && c.headers.authorization === header(ADA) ? denied : edge(c)));
    expect(await outcome(api(files, {}))).toMatchObject({ status: 403, code: 'COMPUTER_LOGIN', loginAt: 'c1/files-1' });
    expect(loginWanted()).toEqual(at(TARGET, 'files-1'));
    expect(await signIn(at(TARGET, 'files-1'), bob, none)).toBe('ok');
    calls.length = 0;
    await api(files, {});
    await api(version, {});
    expect(sent()).toEqual([`GET p1-c1-files-1 ${header(bob)}`, `GET p1-c1-agent-1 ${header(ADA)}`]);
    onFetch(() => denied);
    // Refused with and without a login: no login helps, so the refusal keeps the code of its answer (edgeCodes.ts).
    expect(await outcome(api(files, {}))).toMatchObject({ status: 403, code: 'ACCESS_DENIED' });
    expect(loginWanted()).toBeNull();
  });
  it('a program\'s own 401 is the program\'s: no login is wanted, none is sent', async () => {
    onFetch(() => ({ status: 401, body: { error: 'unauthorized' } }));
    expect(await outcome(api(version, {}))).toMatchObject({ status: 401, code: 'unauthorized' });
    expect(calls).toHaveLength(1);
    expect(loginWanted()).toBeNull();
  });
  it('an agent that answers 403 is asked once more with the browser\'s own credentials; when that is no help, not again', async () => {
    onFetch((c) => (c.credentials === 'include' ? { status: 200, body: { cookie: true } } : { status: 403, headers: { 'x-hoody-error-code': 'ACCESS_DENIED' } }));
    expect(await api(version, {})).toEqual({ cookie: true });
    expect(calls.map((c) => c.credentials)).toEqual(['omit', 'include']);
    boot();
    onFetch(() => ({ status: 403, headers: { 'x-hoody-error-code': 'ACCESS_DENIED' } }));
    await outcome(api(version, {}));
    await outcome(api(version, {}));
    expect(calls.map((c) => c.credentials)).toEqual(['omit', 'include', 'omit']);
  });
  it('an address that asks for a login never gets a call with the browser\'s own credentials: only that would open the browser\'s box', async () => {
    let asks = false;
    const boxes: string[] = [];
    onFetch((c): Reply => {
      if (!asks) return c.credentials === 'include' ? { status: 200, body: { cookie: true } } : { status: 403, headers: { 'x-hoody-error-code': 'ACCESS_DENIED' } };
      if (c.credentials !== 'omit') boxes.push(c.url);
      return { status: 401, body: {}, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED', 'www-authenticate': 'Basic realm="x"' } };
    });
    expect(await api(version, {})).toEqual({ cookie: true });
    // The cookie rule was replaced by a password: every later read finds that out without credentials.
    asks = true;
    calls.length = 0;
    for (let i = 0; i < 3; i++) expect(await outcome(api(version, {}))).toMatchObject({ status: 401, code: 'COMPUTER_LOGIN' });
    await outcome(api(send, { body: { x: 1 } }));
    expect(await signIn(at(TARGET, 'agent-1'), ADA, none)).toBe('wrong');
    expect(calls.map((c) => c.credentials)).toEqual(calls.map(() => 'omit'));
    expect(boxes).toEqual([]);
  });
  // location.origin as read in the one-file Hub opened from disk: Firefox 157, then Chromium 156 and Safari 26.0.
  it.each([['null', 'include'], ['file://', 'omit']])('a Hub opened from disk whose origin is %s: its agent calls go out with %s, every other with none', async (origin, sent) => {
    const env = { ...hostEnv(), pageAddress: { origin, pathname: '/hub.html', search: '', protocol: 'file:' } };
    resetHostEnvForTests({ unresolved: true });
    installHostEnv(env);
    try {
      expect(fromDisk()).toBe(true);
      await outcome(api(version, {}));
      await outcome(api(logs, {}));
      expect(calls.map((c) => c.credentials)).toEqual([sent, 'omit']);
      // A refusal it could read brings no second call with the browser's own either.
      calls.length = 0;
      onFetch(() => ({ status: 403, headers: { 'x-hoody-error-code': 'ACCESS_DENIED' } }));
      await outcome(api(version, {}));
      expect(calls.map((c) => c.credentials)).toEqual([sent]);
    } finally { resetHostEnvForTests(); }
  });
  it('a Hub at a web address is not from disk, nor is a terminal that was lent an address', () => {
    for (const pageAddress of [{ origin: 'https://api.example.com', pathname: '/auth/home', search: '', protocol: 'https:' }, { origin: 'https://hub.example', pathname: '/auth/home', search: '' }, null]) {
      const env = { ...hostEnv(), pageAddress };
      resetHostEnvForTests({ unresolved: true });
      installHostEnv(env);
      try { expect(fromDisk()).toBe(false); } finally { resetHostEnvForTests(); }
    }
  });
});
