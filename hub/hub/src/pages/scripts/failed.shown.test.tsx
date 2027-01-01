// drawn: whether an answer's body opens, and which links and names stand beside a failure, is decided in the drawn Test and Overview tabs
// Vitest: a failure is shown where a person looks for it. The script's own 5xx opens its body in Results (a passed answer stays
// closed, a withheld one too), a failed run by schedule stands under Recent failures with its error and leads to Schedules (Logs
// has calls only), and a question no model answered leaves no note about a change.
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider, onPending, queryClient } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, TARGET } from '@core/test/env';
import type * as DataModule from './data';
import { useFailures, useReadTime } from './data';
import { toItems } from './logic';
import { scrubError } from './secrets';

type Out = { outcome: string; data: { status: number; ms: number; body: string } };
const world = vi.hoisted(() => ({ out: null as unknown as Out, failures: null as unknown[] | null, failed: 0 }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof DataModule>();
  return {
    ...real,
    useTests: () => ({ data: { revision: 'abcdef0123456789', cases: [] }, refetch: async () => undefined }),
    useRunTest: () => ({ held: null, mutateAsync: async () => world.out }),
    useFailures: (...a: Parameters<typeof real.useFailures>) => (world.failures ? { data: world.failures, isPending: false, isError: false, refetch: async () => undefined } : real.useFailures(...a)),
    useUsage: (...a: Parameters<typeof real.useUsage>) => (world.failures
      ? { data: { totals: { calls: 0, failed: world.failed }, hours: [] }, isPending: false, isError: false, refetch: async () => undefined } : real.useUsage(...a)),
  };
});

import { OverviewTab } from './parts/OverviewTab';
import { TestTab } from './parts/TestTab';
import strings from './strings.en.json';
import type { CompScripts } from './types';

const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'failing', schedule: '* * * * *', keyed: false, calls: 0, failed: 0, managed: null, ownershipUnknown: false } as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, agent: { templates: true, writer: true, guardedDelete: true }, instances: {}, rows: [], summary: {}, aliases: [], deleted: [], agentRealm: R1 } as unknown as CompScripts;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const send = async () => {
  await act(async () => { fireEvent.click(await screen.findByRole('button', { name: strings['test.send'] })); await flush(); });
};

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  onFetch(() => ({ status: 200, body: { data: {} } }));
  setTarget(TARGET);
  world.failures = null;
  world.failed = 0;
});

describe('Results: the body of a failed answer', () => {
  const answer = (status: number, outcome = 'done') => { world.out = { outcome, data: { status, ms: 5, body: '{"error":"boom at noon"}' } }; };
  it("is open at once for the script's own 500", async () => {
    answer(500);
    render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
    await send();
    expect(document.body.textContent).toContain('boom at noon');
  });
  it('stays closed for a passed answer', async () => {
    answer(200);
    render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
    await send();
    expect(document.body.textContent).not.toContain('boom at noon');
  });
  it.each(['/a?token=typed', '/a/typed'])('stays closed for a 500 of an address the person typed (%s)', async (typed) => {
    answer(500);
    render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
    fireEvent.change(await screen.findByRole('textbox', { name: strings['test.address'] }), { target: { value: typed } });
    await send();
    expect(document.body.textContent).not.toContain('boom at noon');
  });
});

describe('the failures of a script on a schedule, read from the computer', () => {
  const ID = 'atlas.1111~jobs/a.ts';
  /** Shaped like a key, no real one. */
  const KEY = `sk-ant-api03-${'aB3dE6gH9j'.repeat(5)}`;
  const runs = [
    { ts: '2026-12-31T18:26:00.000Z', runId: 'r3', status: 'load_error', error: `${KEY} refused; Pwd=hunter22;` },
    { ts: '2026-12-31T18:25:00.000Z', runId: 'r2', status: 'ok' },
    { ts: '2026-12-31T18:24:00.000Z', runId: 'r1', status: 'error', error: 'boom at noon' },
  ];
  const call = { executionId: 'ex_1', status: 500, receivedAt: '2026-12-31T18:25:30.000Z', error: 'a call failed' };
  const read = async (timed: boolean, history: { status: number; body: unknown }) => {
    onFetch((c) => (/schedules\/history/.test(c.url) ? history : /logs\/executions/.test(c.url) ? { status: 200, body: { executions: [call] } } : { status: 200, body: { data: {} } }));
    const { result } = renderHook(() => useFailures(ID, true, timed), { wrapper: CoreQueryProvider });
    await act(async () => { await flush(); });
    return result.current;
  };
  it('are its failed calls and runs, the newest first, a key in the error hidden', async () => {
    const got = (await read(true, { status: 200, body: { entries: runs } })).data ?? [];
    expect(got.map((f) => f.executionId)).toEqual(['r3', 'ex_1', 'r1']);
    expect(got[0]?.error).not.toContain(KEY);
    expect(got[0]?.error).not.toContain('hunter22');
    expect(calls.find((c) => /schedules\/history/.test(c.url))?.url).toContain(encodeURIComponent('default/1/jobs/a.ts'));
  });
  it('are its failed calls alone on a computer without that list', async () => {
    const got = await read(true, { status: 404, body: { error: 'Endpoint not found' } });
    expect(got.data?.map((f) => f.executionId)).toEqual(['ex_1']);
    expect(got.isError).toBe(false);
  });
  it('without a schedule the runs are not asked for', async () => {
    await read(false, { status: 200, body: { entries: runs } });
    expect(calls.some((c) => /schedules\/history/.test(c.url))).toBe(false);
  });
  it('the list says it too: a failed run is its last run', () => {
    const c = { ...comp, rows: [{ path: 'default/1/a.ts', isDirectory: false, magicComments: { schedule: '* * * * *' } }], timers: { 'default/1/a.ts': { at: '2026-12-31T18:26:00.000Z', status: 'error' } } } as unknown as CompScripts;
    expect(toItems([c])[0]).toMatchObject({ status: 'failing', lastRun: 'failed' });
  });
});

