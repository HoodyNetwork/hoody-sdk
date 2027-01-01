// drawn: the message comes out of a hook that sends the real request through core and reads its answer, so no logic test shows it
// Vitest: hoody-exec answers Run now with 200 once the run ended, however it ended. The message says how: a run that failed is
// never "Run started", its error stands in the message with a key hidden, and a run that was skipped did not start.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider } from '@core';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';
import { useRunScript } from './parts/runScript';
import strings from './strings.en.json';

const shown = vi.hoisted(() => [] as Array<{ tone?: string; title: string; body?: string; action?: { label: string } }>);
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useGo: () => () => undefined,
  showToast: (c: (typeof shown)[number]) => { shown.push(c); return 'toast-1'; },
  showErrorToast: (title: string) => { shown.push({ tone: 'error', title }); return 'toast-e'; },
}));

const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
/** Shaped like a key, no real one. */
const KEY = `sk-ant-api03-${'aB3dE6gH9j'.repeat(5)}`;
let n = 0;
const run = async (data: Record<string, unknown>) => {
  onFetch((c) => ({ status: 200, body: /schedules\/trigger/.test(c.url) ? data : { data: {} } }));
  const { result } = renderHook(() => useRunScript(), { wrapper: CoreQueryProvider });
  await act(async () => { result.current({ compId: 'c1', compHandle: 'atlas.1111', path: `default/1/job${++n}.ts` }, TARGET); await flush(); });
  expect(shown).toHaveLength(1);
  return shown[0]!;
};

beforeEach(() => {
  shown.length = 0;
  boot({ realm: R1 });
  setTarget(TARGET);
});

describe('Run now says how the run ended', () => {
  it.each(['error', 'timeout', 'load_error', 'incompatible'])('%s: the last run failed, with its error', async (status) => {
    const said = await run({ triggered: status === 'error' || status === 'timeout', runId: 'r1', status, error: `boom at noon ${KEY} Pwd=hunter22;` });
    expect(said).toMatchObject({ tone: 'error', title: strings['lastRun.failed'], action: { label: strings['run.seeRuns'] } });
    expect(said.body).toContain('boom at noon');
    expect(said.body).not.toContain(KEY);
    expect(said.body).not.toContain('hunter22');
  });
  it('disabled: it did not start, because it is turned off', async () => {
    const said = await run({ triggered: false, runId: 'r1', status: 'disabled' });
    expect(said).toMatchObject({ tone: 'info', title: strings['run.failed'], body: strings['status.off'] });
    expect(said.action).toBeUndefined();
  });
  it.each(['skipped_overload', 'stale_generation', 'unregistered', 'scheduler_not_ready'])('%s: it did not start, and can be tried again', async (status) => {
    expect(await run({ triggered: false, runId: 'r1', status })).toMatchObject({ tone: 'info', title: strings['run.failed'], action: { label: strings['run.again'] } });
  });
  it('ok, or an answer that names no status: as before', async () => {
    expect(await run({ triggered: true, runId: 'r1', status: 'ok' })).toMatchObject({ tone: 'ok', title: strings['run.started'] });
    shown.length = 0;
    expect(await run({})).toMatchObject({ tone: 'ok', title: strings['run.started'] });
  });
});
