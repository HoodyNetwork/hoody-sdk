// What a run produced, on its page: the run's result, a step's output under its row, and "Needs you" while the run's chat waits.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a router harness for the kit's links and action bars, not page code (as Runs.test.tsx)
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { boot } from '@core/test/env';
import type { ActionApi } from './runActions';
import { GONE_ERROR, type Run, type RunDetail as Detail, type RunStep } from './runs';
import { resetActionStores, RunDetail } from './Runs';
import { needsYou } from './waiting';
import strings from './RunResult.strings.en.json';
import runStrings from './Runs.strings.en.json';

const inRouter = (el: ReactElement) => render(<RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => el }), history: createMemoryHistory({ initialEntries: ['/'] }) }) as never} />);
const run = (o: Partial<Run> = {}): Run => ({
  id: 'run-1', workflow: 'deploy', sid: 's-1', realm: 'global', state: 'completed', step: null, startedAt: 1_700_000_000_000,
  finishedAt: 1_700_000_060_000, cost: 0.5, error: null, lastStep: null, resumedFrom: null, cwd: null, ...o,
});
const step = (o: Partial<RunStep> = {}): RunStep => ({ id: 'build', ok: true, timedOut: false, ms: 900, inTok: null, outTok: null, error: null, ...o });
const NOT = { ok: false, err: { kind: 'not_sent', code: '', status: 0 } } as const;
const api = (d: Detail) => (): ActionApi => ({ cancel: async () => NOT, resume: async () => NOT, list: async () => [d.run], get: async () => d });
const show = (d: Detail, waiting?: ReadonlySet<string>) => inRouter(<RunDetail run={d.run} runs={[d.run]} makeApi={api(d)} {...(waiting ? { waiting } : {})} />);

beforeEach(() => { boot(); });
afterEach(() => { cleanup(); resetActionStores(); });

describe("a run's result", () => {
  it('shows the output of the run and the outputs its workflow names', async () => {
    show({ run: run(), steps: [step()], output: 'Deployed 3 files', outputs: [{ name: 'report', value: 'all green' }] });
    expect(await screen.findByText('Deployed 3 files')).toBeTruthy();
    expect(screen.getByText('report')).toBeTruthy();
    expect(screen.getByText('all green')).toBeTruthy();
  });
  it('hides what looks like a key', async () => {
    const key = `ghp_${'a1B2'.repeat(9)}`;
    show({ run: run(), steps: [step()], output: `token ${key} end` });
    expect(await screen.findByText(/end/)).toBeTruthy();
    expect(document.body.textContent).not.toContain(key);
  });
  it('says so when the agent kept only part, and when a finished run left nothing', async () => {
    show({ run: run(), steps: [step()], output: 'first part', outputCut: true });
    expect(await screen.findByText(strings.cut)).toBeTruthy();
    cleanup();
    show({ run: run(), steps: [step()] });
    expect(await screen.findByText(strings.none)).toBeTruthy();
  });
  it('says Empty for an output with nothing to see in it', async () => {
    show({ run: run(), steps: [step()], outputs: [{ name: 'report', value: '\u001b[31m\u001b[0m' }] });
    expect(await screen.findByText('report')).toBeTruthy();
    expect(screen.getByText(strings.empty)).toBeTruthy();
  });
  it('has no Output while the run goes on and has none yet', async () => {
    show({ run: run({ state: 'running', finishedAt: null }), steps: [step()] });
    expect(await screen.findByText('build')).toBeTruthy();
    expect(screen.queryByText(strings.output)).toBeNull();
  });
});

describe("a step's output", () => {
  it('opens under its row; a step that wrote nothing has nothing to open', async () => {
    show({ run: run(), steps: [step({ output: 'compiled ok' }), step({ id: 'quiet' })] });
    // (the steps are read after the page is drawn)
    await screen.findByText('quiet');
    const of = (id: string) => screen.getByText(id).closest('tr') as HTMLElement;
    expect(screen.queryByText('compiled ok')).toBeNull();
    expect(within(of('quiet')).queryByRole('button')).toBeNull();
    fireEvent.click(within(of('build')).getByRole('button'));
    expect(await screen.findByText('compiled ok')).toBeTruthy();
  });
});

describe('an opened step', () => {
  it('says how long it ran, and a failed step that wrote nothing opens to its error', async () => {
    show({ run: run({ state: 'failed' }), steps: [step({ id: 'push', ok: false, ms: 7_200_000, error: 'exit code 1' })] });
    const row = (await screen.findByText('push')).closest('tr') as HTMLElement;
    // (the table's Error column says it too)
    const before = screen.getAllByText('exit code 1').length;
    fireEvent.click(within(row).getByRole('button'));
    expect(await screen.findByText(strings.took.replace('{{time}}', '2 hours'))).toBeTruthy();
    expect(screen.getAllByText('exit code 1')).toHaveLength(before + 1);
  });
  it('hides what looks like a key in an error, in the table, the opened step and why the run failed', async () => {
    const key = `ghp_${'a1B2'.repeat(9)}`;
    show({ run: run({ state: 'failed', error: `run: ${key} refused` }), steps: [step({ id: 'push', ok: false, error: `push: ${key} refused` })] });
    const row = (await screen.findByText('push')).closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button'));
    expect(screen.getAllByText(/^push: .* refused$/)).toHaveLength(2);
    expect(screen.getByText(/^run: .* refused$/)).toBeTruthy();
    expect(document.body.textContent).not.toContain(key);
  });
});

