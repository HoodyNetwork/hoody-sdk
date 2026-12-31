// The live shell data says whether the realm's computer list is known. Loading while the list has not answered;
// unknown when the read failed or an empty page of a longer list answered; known (no read state) once rows came or a
// whole list answered zero. Try again is the person's: it reads the list once, and nothing retries on its own.
import '@app/fixtures';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, dropComputer, fixtureWorld, queryClient, refreshServerNames, reply } from '@core';
import { snapshot } from '@core/ctx';
import { containersRoute } from '@core/shell';
import { useShellData } from './context';
import { LiveShellData } from './live';

const W = fixtureWorld;
const rows = W.computers.map((c) => ({ id: c.id, name: c.name, status: c.status, project_id: c.project_id, server_name: c.server_name, realm_ids: [...c.realm_ids], server: c.server }));
// Rows of other realms only: the shown realm (the fixture's first) holds none of them.
const elsewhere = rows.filter((r) => !r.realm_ids.includes(W.realms[0]!.id));

function Probe() {
  const d = useShellData();
  return (
    <div>
      <p data-testid="read">{d.computersRead ?? 'known'}</p>
      <p data-testid="place">{d.computers[0]?.location}</p>
      <p data-testid="stands-at">{d.computers.map((c) => c.place ?? 'none').join(' | ')}</p>
      <p data-testid="server">{JSON.stringify(d.computers[0]?.server ?? null)}</p>
      <p data-testid="selected">{d.computers.find((c) => c.id === d.computerId)?.location}</p>
      <p data-testid="count">{d.computers.length}</p>
      <p data-testid="stands">{d.computers.map((c) => c.lifecycle).join(' ')}</p>
      <p data-testid="states">{d.computers.map((c) => c.state).join(' ')}</p>
      <p data-testid="projects">{d.computers.map((c) => c.project ?? 'none').join(' ')}</p>
      <p data-testid="targets">{JSON.stringify(d.computers.map((c) => c.target ?? null))}</p>
      <button onClick={() => d.retryComputers?.()}>retry</button>
    </div>
  );
}

const mount = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <LiveShellData>
        <Probe />
      </LiveShellData>
    </QueryClientProvider>,
  );
const read = () => screen.getByTestId('read').textContent;

