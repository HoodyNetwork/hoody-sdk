// The tab that lists a computer's snapshots is called Snapshots, the word its sections already use. Its address keeps the
// old word (`tab=backups`), so a saved link still opens it; `?snapshots=1` (Jump to) opens the current computer's.
// Deleting a computer says that its snapshots go too.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, containersRoute, reply } from '@core';
import { computers } from './fixtures';
import { selOf } from './logic';
import page from './page';
import strings from './strings.en.json';

const wait = { timeout: 8000 };
const tab = () => screen.findByRole('tab', { name: strings['tab.backups'] }, wait);

describe('computers: the Snapshots tab', () => {
  it('is called Snapshots, and a link made when it was Backups opens it', async () => {
    expect(strings['tab.backups']).toBe('Snapshots');
    await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=backups' });
    expect(await tab()).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: 'Backups' })).toBeNull();
  }, 30000);

  it('?snapshots=1 opens the current computer\'s tab', async () => {
    const { router } = await renderPage(page, { path: '/computers?snapshots=1' });
    await waitFor(() => expect(router.state.location.search).toEqual({ sel: selOf(computers[0]!), tab: 'backups' }), wait);
    expect(await tab()).toHaveAttribute('aria-selected', 'true');
  }, 30000);

  it('?snapshots=1 waits for a later page of the list when the first does not hold the current computer', async () => {
    const atlas = computers[0]!;
    const others = Array.from({ length: 100 }, (_, i) => ({ ...atlas, id: (i + 1).toString(16).padStart(24, 'c'), name: `bulk-${i + 1}` }));
    const paged = reply(containersRoute, (r) => {
      const second = Number(r.query.page ?? 1) === 2;
      return answers.ok({ data: { computers: second ? [atlas] : others, pagination: { totalPages: 2, total: 101 } } }, second ? 1000 : 0);
    }, { when: (r) => r.query.include_expired !== 'true' });
    const { router } = await renderPage(page, { path: '/computers?snapshots=1', rules: [paged] });
    await waitFor(() => expect(router.state.location.search).toEqual({ sel: selOf(atlas), tab: 'backups' }), { timeout: 15000 });
  }, 30000);

  it('deleting a computer says its snapshots go too', async () => {
    await renderPage(page, { path: '/computers' });
    const row = await waitFor(() => {
      const r = screen.queryAllByRole('row').find((x) => within(x).queryByText('borealis', { selector: 'h3, strong' }));
      if (!r) throw new Error('borealis row');
      return r;
    }, wait);
    await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['menu.delete']) }, wait));
    expect(within(await screen.findByRole('alertdialog', {}, wait)).getByText('All files, programs and snapshots are removed')).toBeTruthy();
  }, 30000);
});
