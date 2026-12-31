// A computer's snapshots stand in its place "Storage & snapshots" (`tab=storage`). The word of the tab they had before
// (`tab=backups`) still opens it, so a saved link works; `?snapshots=1` (Jump to) opens the current computer's.
// Deleting a computer says that its snapshots go too.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { answers, containersRoute, reply } from '@core';
import { pressIn } from './cards.testing';
import { computers } from './fixtures';
import { selOf } from './logic';
import page from './page';
import storage from './parts/inside/storage/strings.en.json';
import strings from './strings.en.json';

const wait = { timeout: 8000 };
const list = () => screen.findByRole('heading', { name: storage.snapshots }, wait);

describe('computers: the address of a computer\'s snapshots', () => {
  it('a link made when they were a tab of their own opens Storage & snapshots', async () => {
    const { router } = await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=backups' });
    expect(await list()).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'storage' }), wait);
  }, 30000);

  it('?snapshots=1 opens the current computer\'s', async () => {
    const { router } = await renderPage(page, { path: '/computers?snapshots=1' });
    await waitFor(() => expect(router.state.location.search).toEqual({ sel: selOf(computers[0]!), tab: 'storage' }), wait);
    expect(await list()).toBeInTheDocument();
  }, 30000);

  it('?snapshots=1 waits for a later page of the list when the first does not hold the current computer', async () => {
    const atlas = computers[0]!;
    const others = Array.from({ length: 100 }, (_, i) => ({ ...atlas, id: (i + 1).toString(16).padStart(24, 'c'), name: `bulk-${i + 1}` }));
    const paged = reply(containersRoute, (r) => {
      const second = Number(r.query.page ?? 1) === 2;
      return answers.ok({ data: { computers: second ? [atlas] : others, pagination: { totalPages: 2, total: 101 } } }, second ? 1000 : 0);
    }, { when: (r) => r.query.include_expired !== 'true' });
    const { router } = await renderPage(page, { path: '/computers?snapshots=1', rules: [paged] });
    await waitFor(() => expect(router.state.location.search).toEqual({ sel: selOf(atlas), tab: 'storage' }), { timeout: 15000 });
  }, 30000);

  it('deleting a computer says its snapshots go too', async () => {
    await renderPage(page, { path: '/computers' });
    await pressIn('borealis', strings['menu.delete']);
    expect(within(await screen.findByRole('alertdialog', {}, wait)).getByText(strings['delete.c1'])).toBeTruthy();
    expect(strings['delete.c1']).toContain('snapshots');
  }, 30000);
});
