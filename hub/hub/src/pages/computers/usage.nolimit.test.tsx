// Show usage on a computer with no disk size of its own (on a dedicated server): the API answers the use and a total of 0.
// Its server's disk is the limit then, so the Disk figure is the part of it in use, never "0 GB of 0 GB" and never "no
// limit". A use of 0 with a total of 0 is what the API writes when it could not measure: no disk figure is made up.
import { describe, expect, it } from 'vitest';
import { answers, containersRoute, reply } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { storageStrings as storage } from '../files/links';

const GB = 1024 ** 3;
const T = { timeout: 8000 };
const ATLAS = 'atlas.00a1';
const stats = (root: { usage: number; total: number }) =>
  reply(routes.stats, () => answers.ok({ data: { started_at: '2026-10-01T00:00:00Z', processes: 118, cpu: { usage_percent: 1, current_usage_percent: 1 }, memory: { usage: GB, total: 64 * GB }, disk: { root } } }));
/** The list as a dedicated server's computers come in it: cores and memory named, no disk size. */
const unsizedRows = computers.map((c) => (c.server ? { ...c, server: { ...c.server, specs: { cpu_cores: 24, ram_gb: 64 } } } : c));
const unsized = reply(containersRoute, () => answers.ok({ data: { computers: unsizedRows, pagination: { page: 1, limit: 100, total: unsizedRows.length, totalPages: 1 } } }));

async function plate(root: { usage: number; total: number }, plan: 'named' | 'none' = 'named'): Promise<HTMLElement> {
  await renderPage(page, { path: `/computers?sel=${ATLAS}`, rules: [stats(root), ...(plan === 'none' ? [unsized] : [])] });
  const section = (await screen.findByRole('heading', { name: strings['ov.status'] }, T)).closest('#status[role="group"]') as HTMLElement;
  await userEvent.click(within(section).getByRole('switch', { name: strings['usage.show'] }));
  await waitFor(() => expect(within(section).getAllByRole('meter').length).toBeGreaterThan(0), T);
  return section;
}

describe('Show usage without a disk size', () => {
  it('on a dedicated server the figure is what is used of the server\'s disk', async () => {
    const section = await plate({ usage: 46_256_128, total: 0 }, 'none');
    expect(section.textContent).toContain(strings['usage.ofServer'].replace('{{used}}', '44\u00a0MB'));
    expect(section.textContent).not.toMatch(/\b0\s*GB of 0\s*GB/);
    // The Storage tab reads the same answer.
    await userEvent.click(screen.getByRole('tab', { name: strings['tab.storage'] }));
    expect(await screen.findByText(storage['glance.disk.ofServer'].replace('{{used}}', '44 MB'), undefined, T)).toBeInTheDocument();
  }, 40000);

  it('with a size named by the plan the use stands beside it, without a share', async () => {
    const section = await plate({ usage: 46_256_128, total: 0 });
    expect(section.textContent).toContain('44\u00a0MB');
    expect(section.textContent).not.toMatch(/\b0\s*GB of 0\s*GB/);
    expect(section.textContent).not.toMatch(/—\s*0 GB/);
  }, 40000);

  it('0 of 0 is not a reading: no number is shown for it', async () => {
    const section = await plate({ usage: 0, total: 0 }, 'none');
    expect(section.textContent).not.toMatch(/\b0\s*GB of 0\s*GB/);
    expect(section.textContent).not.toContain(strings['usage.ofServer'].replace('{{used}} ', ''));
    await userEvent.click(screen.getByRole('tab', { name: strings['tab.storage'] }));
    expect(await screen.findByText(storage['glance.disk'], undefined, T)).toBeInTheDocument();
    expect(screen.queryByText(/of the server's disk/)).toBeNull();
  }, 40000);

  it('with a size the figure stays used of total, with its meter', async () => {
    const section = await plate({ usage: 10 * GB, total: 40 * GB });
    expect(section.textContent).toContain('10\u00a0GB of 40\u00a0GB');
    expect(within(section).getByRole('meter', { name: strings['usage.disk'].replace('{{pct}}', '25') })).toBeInTheDocument();
  }, 40000);
});
