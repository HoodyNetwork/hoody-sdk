// One server, one size: its hover card, its page, its column on Computers and its card on Plans say the same processor, memory and
// disk, for every sample server: two of a plan, a whole machine and the free one.
// drawn: each of the four places words the size itself, so only the drawn words show that they agree
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { fixtureWorld, keepRoom, useRoomWatch, type RoomRow, type ServerFacts } from '@core';
import { useServerDisk, useServerWords } from '@kit/thing/serverThing';
import { pageReady } from '@shell/preload';
import billing from '../pages/billing/page';
import { ServerCards, type FindCard } from '../pages/billing/parts/have/ServerCard';
import computers from '../pages/computers/page';
import plate from '../pages/computers/parts/inside/all/strings.en.json';

const LONG = { timeout: 20_000 };
const id = (name: string) => fixtureWorld.servers.find((v) => v.display_name === name)?.id ?? '5e0000000000000000000021';
const SERVERS = [
  { name: 'Swift Otter', kind: 'dedicated', cores: '16 dedicated cores', ram: '64 GB', disk: '1 TB', gb: 1000, on: 'atlas' },
  { name: 'Bright Lynx', kind: 'paid', cores: '3 vCPU', ram: '6 GB', disk: '75 GB', gb: 75, on: 'borealis' },
  { name: 'Calm Falcon', kind: 'paid', cores: '3 vCPU', ram: '6 GB', disk: '75 GB', gb: 75, on: 'cedar' },
  { name: 'Vivid Hawk', kind: 'free', cores: '4 vCPU', ram: '8 GB', disk: '160 GB', gb: 160, on: 'fjord' },
] as const;
const plain = (x: string | null | undefined) => (x ?? '').replace(/\s+/g, ' ');

/** The lines of the hover card. The computer's row is wrong on purpose: what the list of servers says counts. */
const card = (s: (typeof SERVERS)[number]) => {
  const row: ServerFacts = { id: id(s.name), kind: s.kind, cpu: 1, ram: 2, disk: 37 };
  const { result } = renderHook(() => { const w = useServerWords()(row, s.name); return { size: w.size?.value, disk: useServerDisk(row, w.disk)?.value }; });
  return { size: plain(result.current.size), disk: plain(result.current.disk) };
};

beforeAll(async () => { for (const p of [computers, billing]) await pageReady(p); }, 600_000);
afterEach(cleanup);

describe('one server, one size', () => {
  it('its column on Computers and its hover card', async () => {
    await renderPage(computers, { state: 'world', path: '/computers' });
    for (const s of SERVERS) {
      const head = (await screen.findByRole('region', { name: s.name }, LONG)).querySelector('header')!;
      const line = (label: string) => plain(within(head).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent);
      await waitFor(() => expect([s.name, line(plate['plate.cpu']), line(plate['plate.ram']), line(plate['plate.disk'])]).toEqual([s.name, s.cores, s.ram, s.disk]), LONG);
      await waitFor(() => expect({ name: s.name, ...card(s) }).toEqual({ name: s.name, size: `${s.cores} · ${s.ram}${s.kind === 'dedicated' ? ' · 1 Gbit/s' : ''}`, disk: s.disk }), LONG);
      // Only a whole machine has a speed of its own.
      expect(plain(head.textContent).includes('1 Gbit/s'), s.name).toBe(s.kind === 'dedicated');
    }
  });

  it.each(SERVERS)('the page of $name', async (s) => {
    await renderPage(computers, { state: 'world', path: `/computers/servers?server=${id(s.name)}` });
    const page = await screen.findByRole('dialog', { name: s.name }, LONG);
    await waitFor(() => { for (const x of [s.cores, s.ram, s.disk]) expect(plain(page.textContent)).toContain(x); }, LONG);
  });

  it('its card on Plans', async () => {
    function Rows() {
      const [find, setFind] = useState<FindCard>();
      const [on] = useState(() => (f: FindCard) => setFind(() => f));
      return <><ServerCards on={on} />{SERVERS.map((s) => <section key={s.name} aria-label={s.name}>{find?.([fixtureWorld.computers.find((c) => c.name === s.on)!.id])?.card(() => undefined)}</section>)}</>;
    }
    await renderPage({ ...billing, load: async () => ({ default: Rows }) } as typeof billing, { state: 'world', path: '/billing' });
    for (const s of SERVERS) {
      // A whole machine's cores are "16 cores" there: the card names it "Bare metal" above.
      const cores = s.cores.replace(' dedicated', '');
      await waitFor(() => expect(plain(screen.getByRole('region', { name: s.name }).textContent)).toContain(`${cores} · ${s.ram} RAM · ${s.disk} storage`), LONG);
    }
  });
});

describe('how full it is', () => {
  const s = SERVERS[1], rows: RoomRow[] = [{ id: 'c1', server_id: id(s.name), project_id: 'p1', status: 'running' }];
  const read = (used: number, total: number) => act(() => { keepRoom([{ id: 'c1', disk: { root: { usage: used, total } } }]); });
  it.each([
    ['read in steps of 1000', 12 * 1024 ** 3, 75e9, 'At least 12 GB of 75 GB used'],
    ['read in steps of 1024', 12 * 1024 ** 3, 75 * 1024 ** 3, 'At least 12 GB of 75 GB used'],
    ['a disk of another size is not the one that was sold', 4 * 1024 ** 3, 40e9, '75 GB'],
  ])('%s', (_, used, total, want) => {
    const watch = renderHook(() => useRoomWatch(rows, 'a'));
    read(used, total);
    const { result } = renderHook(() => useServerDisk({ id: id(s.name), kind: s.kind }, { label: 'Disk', value: s.disk, gb: s.gb })?.value);
    expect(plain(result.current)).toBe(want);
    watch.unmount();
  });

  it('while the size is not known, a whole machine does not say the disk of one of its computers as its own', () => {
    const watch = renderHook(() => useRoomWatch(rows, 'a'));
    read(9 * 1024 ** 3, 37 * 1024 ** 3);
    const says = (kind: ServerFacts['kind']) => renderHook(() => useServerDisk({ id: id(s.name), kind }, undefined)?.value).result.current;
    expect(says('dedicated')).toBeUndefined();
    expect(plain(says('paid'))).toBe('At least 9 GB of 37 GB used');
    watch.unmount();
  });
});
