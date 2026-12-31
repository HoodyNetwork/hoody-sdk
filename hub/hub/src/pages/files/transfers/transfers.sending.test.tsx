// Vitest: Transfers lists the Files changes on their way (core sendingChanges: any tab). A copy sent
// from another tab is on its way while this tab shows Transfers: it is listed on its computer, and that computer never
// says nothing is moving; one core cannot attribute is said once, on no computer.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { resetFiles } from '../fixtures';
import page from '../page';
import { resetLinksForTest } from '../link/data';
import { rowFor } from './testing';
import xs from './transfers.strings.en.json';

const sending: { attributed: boolean; identity: unknown }[] = [];
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return { ...real, sendingChanges: (...a: Parameters<typeof real.sendingChanges>) => [...sending, ...real.sendingChanges(...a)] };
});
const fill = (s: string, v: Record<string, string> = {}) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const PATH = '/files?a=atlas.00a1&ap=%2Ftmp&tab=transfers';

// eslint-disable-next-line no-restricted-globals -- each test starts on an empty browser store
beforeEach(() => { resetFiles(); resetLinksForTest(); localStorage.clear(); sending.length = 0; });

describe('Transfers: changes on their way', () => {
  it('a copy from another tab is listed on its computer, which then never says nothing is moving', async () => {
    const atlas = (await import('@core')).fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    sending.push({ attributed: true, identity: { kind: 'copy', computer: atlas.id, name: 'atlas', path: '/home/ada/notes.txt', dest: '/tmp/notes.txt' } });
    await renderPage(page, { path: PATH, state: 'linkRunning' });
    // "Copy to tmp on atlas".
    const row = await rowFor('notes.txt', 8000, 'copy');
    expect(within(row).getByText(xs['state.sending'])).toBeInTheDocument();
    await new Promise((r) => { setTimeout(r, 600); });
    // Neither the line for one computer nor the picture's title, which is what an empty page says.
    expect(screen.queryByText(fill(xs.quiet, { computer: 'atlas' }))).toBeNull();
    expect(screen.queryByText(xs['empty.title'])).toBeNull();
  });

  it('an address that names no computer reads the top bar\'s: what runs there is a row, never "Nothing is moving"', async () => {
    await renderPage(page, { path: '/files?tab=transfers', state: 'linkMoving' });
    await waitFor(() => expect(within(screen.getByRole('list', { name: xs.title })).getAllByRole('listitem').length).toBeGreaterThan(0), { timeout: 8000 });
    expect(screen.queryByText(xs['empty.title'])).toBeNull();
  });

  it('a change core cannot attribute is said once, on no computer', async () => {
    sending.push({ attributed: false, identity: null });
    await renderPage(page, { path: PATH, state: 'linkRunning' });
    expect(await screen.findByText(xs['sending.unknown'])).toBeInTheDocument();
    expect(await screen.findByText(fill(xs.quiet, { computer: 'atlas' }))).toBeInTheDocument();
    // Something is on its way, so the page never says as a whole that nothing is.
    expect(screen.getAllByText(xs['sending.unknown'])).toHaveLength(1);
    expect(screen.queryByText(xs['empty.title'])).toBeNull();
  });
});