describe('the error of a run by schedule', () => {
  it.each([
    ['connect postgres://admin:hunter22@db:5432/prod', 'connect postgres://[hidden]@db:5432/prod'],
    ['401 for Bearer abcdef123456', '401 for Bearer [hidden]'],
    ['TypeError: build.steps is undefined at line 3:14', 'TypeError: build.steps is undefined at line 3:14'],
    ['HTTP 401, key: 7, code: 500', 'HTTP 401, key: 7, code: 500'],
    [['connect postgres://admin:', 'p@ss@db/prod'].join(''), 'connect postgres://[hidden]@db/prod'],
    ['Authentication: Basic\nPassword: hunter22\nConnection refused', 'Authentication: Basic\nPassword: [hidden]\nConnection refused'],
    ['Authentication: Basic\nConnection refused', 'Authentication: Basic\nConnection refused'],
    ['GET https://api.example.com?password=blue@green22 failed', 'GET https://api.example.com?password=[hidden]'],
    ['user[password]=hunter22', 'user[password]=[hidden]'],
    // After a sensitive name the rest of its line goes.
    ['GET https://api.example.com/a?n=3&token=hunter22 failed', 'GET https://api.example.com/a?n=3&token=[hidden]'],
    ['Server=db;User Id=app;Pwd=blue & green22;Database=orders; refused', 'Server=db;User Id=app;Pwd=[hidden]'],
    ['failed: db.password=hunter22', 'failed: db.password=[hidden]'],
    ['pass: hunter22', 'pass: [hidden]'],
    ['Authorization: Token hunter22', 'Authorization: [hidden]'],
    ['{"code":7,"apiKey":"hunter22"}', '{"code":7,"apiKey":[hidden]'],
    ['{"body":"{\\"password\\":\\"hunter22\\"}"}', '{"body":"{\\"password\\":[hidden]'],
    [JSON.stringify({ error: 'Invalid credentials: password="hunter22" host=db' }), '{"error":"Invalid credentials: [hidden]'],
    ['host:           db\npassword:       hunter22\nport:           5432', 'host:           db\npassword:       [hidden]\nport:           5432'],
    ['Connection refused\ncredentials:\n    password: hunter22\n    host: db', 'Connection refused\ncredentials:\n    password: [hidden]\n    host: db'],
    ['secret:\n  db:\n    "password": "hunter 22"\nport: 1', 'secret:\n  db:\n    "password": [hidden]\nport: 1'],
    ['missing token: token\npassword: hunter22', 'missing token: [hidden]\npassword: [hidden]'],
    ['Error: invalid password:\n    at login (/app/a.ts:3:1)', 'Error: invalid password:\n    at login (/app/a.ts:3:1)'],
    ['before\r\npassword: hunter22\r\nafter', 'before\r\npassword: [hidden]\r\nafter'],
    // Line breaks and tabs written as JSON writes them.
    [JSON.stringify({ error: '401 Unauthorized\nBearer abcdef123456\nhost: db' }), '{"error":"401 Unauthorized\\nBearer [hidden]\\nhost: db"}'],
    [JSON.stringify({ error: 'Login failed\r\n\tBasic dXNlcjpwYXNz' }), '{"error":"Login failed\\r\\n\\tBasic [hidden]"}'],
    [JSON.stringify({ error: 'Login failed\npassword\t:\thunter22' }), '{"error":"Login failed\\npassword\\t:[hidden]'],
    ['no forbearer abcdef123456', 'no forbearer abcdef123456'],
  ])('%s', (written, shown) => { expect(scrubError(written)).toBe(shown); });
  it('hides the value under every heading, name and spelling, and keeps the other lines', () => {
    const left: string[] = [];
    for (const head of ['', 'Error: ', 'credentials: ', 'Invalid credentials: postgres: ', 'secret=', 'credentials:\n    ', 'credentials:\n  - ', 'credentials: { ', '{"a":1,', 'https://x.y/z?', 'https://x.y?', 'Invalid Basic ', 'Bearer ', 'Basic\n', '{"error":"Login failed\\n', '{"error":"Login failed\\r\\n\\t', '{"a":"{\\"error\\":\\"no\\\\n', 'C:\\'])
      for (const name of ['password', 'Pwd', 'dbPwd', 'db.password', 'DB_PASSWORD', '"password"', "'secret'", 'token'])
        for (const sep of ['=', ' = ', ':', ': ', ':       ', '\t:\t'])
          for (const value of ['hunter22', 'hun ter22', 'hun&ter22', 'hun;ter22', 'hun@ter22', 'hun,x=ter22', '"hunter22"', "'hun ter22'", '"hun\\"ter22"', '\\"hun\\\\\\"ter22\\"']) {
            const text = `boom at noon\n${head}${name}${sep}${value} refused\n    at login (/app/a.ts:3:1)`, got = scrubError(text);
            if (/hun|ter22/.test(got) || !/^boom at noon\n[\s\S]*\n    at login \(\/app\/a\.ts:3:1\)$/.test(got)) left.push(text);
          }
    expect(left).toEqual([]);
  });
  it('of any length is read in one pass', () => {
    expect(scrubError('password='.repeat(100_000))).toBe('password=[hidden]');
    const long = scrubError(`${'a1=b2:'.repeat(20_000)}password=hunter22`);
    expect(long.endsWith('password=[hidden]')).toBe(true);
    expect(scrubError('token: '.repeat(30_000))).toBe('token: [hidden]');
    for (const run of ['a'.repeat(200_000), ' '.repeat(200_000), '\\'.repeat(200_000), '\\"'.repeat(100_000)]) {
      expect(scrubError(`password="hun${run}ter22`)).toBe('password=[hidden]');
      expect(scrubError(`user ${run}`)).toHaveLength(run.length + 5);
    }
  });
});

