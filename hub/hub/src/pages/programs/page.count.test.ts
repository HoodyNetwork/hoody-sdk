// A range program counts its parts against every port of its range
// (8000-8003 is 4 ports), not against the parts that happen to be listed.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { portsUp, type Part, type Row, type StateKey } from './logic';
import { opsStore } from './parts/ops';
import page from './page';

/** A program on the ports 8000 to 8003; a port without a state was never started, so the daemon lists no part for it. */
const ranged = (states: readonly StateKey[], more: Partial<Row> = {}): Row => ({
  range: { start: 8000, end: 8003 }, boot: false, lazy: false,
  parts: states.map((state, i) => ({ port: 8000 + i, state }) as Part),
  partsUp: states.filter((x) => x === 'running' || x === 'starting').length,
  ...more,
}) as Row;

describe('programs: how many ports of a program run', () => {
  it('is said only when some run and some do not', () => {
    expect(portsUp(ranged(['running', 'running', 'stopped']))).toEqual({ up: 2, n: 4, short: false });
    expect(portsUp(ranged(['running', 'running', 'running', 'running'], { boot: true }))).toBeNull();
    expect(portsUp(ranged(['stopped', 'stopped']))).toBeNull();
    expect(portsUp(ranged(['running'], { range: null }))).toBeNull();
  });

  it('is a warning when all of them should run', () => {
    expect(portsUp(ranged(['running', 'failed']))?.short).toBe(true);
    expect(portsUp(ranged(['running', 'stopped'], { boot: true }))?.short).toBe(true);
    // Each port waits for its first request: one that is off is as it should be.
    expect(portsUp(ranged(['running', 'stopped'], { boot: true, lazy: true }))?.short).toBe(false);
  });
});

describe('programs: range counts', () => {
  beforeEach(() => opsStore.reset());

  it('the opened program counts 2 of the 4 ports of 8000-8003 running', async () => {
    await renderPage(page, { path: '/programs?sel=prog%3A2' });
    // In the opened program; its card in the list says it too.
    await waitFor(() => expect(screen.getAllByText('2 of 4 ports running').some((x) => !x.closest('article'))).toBe(true));
  });

  it('the list says it beside the state, and only where some ports are off', async () => {
    await renderPage(page, { state: 'many' });
    const row = (await screen.findByText('2 of 4 ports running')).closest('[role="row"], tr') as HTMLElement;
    expect(within(row).getByText('Running')).toBeInTheDocument();
    expect(within(row).getByText('api')).toBeInTheDocument();
    expect(screen.getAllByText(/ports running$/)).toHaveLength(1);
  });

  it('the system Restart confirm does not promise a start', async () => {
    const strings = (await import('./strings.en.json')).default as Record<string, string>;
    expect(strings['ask.restartFoot']).toBeDefined();
    expect(strings['ask.restartFoot']).not.toMatch(/start it again/i);
  });
});