describe('the run page at a glance', () => {
  it('says how long the run took in whole minutes, and offers a quiet Stop while it runs', async () => {
    show({ run: run({ finishedAt: 1_700_000_300_000 }), steps: [] });
    expect(await screen.findByText((x) => x.endsWith(runStrings['d.took'].replace('{{time}}', '5 min')))).toBeTruthy();
    cleanup();
    show({ run: run({ state: 'running', finishedAt: null }), steps: [] });
    const stop = await screen.findByRole('button', { name: runStrings['act.cancel'] });
    expect(stop.getAttribute('data-variant')).toBe('secondary');
  });
  it('a run that needs you says so in words, with the way to its chat', async () => {
    const going = run({ state: 'running', finishedAt: null });
    inRouter(<RunDetail run={going} runs={[going]} makeApi={api({ run: going, steps: [] })} waiting={new Set(['global/s-1'])} chatHref={(sid, realm) => `/ai/c/${realm}/${sid}`} />);
    expect(await screen.findByText(runStrings['answer.note'])).toBeTruthy();
    expect(screen.getByRole('link', { name: runStrings['answer.go'] }).getAttribute('href')).toBe('/ai/c/global/s-1');
  });
  it('a run the agent went away from says why it has no end, not in the agent\'s own words; one with another error does not', async () => {
    // As the agent lists it after a restart: failed, no finish time, its own sentence as the error, the last step set.
    const gone = { state: 'failed', finishedAt: null, error: GONE_ERROR, step: 'build', lastStep: 'build' } as const;
    show({ run: run(gone), steps: [] });
    expect(await screen.findByText((x) => x.startsWith(runStrings['lost.note']))).toBeTruthy();
    expect(screen.queryByText(GONE_ERROR)).toBeNull();
    expect(screen.queryByText(runStrings['d.error'])).toBeNull();
    cleanup();
    // With an unknown outcome the band warns of that, and the fact says that the agent stopped.
    show({ run: run({ ...gone, unknownOutcome: true }), steps: [] });
    expect(await screen.findByText(runStrings['lost.note'])).toBeTruthy();
    expect(screen.getByText(runStrings['d.error'])).toBeTruthy();
    expect(screen.queryByText(GONE_ERROR)).toBeNull();
    cleanup();
    show({ run: run({ state: 'failed', finishedAt: null, error: 'boom' }), steps: [] });
    await screen.findAllByText('boom');
    expect(screen.queryByText((x) => x.startsWith(runStrings['lost.note']))).toBeNull();
    cleanup();
    // One that has its end did end, whatever its error says.
    show({ run: run({ state: 'failed', error: GONE_ERROR }), steps: [] });
    await screen.findByText(runStrings['d.finished']);
    expect(screen.queryByText((x) => x.startsWith(runStrings['lost.note']))).toBeNull();
  });
  it('names the step it is on only while it runs, afterwards the last one', async () => {
    show({ run: run({ state: 'completed', step: 'test-step', lastStep: null }), steps: [] });
    expect(await screen.findByText(runStrings['d.last'])).toBeTruthy();
    expect(screen.queryByText(runStrings['d.step'])).toBeNull();
    cleanup();
    show({ run: run({ state: 'running', finishedAt: null, step: 'test-step' }), steps: [] });
    expect(await screen.findByText(runStrings['d.step'])).toBeTruthy();
    expect(screen.queryByText(runStrings['d.last'])).toBeNull();
  });
});

describe('a step that ran more than once', () => {
  it('opens one attempt at a time', async () => {
    show({ run: run(), steps: [step({ output: 'first try' }), step({ output: 'second try' })] });
    const rows = (await screen.findAllByText('build')).map((x) => x.closest('tr') as HTMLElement);
    fireEvent.click(within(rows[1]!).getByRole('button'));
    expect(await screen.findByText('second try')).toBeTruthy();
    expect(screen.queryByText('first try')).toBeNull();
  });
});

describe('a run whose chat waits for the person', () => {
  const going = run({ state: 'running', finishedAt: null });
  it('needs you only while it runs, in its own chat and realm', () => {
    const waiting = new Set(['global/s-1']);
    expect(needsYou(going, waiting)).toBe(true);
    expect(needsYou({ ...going, state: 'completed' }, waiting)).toBe(false);
    expect(needsYou({ ...going, realm: 'a'.repeat(24) }, waiting)).toBe(false);
    expect(needsYou({ ...going, sid: 's-2' }, waiting)).toBe(false);
    expect(needsYou(going, undefined)).toBe(false);
  });
  it('reads Needs you on its page', async () => {
    show({ run: going, steps: [] }, new Set(['global/s-1']));
    expect(await screen.findByText(strings.needs)).toBeTruthy();
  });
});
