// The runs list marks a run whose last step's outcome is unknown, so a person sees it before opening the run: its state
// keeps its word in the warning tone with the warning mark, says on press what that means (the detail's own sentence),
// and a screen reader hears "outcome unknown" with the state. A plain run has none of it.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a router harness for the kit's links and tables, not page code (as Runs.test.tsx)
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { boot, R1 } from '@core/test/env';
import type { Run } from './runs';
import { resetActionStores, RunsSection } from './Runs';
import type { RunsRead } from './runsData';
import strings from './Runs.strings.en.json';

const words = (k: keyof typeof strings) => strings[k];
const settle = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };
const inRouter = (el: ReactElement) => render(<RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => el }), history: createMemoryHistory({ initialEntries: ['/'] }) }) as never} />);

const run = (o: Partial<Run> = {}): Run => ({
  id: 'run-1', workflow: 'deploy', sid: 's-1', realm: 'global', state: 'cancelled', step: 'build', startedAt: 1_700_000_000_000,
  finishedAt: 1_700_000_100_000, cost: null, error: null, lastStep: 'build', resumedFrom: null, cwd: null, ...o,
});
const read = (runs: Run[]): RunsRead => ({ list: { runs, skipped: 0 }, isPending: false, error: null, refetch: () => {} });

beforeEach(() => { boot({ realm: R1 }); resetActionStores(); });
afterEach(cleanup);

describe('the runs list', () => {
  it('marks only the run whose outcome is unknown, with the words the detail uses', async () => {
    const marked = run({ id: 'run-u', unknownOutcome: true, step: 'deploy-step' });
    const plain = run({ id: 'run-p', step: 'plain-step' });
    inRouter(<RunsSection workflow="deploy" realm="global" runs={read([marked, plain])} />);
    await settle();
    const rowOf = (step: string) => screen.getByText(step).closest('tr') as HTMLElement;
    const u = rowOf('deploy-step'), p = rowOf('plain-step');
    expect(within(u).getByText(words('unknown.mark'))).toBeTruthy();
    expect(within(p).queryByText(words('unknown.mark'))).toBeNull();
    // The state keeps its word, in the warning tone, and explains itself on press.
    const pill = within(u).getByText(words('st.cancelled')).closest('span[class]')!.closest('span[class*="pill"]') as HTMLElement;
    expect(pill.className).toMatch(/warn/);
    expect(within(p).getByText(words('st.cancelled')).closest('span[class*="pill"]')!.className).not.toMatch(/warn/);
    fireEvent.click(within(u).getByRole('button', { name: new RegExp(words('st.cancelled')) }));
    expect(screen.getByText(words('unknown.note'))).toBeTruthy();
  });
});
