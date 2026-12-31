// Vitest: Share with another computer knows the computer's connected storage at any mount path it reports, not only
// the standard mount roots. atlas reports Photos at /srv/media (fixtures.ts MOUNTS). The menu makes no read of its own:
// once the storages are known (here the delete planner read them), the media folder's Share entry is off with why,
// while a folder on the computer's own disk keeps it.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFiles } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import ss from './shares/strings.en.json';

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const FIRST = { timeout: 30_000 } as const;
const SRV = `/files?a=atlas.00a1&ap=${encodeURIComponent('/srv')}`;
const table = async () => within(await screen.findByRole('region', { name: strings['pane.a'] }, FIRST)).findByRole('table', { name: fill(strings['table.label'], { name: 'atlas' }) }, FIRST);
async function shareItem(name: RegExp): Promise<HTMLElement> {
  const r = await within(await table()).findByRole('row', { name });
  await userEvent.click(within(r).getByRole('button', { name: /actions|more/i }));
  return screen.findByRole('menuitem', { name: new RegExp(ss['act.shareRow']) });
}
const off = (el: HTMLElement) => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled');

beforeAll(async () => {
  await import('./view');
}, 120_000);
beforeEach(() => resetFiles());

describe('Share entry and connected storage', () => {
  it('a folder at a reported mount path is off; a folder on the computer\'s own disk is not', async () => {
    await renderPage(page, { path: SRV });
    // The delete planner reads the storages; Cancel sends nothing.
    const r = await within(await table()).findByRole('row', { name: /\bapp\b/ });
    await userEvent.click(within(r).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['action.delete']}`) }));
    await screen.findByRole('alertdialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(async () => expect(off(await shareItem(/\bmedia\b/))).toBe(true), { timeout: 15_000 });
    await userEvent.keyboard('{Escape}');
    expect(off(await shareItem(/\bapp\b/))).toBe(false);
  }, 60_000);
});