describe('LiveShellData: is the computer list known', () => {
  beforeEach(() => {
    queryClient.clear();
  });

  it('switchers use the saved display field', async () => {
    const server = { ...rows[0]!.server, name: 'paid-aabbccddeeff001122334455', display_name: 'Bright Lynx', city: 'Denver' };
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [{ ...rows[0], server, server_name: 'crisp-wren-dee-us' }] } }))] });
    mount();
    await waitFor(() => expect(screen.getByTestId('place').textContent).toBe('Denver · Bright Lynx'));
    // The tip of a computer's name (kit ComputerLink) reads the facts apart, the exact name among them; the id is the server's own.
    expect(JSON.parse(screen.getByTestId('server').textContent ?? '')).toEqual({ id: rows[0]!.server.id, name: 'Bright Lynx', saved: true, host: 'crisp-wren-dee-us', city: 'Denver' });
  });

  // A flag says this (kit CountryFlag `computer`). The region is the API's free text: a state's name, or the country's code.
  it("each row says in words where its server stands, out of the API's own facts", async () => {
    const { realm_ids } = rows[0]!;
    const on = (i: number, server: object | undefined) => ({ ...rows[i], realm_ids, server });
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [
      on(0, { name: 'a1', city: 'Ashburn', region: 'Virginia', country: 'US' }), on(1, { name: 'b2', city: 'Gravelines', region: 'FR', country: 'FR' }), on(2, undefined),
    ] } }))] });
    mount();
    await waitFor(() => expect(screen.getByTestId('stands-at').textContent).toBe('Ashburn, US East | Gravelines, France | none'));
  });

  // The pages that need a running computer read this: "stopped" there says "Start it", which an expired one never can.
  it('each row says how it stands: one being made is starting, one whose server ended is expired, not stopped', async () => {
    // All three in the shown realm: a row of another realm is not listed.
    const { realm_ids } = rows[0]!;
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [
      { ...rows[0], status: 'creating' }, { ...rows[1], realm_ids, status: 'stopped', server_expired: true }, { ...rows[2], realm_ids, status: 'stopped', server_expired: false },
    ] } }))] });
    mount();
    await waitFor(() => expect(screen.getByTestId('stands').textContent).toBe('starting expired stopped'));
  });

  // The top bar, its menu and the phone's sheet draw this (kit ComputerStatePill). Without it they could only say
  // running or stopped, from `running`.
  it('each row carries the state every computer row shows: running, a server that ended, a status that says nothing clear', async () => {
    const { realm_ids } = rows[0]!;
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [
      { ...rows[0], status: 'running' }, { ...rows[1], realm_ids, status: 'stopped', server_expired: true }, { ...rows[2], realm_ids, status: 'a-new-word' },
    ] } }))] });
    mount();
    await waitFor(() => expect(screen.getByTestId('states').textContent).toBe('running expired unknown'));
  });

  // The card at an address of a computer stands only where the address names this computer in its project (kit AddressCard).
  it('each row names its project, or none where the list does not tell', async () => {
    const { realm_ids } = rows[0]!;
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [rows[0], { ...rows[1], realm_ids, project_id: undefined }] } }))] });
    mount();
    await waitFor(() => expect(screen.getByTestId('projects').textContent).toBe(`${rows[0]!.project_id} none`));
  });

  // The menu's VMs, Start on a stopped computer and the pages that ask another computer send their calls to this target.
  it('each row carries the target its programs are asked at, or none where its server is withheld', async () => {
    const { realm_ids } = rows[0]!;
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [rows[0], { ...rows[1], realm_ids, server_name: null }] } }))] });
    mount();
    const first = { project: { id: rows[0]!.project_id }, container: { id: rows[0]!.id, server_name: rows[0]!.server_name } };
    await waitFor(() => expect(JSON.parse(screen.getByTestId('targets').textContent ?? '')).toEqual([first, null]));
  });

  it('switchers suppress the paid host when an older API sends no display field', async () => {
    const server = { id: rows[0]!.server.id, name: 'paid-aabbccddeeff001122334455', city: 'Denver', paid_subserver: true };
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [{ ...rows[0], server, server_name: server.name }] } }))] });
    mount();
    await waitFor(() => expect(screen.getByTestId('place').textContent).toBe('Paid · Denver'));
  });

  it('refreshes a restored selection on page two without reading past it', async () => {
    const later = rows[1]!;
    let name = 'Bright Lynx';
    const pages: string[] = [];
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, (q) => {
      const page = q.query.page!;
      pages.push(page);
      const computers = page === '2' ? [{ ...later, server: { city: 'Denver', display_name: name } }] : [rows[0]];
      return answers.ok({ data: { computers, pagination: { totalPages: 3 } } });
    })] });
    chooseComputer(later, { auto: true });
    dropComputer();
    mount();
    const selected = () => screen.getByTestId('selected').textContent;
    await waitFor(() => expect(selected()).toBe('Denver · Bright Lynx'));
    name = 'Denver Lab';
    await act(() => refreshServerNames(snapshot().account));
    await waitFor(() => expect(selected()).toBe('Denver · Denver Lab'));
    expect(snapshot().target?.container.id).toBe(later.id);
    expect(pages.filter((page) => page === '2')).toHaveLength(2);
    expect(pages).not.toContain('3');
  });

  it('loading while the list has not answered, then known with its rows', async () => {
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: rows } }, 200))] });
    mount();
    expect(read()).toBe('loading');
    await waitFor(() => expect(read()).toBe('known'));
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0);
  });

  it('a whole list that answered zero is known (none yet)', async () => {
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: [], pagination: { totalPages: 1 } } }))] });
    mount();
    await waitFor(() => expect(read()).toBe('known'));
    expect(screen.getByTestId('count').textContent).toBe('0');
  });

  it('a failed read is unknown, never none', async () => {
    bootFixtureCore({ rules: [reply(containersRoute, answers.refused(500, 'INTERNAL'))] });
    mount();
    await waitFor(() => expect(read()).toBe('unknown'));
    expect(screen.getByTestId('count').textContent).toBe('0');
  });

  it('a lost read is unknown', async () => {
    bootFixtureCore({ rules: [reply(containersRoute, answers.lost(10))] });
    mount();
    await waitFor(() => expect(read()).toBe('unknown'));
  });

  it('an empty first page of a longer list is unknown: the realm\'s computers may be on a later page', async () => {
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: elsewhere, pagination: { totalPages: 3 } } }))] });
    mount();
    await waitFor(() => expect(read()).toBe('unknown'));
    expect(screen.getByTestId('count').textContent).toBe('0');
  });

  it('a whole list holding only other realms\' computers is known: the realm has none', async () => {
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: elsewhere } }))] });
    mount();
    await waitFor(() => expect(read()).toBe('known'));
    expect(screen.getByTestId('count').textContent).toBe('0');
  });

  it('Try again reads the list once: loading while it runs, then the rows; nothing retried before the press', async () => {
    let calls = 0;
    bootFixtureCore({
      rules: [
        reply(containersRoute, () => { calls += 1; return answers.refused(500, 'INTERNAL'); }, { times: 1 }),
        reply(containersRoute, () => { calls += 1; return answers.ok({ data: { computers: rows } }, 200); }),
      ],
    });
    mount();
    await waitFor(() => expect(read()).toBe('unknown'));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(calls).toBe(1);
    await act(async () => {
      screen.getByText('retry').click();
    });
    await waitFor(() => expect(read()).toBe('loading'));
    await waitFor(() => expect(read()).toBe('known'));
    expect(calls).toBe(2);
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0);
  });

  it('offline before the first answer (the read waits for the network): loading, never not loaded', async () => {
    bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: rows } }))] });
    onlineManager.setOnline(false);
    try {
      mount();
      await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
      expect(read()).toBe('loading');
    } finally {
      onlineManager.setOnline(true);
    }
    await waitFor(() => expect(read()).toBe('known'));
  });

  it('a whole empty list whose refetch fails is unknown, not "none": the old answer no longer says the realm has none', async () => {
    bootFixtureCore({
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: [], pagination: { totalPages: 1 } } }), { times: 1 }),
        reply(containersRoute, answers.refused(500, 'INTERNAL'), { times: 1 }),
        reply(containersRoute, answers.ok({ data: { computers: rows } }, 300)),
      ],
    });
    mount();
    await waitFor(() => expect(read()).toBe('known'));
    await act(async () => {
      screen.getByText('retry').click();
    });
    await waitFor(() => expect(read()).toBe('unknown'));
    expect(screen.getByTestId('count').textContent).toBe('0');
    // Try again after that failure: loading while it runs (fetching wins over the held error), then the rows.
    await act(async () => {
      screen.getByText('retry').click();
    });
    await waitFor(() => expect(read()).toBe('loading'));
    await waitFor(() => expect(read()).toBe('known'));
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0);
  });

  it('Try again after an empty page of a longer list reads as loading while it runs (the old answer is still held)', async () => {
    bootFixtureCore({
      rules: [
        reply(containersRoute, answers.ok({ data: { computers: elsewhere, pagination: { totalPages: 3 } } }), { times: 1 }),
        reply(containersRoute, answers.ok({ data: { computers: rows } }, 300)),
      ],
    });
    mount();
    await waitFor(() => expect(read()).toBe('unknown'));
    await act(async () => {
      screen.getByText('retry').click();
    });
    await waitFor(() => expect(read()).toBe('loading'));
    await waitFor(() => expect(read()).toBe('known'));
  });
});
