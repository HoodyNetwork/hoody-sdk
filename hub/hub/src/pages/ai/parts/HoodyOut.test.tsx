// The note "Hoody AI is used up" finds the chat's server by its id: most servers have no name of their own, two may share one, and the
// account's reading calls them otherwise than the list of computers does.
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellComputer } from '../../../shell/context';
import type * as Data from '../data';
import type { Allowance } from '../data';
import { useHoodyOut } from './HoodyOut';

const A = '1122334455667788990aabbc', B = '2122334455667788990affff';
const W = vi.hoisted(() => ({ read: undefined as unknown, asked: [] as boolean[] }));
vi.mock('../data', async (orig) => ({ ...(await orig<typeof Data>()), useAllowance: (on: boolean) => { W.asked.push(on); return { data: W.read }; } }));
afterEach(() => { W.asked = []; });

const computer = (id: string, server?: ShellComputer['server']): ShellComputer => ({ id, name: id, running: true, ...(server ? { server } : {}) });
const LIST = [
  computer('c-a', { name: 'Free server · Falkenstein · 2 vCPU · 4 GB', id: A }),
  computer('c-b', { name: 'Free server · Falkenstein · 2 vCPU · 4 GB', id: B }),
  computer('c-none'),
];
const used = (id: string, pct: number): Allowance['servers'][number] => ({ id, name: 'Server', ok: true, lanes: [{ lane: 'chat', off: false, pct, resets: null }] }) as never;
const Said = ({ id }: { id: string }) => <p>{useHoodyOut(id, true) === null ? 'goes on' : 'used up'}</p>;
const show = (id: string) => render(<ShellDataProvider value={{ realms: [], realmId: 'all', computers: LIST }}><Said id={id} /></ShellDataProvider>);

describe('useHoodyOut', () => {
  it('reads the server of the chat\'s own computer, also where both have no name', () => {
    W.read = { servers: [used(A, 100), used(B, 40)], truncated: false } satisfies Allowance;
    show('c-a');
    expect(screen.getByText('used up')).toBeInTheDocument();
    show('c-b');
    expect(screen.getByText('goes on')).toBeInTheDocument();
  });
  it('asks nothing for a computer whose server is not known', () => {
    W.read = { servers: [used(A, 100)], truncated: false } satisfies Allowance;
    show('c-none');
    expect(screen.getByText('goes on')).toBeInTheDocument();
    expect(W.asked).toEqual([false]);
  });
});
