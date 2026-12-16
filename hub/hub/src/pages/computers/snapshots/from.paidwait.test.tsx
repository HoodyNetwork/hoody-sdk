// New computer from a snapshot on a computer whose paid server takes no computer now (a payment due): the Server
// field gives that reason, in the words Get a computer uses, and never "No room left" (the
// server may have room).
import { answers, bootFixtureCore, containersRoute, queryClient, reply, type FixtureRule } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { routes } from '../routes';
import pageStrings from '../strings.en.json';
import type { Computer } from '../types';
import { snapshotRows } from './fixtures';
import { snapshotRoutes } from './routes';
import { SnapshotsTab } from './SnapshotsTab';
import strings from './strings.en.json';

const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;

const P = 'p'.repeat(24);
const S1 = 's'.repeat(24);
/** A paid plan whose server is the computer's own, as the subscriptions list answers it. */
const SUB = { id: 'sub_fra7', plan: { id: 'plan_medium', title: 'Medium' }, server_id: S1, server_name: 'fra-7', region: { region: 'de', country: 'DE', city: 'Frankfurt' }, paid_through: '2020-01-01T00:00:00.000Z', auto_renew: false };
const C: Computer = { id: 'c'.repeat(24), name: 'atlas', status: 'running', project_id: P, server_id: S1, server_name: 'fra-7' } as Computer;

function rules(state: string): FixtureRule[] {
  return [
    reply(snapshotRoutes.list, answers.ok({ data: { computer_id: C.id, snapshot_count: snapshotRows.length, max_snapshots: 10, snapshots: snapshotRows } })),
    reply(containersRoute, answers.ok({ data: { computers: [{ id: C.id, name: 'atlas', project_id: P }] } })),
    reply(routes.projects, answers.ok({ data: { projects: [{ id: P, alias: 'Personal' }] } })),
    // The servers list never holds a paid plan's server: its subscription is the way to it.
    reply(routes.servers, answers.ok({ data: [] })),
    reply(routes.subscriptions, answers.ok({ data: [{ ...SUB, state }], total: 1, limit: 50, offset: 0 })),
  ];
}

async function openFrom() {
  const row = (await screen.findByText('before-upgrade')).closest('[data-row-id]') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['snap.row.new']) }));
  return screen.findByRole('dialog');
}

afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe('new computer from a snapshot: the paid server takes no computer now', () => {
  it('a payment due: says so, never "No room left"', async () => {
    bootFixtureCore({ rules: rules('past_due') });
    render(routed(<QueryClientProvider client={queryClient}><SnapshotsTab computer={C} canWrite /></QueryClientProvider>));
    const d = await openFrom();
    // The reason, then where it is fixed: the reason alone would leave nowhere to go.
    await waitFor(() => expect(d).toHaveTextContent(`${pageStrings['create.sum.notReady']} ${pageStrings['create.sum.paidPastDue']} ${pageStrings['create.sum.fixPaidPay']}`), { timeout: 20000 });
    expect(d).not.toHaveTextContent(strings['field.noRoom']);
  }, 60000);
});
