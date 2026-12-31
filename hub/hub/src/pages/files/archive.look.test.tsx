// Vitest: Look inside's frame. Its one main way, Extract here, is the foot's only button beside Close; while Extract is
// off the foot's line says why (and the button is described by it). Download (a new tab) is a quiet header action. What
// is inside, its files and their size, is the header's second line once listed, after where the archive is.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFiles } from './fixtures';
import page from './page';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import a from './Archive.strings.en.json';

const ADA = '/files?a=atlas.00a1&ap=%2Fhome%2Fada';
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

async function look(state: string): Promise<HTMLElement> {
  await renderPage(page, { path: ADA, state });
  const pane = await screen.findByRole('region', { name: strings['pane.a'] });
  const table = await within(pane).findByRole('table', { name: fill(strings['table.label'], { name: 'atlas' }) });
  const r = await within(table).findByRole('row', { name: /site\.zip/ });
  await userEvent.click(within(r).getByRole('button', { name: /actions|more/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: `${a['action.look']}…` }, { timeout: 15_000 }));
  return screen.findByRole('dialog', { name: fill(a['look.title'], { name: 'site.zip' }) });
}
const footOf = (d: HTMLElement): HTMLElement => {
  const f = d.querySelector('footer');
  if (!f) throw new Error('no drawer foot');
  return f;
};

let opened: string[] = [];
beforeAll(async () => {
  resetFiles();
  await renderPage(page, { path: ADA, state: 'archive' });
  await screen.findByRole('region', { name: strings['pane.a'] }, { timeout: 120_000 });
  cleanup();
}, 150_000);
beforeEach(() => {
  resetFiles();
  opened = [];
  vi.spyOn(window, 'open').mockImplementation((u?: string | URL, target?: string) => {
    opened.push(`${String(u)} ${target}`);
    return null;
  });
});
afterEach(() => vi.restoreAllMocks());

describe('Look inside: Close and Extract here in the foot, Download in the header, what is inside on the header line', () => {
  it('the foot holds Close and Extract here only; Download is a header action that opens the archive in a new tab', async () => {
    const d = await look('archive');
    const foot = footOf(d);
    await waitFor(() => expect(within(foot).getByRole('button', { name: a['action.extract'] })).toBeEnabled());
    expect(within(foot).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual([a['extract.close'], a['action.extract']]);
    expect(foot.querySelector('[data-drawer-reason]')).toBeNull();
    const head = d.querySelector('header');
    expect(head).not.toBeNull();
    const download = within(head!).getByRole('button', { name: strings['action.download'] });
    await userEvent.click(download);
    expect(opened[0]).toMatch(/\/api\/v1\/files\/home\/ada\/site\.zip\?download=1 _blank$/);
  }, 30_000);

  it('the header line says where it is, then its files and their size, once listed; the body no longer repeats it', async () => {
    const d = await look('archive');
    const list = await within(d).findByRole('list', { name: fill(a['look.list'], { name: 'site.zip' }) });
    const head = d.querySelector('header')!;
    const line = head.textContent ?? '';
    // The same count the list shows: its entries that are files (folders, links and special files are not).
    expect(line).toMatch(/^Inside site\.zip/);
    expect(line).toMatch(/ada · \d+ files? · /);
    const count = Number(/ada · (\d+) files?/.exec(line)?.[1]);
    const files = within(list).getAllByRole('listitem').filter((li) => !/Folder|Link, not extracted|Not a regular file/.test(li.textContent ?? ''));
    expect(count).toBe(files.length);
    expect(within(d.querySelector('[data-drawer-body]')!).queryByText(/ \d+ files? · /)).toBeNull();
  }, 30_000);

  it('extract off on the computer: the foot says why, Extract here is off and described by it', async () => {
    const d = await look('archiveOff');
    const foot = footOf(d);
    const off = interpolate(a['extract.off'], { name: 'atlas' });
    await waitFor(() => expect(foot.querySelector('[data-drawer-reason]')?.textContent).toBe(off));
    const extract = within(foot).getByRole('button', { name: a['action.extract'] });
    expect(extract).toHaveAttribute('aria-disabled', 'true');
    expect(extract).toHaveAccessibleDescription(new RegExp(off));
    // Said in the foot only: the body holds no second line of it.
    expect(within(d.querySelector<HTMLElement>('[data-drawer-body]')!).queryByText(off)).toBeNull();
  }, 30_000);
});
