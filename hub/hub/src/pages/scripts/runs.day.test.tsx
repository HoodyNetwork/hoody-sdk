// drawn: which numbers stand under "Last 24 hours", and by which name, is decided in the drawn Overview tab
// Vitest: a scheduled script's own runs have their numbers beside its calls. "Calls 0, Failed 0" stood over a list of failures
// from the last minutes: the computer counts calls to the address there, and a run by schedule or by Run now is none.
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CoreQueryProvider, queryClient } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, TARGET } from '@core/test/env';
import { useTrigger } from './data';
import { timerDayOf } from './logic';
import { OverviewTab } from './parts/OverviewTab';
import strings from './strings.en.json';

const item = (schedule?: string) => ({ id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', pattern: '/a', description: '', status: 'working', ...(schedule ? { schedule } : {}), keyed: false, calls: 0, failed: 0, managed: null, ownershipUnknown: false }) as never;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { revisions: true, history: true, env: true, executions: true, tests: true, publishable: true }, agent: { templates: true, writer: true, guardedDelete: true }, instances: {}, rows: [], aliases: [] } as never;
const ts = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const entries = [
  { ts: ts(1), runId: 'r5', status: 'error', error: 'boom' },
  { ts: ts(2), runId: 'r4', status: 'ok' },
  { ts: ts(3), runId: 'r3', status: 'load_error' },
  { ts: ts(4), runId: 'r2', status: 'skipped_overload' },
  { ts: ts(5), runId: 'r1', status: 'ok' },
];
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const show = async (schedule: string | undefined, history: { status: number; body: unknown }) => {
  onFetch((c) => (/schedules\/history/.test(c.url) ? history
    : /script-usage/.test(c.url) ? { status: 200, body: { totals: { calls: 7, failed: 0, p50Ms: 12 }, hours: [], coverage: { complete: true } } } : { status: 200, body: { data: {} } }));
  render(<OverviewTab item={item(schedule)} comp={comp} onChanged={() => undefined} />, { wrapper: CoreQueryProvider });
  await act(async () => { await flush(); });
};
const day = () => calls.find((c) => /schedules\/history/.test(c.url) && /since=/.test(c.url));
/** The words of the number with this name. */
const tile = (label: string) => screen.getByText(label).parentElement!.parentElement!.textContent;

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  setTarget(TARGET);
});

describe('the runs of the last 24 hours', () => {
  it('count what ended, never a run that did not begin, and say when there are more', () => {
    expect(timerDayOf({ entries })).toEqual({ runs: 4, failed: 2, more: false });
    expect(timerDayOf({ entries, truncated: true }).more).toBe(true);
    // Asked on a page that stood open for hours: what is older than a day by now is not counted.
    expect(timerDayOf({ entries: [...entries, { ts: ts(1500), runId: 'r0', status: 'error' }] })).toEqual({ runs: 4, failed: 2, more: false });
    expect(timerDayOf(null)).toEqual({ runs: 0, failed: 0, more: false });
  });
  it('a scheduled script shows its runs and its calls, each by its name', async () => {
    await show('* * * * *', { status: 200, body: { entries } });
    expect(tile(strings['overview.runs'])).toContain('4');
    expect(tile(strings['overview.runsFailed'])).toContain('2');
    expect(tile(strings['overview.callsAddress'])).toContain('7');
    expect(tile(strings['overview.callsFailed'])).toContain('0');
    expect(screen.queryByText(strings['overview.calls'])).toBeNull();
    const since = Date.parse(new URL(day()!.url).searchParams.get('since') ?? '');
    expect(Math.abs(Date.now() - 86_400_000 - since)).toBeLessThan(60_000);
  });
  it('Run now reads them again: the number keeps up with the failures under it', async () => {
    let run: ReturnType<typeof useTrigger> | undefined;
    const Press = () => { run = useTrigger(); return null; };
    await show('* * * * *', { status: 200, body: { entries } });
    render(<Press />, { wrapper: CoreQueryProvider });
    const asked = () => calls.filter((c) => /schedules\/history/.test(c.url) && /since=/.test(c.url)).length;
    const before = asked();
    await act(async () => { await run!.mutateAsync({ compId: 'c1', path: 'default/1/a.ts' }); await flush(); });
    expect(asked()).toBe(before + 1);
  });
  it('a list the computer cut is "at least"', async () => {
    await show('* * * * *', { status: 200, body: { entries, truncated: true } });
    expect(tile(strings['overview.runs'])).toContain('4+');
  });
  it('a computer without that list shows the calls alone', async () => {
    await show('* * * * *', { status: 404, body: { error: 'Endpoint not found' } });
    expect(screen.queryByText(strings['overview.runs'])).toBeNull();
    expect(tile(strings['overview.callsAddress'])).toContain('7');
  });
  it('a script without a schedule asks for none and keeps the short names', async () => {
    await show(undefined, { status: 200, body: { entries } });
    expect(day()).toBeUndefined();
    expect(tile(strings['overview.calls'])).toContain('7');
  });
});
