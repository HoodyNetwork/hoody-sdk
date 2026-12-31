// The computer something is on, in a side panel: what it says and where it leads for a computer that runs, one that is off, one the
// person can't see, and one on a server whose disk others fill too.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerRoom } from '@core';
import { ShellDataProvider, type ShellComputer } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { quick } from '../quick/ask';
import { ComputerSide, type ComputerSideProps } from './ComputerSide';
import { sideDisk } from './sideDisk';

const GB = 1024 ** 3;
const atlas: ShellComputer = { id: 'a1b2c3d4e5f60718293a4b5c', name: 'atlas', state: 'running', flag: '🇸🇬', server: { name: 'Swift Otter', city: 'Singapore' } };
const cedar: ShellComputer = { id: 'c1b2c3d4e5f60718293a4b5e', name: 'cedar', state: 'stopped', server: { name: 'Bright Lynx' } };
const ALL = ['computers', 'board', 'files'];
const show = (props: Partial<ComputerSideProps> = {}, c: ShellComputer = atlas, { pages = ALL, listed = [atlas, cedar] }: { pages?: string[]; listed?: ShellComputer[] } = {}) => render(
  <PagesProvider pages={pages.map((id) => ({ id, path: `/${id}` })) as never}>
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers: listed, computerId: atlas.id }}><ComputerSide id={c.id} name={c.name} {...props} /></ShellDataProvider>
  </PagesProvider>,
);
const ways = () => screen.queryAllByRole('listitem').map((x) => x.textContent);
const room = (o: Partial<ServerRoom>): ServerRoom => ({ server: 's', computers: [atlas.id], used: 90 * GB, total: 200 * GB, free: 110 * GB, exact: true, sure: true, last: false, level: 'ok', told: 'ok', toldFree: 110 * GB, good: true, open: atlas.id, ...o });

afterEach(() => vi.restoreAllMocks());

describe('the computer in a side panel', () => {
  it('leads to the computer, its storage and four of its places, each a stop of the keyboard', () => {
    show({ disk: { used: 12 * GB, total: 200 * GB } });
    const links = screen.getAllByRole('link');
    expect(links[0]).toHaveTextContent('atlas');
    expect(links.some((x) => x.getAttribute('href')?.includes('tab=storage'))).toBe(true);
    expect(ways()).toEqual(['Terminal', 'Desktop', 'Files', 'Programs']);
    expect(links.every((x) => x.tabIndex === 0)).toBe(true);
  });
  it('leaves out the place the page is itself', () => {
    show({ here: 'files' });
    expect(ways()).toEqual(['Terminal', 'Desktop', 'Programs', 'Settings']);
  });
  it('one that is off can be started, and has nothing open to go to', () => {
    vi.spyOn(quick, 'has').mockReturnValue(true);
    const ask = vi.spyOn(quick, 'ask').mockImplementation(() => undefined as never);
    show({}, cedar);
    expect(ways()).toEqual(['Start', 'Settings']);
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(ask).toHaveBeenCalledWith('start', [cedar.id]);
  });
  it('one that is not listed is its name alone, without a way that would lead nowhere', () => {
    show({}, atlas, { listed: [cedar] });
    expect(screen.getByText('atlas')).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(screen.queryAllByRole('button')).toEqual([]);
  });
  it('one the list does not reach has the state the page read and the link to its page; one that is gone has neither', () => {
    show({ state: 'running' }, atlas, { listed: [cedar] });
    expect(screen.getByRole('link')).toHaveTextContent(/atlas.*Running/);
    expect(ways()).toEqual([]);
    show({ state: 'running' }, cedar, { listed: [{ ...cedar, lifecycle: 'gone' }] });
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
  it('without the pages of computers, the board and files there is no way there', () => {
    show({ disk: { used: 12 * GB, total: 200 * GB } }, atlas, { pages: [] });
    expect(screen.queryAllByRole('link').filter((x) => /\/(board|files)/.test(x.getAttribute('href') ?? ''))).toEqual([]);
  });
  it('keeps the place of the disk while it is read, and says none of a folder that is not on it', () => {
    show({ disk: 'reading' });
    expect(screen.getByText('Reading')).toBeInTheDocument();
    show({ noDisk: true }, cedar);
    expect(screen.getAllByText('Disk')).toHaveLength(1);
  });
  it('says when the disk is almost full, with the way to free up space', () => {
    show({ disk: { used: 195 * GB, total: 200 * GB } });
    expect(screen.getByText('Almost full')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Free up space' })).toBeInTheDocument();
  });
});

describe('sideDisk', () => {
  const own = { used: 12 * GB, total: 200 * GB };
  it('what others on the server use is not free', () => {
    expect(sideDisk(own, room({}))).toMatchObject({ free: 110 * GB, own: 12 * GB, others: 78 * GB, sure: true });
  });
  it('says nothing without a figure that is whole and new', () => {
    expect(sideDisk(null, undefined)).toBeNull();
    expect(sideDisk(undefined, room({ exact: false, sure: false }))).toBeNull();
    expect(sideDisk(undefined, room({ old: 1 }))).toBeNull();
    expect(sideDisk({ used: 5 * GB, total: 0 }, undefined)).toBeNull();
  });
  it('is the most that can be left where a neighbour was not read', () => {
    expect(sideDisk(own, room({ exact: false, sure: false, used: 12 * GB }))).toMatchObject({ free: 188 * GB, others: undefined, sure: false });
  });
  it('without any figure of the server, what this computer leaves is the most that can be left', () => {
    expect(sideDisk(own, undefined)).toMatchObject({ free: 188 * GB, sure: false });
  });
});