describe('Overview: a failed run by schedule', () => {
  it.each([
    ['could not be counted', { status: 500, body: { error: 'x' } }],
    ['were counted in part', { status: 200, body: { totals: { calls: 500, failed: 0, p50Ms: 5, p95Ms: 9 }, hours: [], coverage: { complete: false, sampled: 500 } } }],
  ])('failed calls that %s keep the way to Logs', async (_how, usage) => {
    onFetch((c) => (/script-usage/.test(c.url) ? usage : { status: 200, body: { data: {} } }));
    render(<OverviewTab item={item} comp={comp} onChanged={() => undefined} />, { wrapper: CoreQueryProvider });
    await act(async () => { await flush(); });
    expect(screen.getByText(strings['overview.openLogs'])).toBeTruthy();
  });
  it('is a recent failure with its error, named by its schedule; no link to an empty list of failed calls', async () => {
    world.failures = [
      { executionId: 'r1', timer: true, receivedAt: new Date().toISOString(), error: 'boom on schedule' },
      { executionId: 'ex_2', status: null, receivedAt: new Date().toISOString(), error: 'cut off' },
    ];
    render(<OverviewTab item={item} comp={comp} onChanged={() => undefined} />, { wrapper: CoreQueryProvider });
    const row = (await screen.findByText('boom on schedule')).closest('li') as HTMLElement;
    expect(within(row).getByText(strings['overview.schedule'])).toBeTruthy();
    expect(within(row).queryByText(strings['overview.seeCall'])).toBeNull();
    // A call that was cut off has no status either, and is no run by schedule.
    expect(within(screen.getByText('cut off').closest('li') as HTMLElement).queryByText(strings['overview.schedule'])).toBeNull();
    expect(screen.queryByText(strings['overview.openLogs'])).toBeNull();
  });
});

describe('the question when a new script runs', () => {
  it('that no model answers leaves no note that a change may have gone through', async () => {
    onFetch((c) => (/\/completions/.test(c.url) ? { status: 502, body: { error: 'upstream' } } : { status: 200, body: { data: {} } }));
    const notes = vi.fn(), off = onPending(notes);
    const { result } = renderHook(() => useReadTime());
    let said: string | null = 'unset';
    await act(async () => { said = await result.current('standin/scripted', 'Tell the time', new AbortController().signal); await flush(); });
    expect(calls.some((c) => /\/completions/.test(c.url))).toBe(true);
    expect(said).toBeNull();
    expect(notes).not.toHaveBeenCalled();
    off();
  });
});
