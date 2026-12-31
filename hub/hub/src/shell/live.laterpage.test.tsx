// A computer the read page of a longer list lacks, asked for by its id (a step back to a place that was about it): it is read from
// the later pages and shown. Until then, and when it is not found, no other computer stands in its place.
// drawn: which computer is shown is decided by effects of the shell's data provider, in the order it draws; no logic test runs them
import '@app/fixtures';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, dropComputer, queryClient, reply } from '@core';
import { containersRoute, snapshot, subscribe } from '@core/shell';
import { useEffect } from 'react';
import { type ShellData, useShellData } from './context';
import { LiveShellData } from './live';

const first = { id: 'c-first', name: 'first', status: 'running', project_id: 'p1', server_name: 'n1' };
const later = { id: 'c-later', name: 'later', status: 'running', project_id: 'p1', server_name: 'n2' };
const target = () => snapshot().target?.container.id ?? null;
let data: ShellData;
/** Asked for by a part of the page in the very pass in which the list arrives. */
let atOnce: string | null = null;
function Probe() {
  const d = useShellData();
  data = d;
  useEffect(() => {
    if (!atOnce || !d.computersMore) return;
    d.setComputer?.(atOnce);
    atOnce = null;
  });
  return <p>{data.computers.map((c) => c.name).join(',')}</p>;
}
async function open(second: object[]): Promise<void> {
  const page = (computers: object[]) => answers.ok({ data: { computers, pagination: { totalPages: 2 } } }, 200);
  bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, page(second), { when: (q) => q.query.page === '2' }), reply(containersRoute, page([first]))] });
  queryClient.clear();
  chooseComputer(first);
  render(<QueryClientProvider client={queryClient}><LiveShellData><Probe /></LiveShellData></QueryClientProvider>);
  await waitFor(() => expect(data.computers).toHaveLength(1));
}
const calm = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });

describe('a computer on a later page', () => {
  beforeEach(() => queryClient.clear());
  afterEach(() => cleanup());

  it('is found and shown, and nothing acts on the one before meanwhile', async () => {
    await open([later]);
    act(() => data.setComputer?.('c-later'));
    expect(target()).not.toBe('c-first');
    await waitFor(() => expect(target()).toBe('c-later'));
    await calm();
    expect(target()).toBe('c-later');
    expect(snapshot().target?.container.server_name).toBe('n2');
    expect(screen.getByText('first,later')).toBeInTheDocument();
  });

  it('asked for in the pass in which the list arrives, none shown before: the first of the list is never chosen in its place', async () => {
    const page = (computers: object[]) => answers.ok({ data: { computers, pagination: { totalPages: 2 } } }, 200);
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, page([later]), { when: (q) => q.query.page === '2' }), reply(containersRoute, page([first]))] });
    queryClient.clear();
    chooseComputer(first);
    dropComputer();
    atOnce = 'c-later';
    const shown: (string | null)[] = [];
    const stop = subscribe(() => shown.push(target()));
    render(<QueryClientProvider client={queryClient}><LiveShellData><Probe /></LiveShellData></QueryClientProvider>);
    await waitFor(() => expect(target()).toBe('c-later'));
    await calm();
    stop();
    expect(target()).toBe('c-later');
    expect(shown).not.toContain('c-first');
  });

  it('that is on no page: none is shown, and the next pick counts', async () => {
    await open([]);
    act(() => data.setComputer?.('c-gone'));
    await calm();
    expect(target()).toBeNull();
    act(() => data.setComputer?.('c-first'));
    await calm();
    expect(target()).toBe('c-first');
  });

  it('asked for, and then all computers chosen: it does not come after all', async () => {
    await open([later]);
    act(() => { data.setComputer?.('c-later'); data.clearComputer?.(); });
    await calm();
    expect(target()).toBeNull();
  });
});
