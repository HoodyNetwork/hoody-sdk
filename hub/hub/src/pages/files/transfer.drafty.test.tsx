// The Copy / Move dialogs (one item and several) show From as a place line (kit PlaceLine) and To as a choice (places/WherePick),
// the one-item dialog's refusal as one table-size warn Band, and a folder copy's link caveats behind a Disclosure while
// what it leaves out stays in view (it decides whether to press Copy).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { LONG_DIR } from './deep.fixtures';
import { addOdd, addPath, resetFiles } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import ts from './Transfer.strings.en.json';

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const enc = encodeURIComponent;
const two = (ap: string, bp: string, state?: string) => ({ path: `/files?a=atlas.00a1&ap=${enc(ap)}&b=atlas.00a1&bp=${enc(bp)}`, ...(state ? { state } : {}) });
const paneA = () => screen.findByRole('region', { name: strings['pane.a'] });
const table = async () => within(await paneA()).findByRole('table', { name: fill(strings['table.label'], { name: 'atlas' }) });
const row = async (name: RegExp) => within(await table()).findByRole('row', { name });
async function copyOf(name: RegExp) {
  await userEvent.click(within(await row(name)).getByRole('button', { name: /actions|more/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: /^Copy to / }));
  return screen.findByRole('dialog');
}
/** What one place line (kit PlaceLine) says: its label, the computer, the whole path (its drawn pieces are the same path once more). */
const end = (d: HTMLElement, name: string) => {
  const copy = within(d).getByRole('group', { name }).cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove());
  return copy.textContent;
};

beforeAll(async () => {
  await import('./view');
}, 120_000);
beforeEach(() => resetFiles());

describe('copy / move dialogs', () => {
  it('one item: From is a place line, To its folder as a choice, each with the whole path', async () => {
    await renderPage(page, two('/home/ada', '/tmp'));
    const d = await copyOf(/notes\.txt/);
    await within(d).findByTitle('/tmp/notes.txt');
    expect(end(d, ts.from)).toBe(`${ts.from} atlas /home/ada/notes.txt`);
    const to = within(within(d).getByRole('group', { name: ts.to }));
    expect(to.getByRole('button')).toHaveTextContent('/tmp');
    expect(to.getByTitle('/tmp/notes.txt')).toBeInTheDocument();
  });

  it('several items: the same, and To is the folder alone', async () => {
    await renderPage(page, two('/home/ada', '/tmp'));
    for (const n of [/notes\.txt/, /report\.pdf/]) await userEvent.click(within(await row(n)).getByRole('checkbox'));
    await userEvent.click(within(await paneA()).getByRole('button', { name: /^Copy to / }));
    const d = await screen.findByRole('dialog');
    expect(end(d, ts.from)).toBe(`${ts.from} atlas /home/ada`);
    expect(within(within(d).getByRole('group', { name: ts.to })).getByRole('button')).toHaveTextContent('/tmp');
  });

  it('a refusal is one warn Band of table size, and the press stays off', async () => {
    addPath(LONG_DIR);
    await renderPage(page, two('/home/ada', LONG_DIR));
    const d = await copyOf(/projects/);
    const refusal = await within(d).findByText(fill(ts['walk.deep'], { name: 'projects' }));
    expect(refusal.closest('[role="alert"]')).not.toBeNull();
    expect(within(d).getByRole('button', { name: ts['copy.primary'] })).toBeDisabled();
  });

  it('why links stay links sits behind a closed Disclosure; that the copy cannot be checked and what it leaves out stay in view', async () => {
    addOdd('/home/ada/projects/site', ['out=>[external]'], ['run.pipe']);
    await renderPage(page, two('/home/ada', '/tmp'));
    const d = await copyOf(/projects/);
    const more = await within(d).findByRole('button', { name: ts['walk.linksMore'] });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(within(d).getByText(ts['walk.left'])).toBeVisible();
    expect(within(d).getByText(ts['walk.opaque'])).toBeVisible();
    expect(within(d).getByText(ts['walk.links'])).not.toBeVisible();
    await userEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(within(d).getByText(ts['walk.links'])).toBeVisible();
  });

  it('a folder copy: its plan sits as body text under the title with the caveat beside it; what it leaves out is a "Left out" section listing each path', async () => {
    addOdd('/home/ada/projects/site', ['out=>[external]'], ['run.pipe']);
    await renderPage(page, two('/home/ada', '/tmp'));
    const d = await copyOf(/projects/);
    expect(await within(d).findByText(ts['walk.opaque'])).toBeInTheDocument();
    expect(within(d).getByText(fill(ts['walk.planUnchecked'], { name: 'projects', count: '5' }))).toBeInTheDocument();
    expect(within(d).queryByRole('group', { name: ts['plate.copy'] })).toBeNull();
    const left = within(d).getByRole('region', { name: ts['left.title'] });
    expect(within(left).getByText(ts['walk.left'])).toBeInTheDocument();
    const paths = within(within(left).getByRole('list', { name: ts['left.title'] })).getAllByRole('listitem');
    expect(paths.map((li) => li.textContent)).toEqual([expect.stringMatching(/run\.pipe$/)]);
    // No loose status lines: every sentence sits in a kit part (Dialog body, RowNote, section, Band, Disclosure, Facts).
    expect(d.querySelectorAll('p[class*="note"]')).toHaveLength(0);
  });

  it('a taken name: the new name is the dialog\'s consequence (its description), not a loose line', async () => {
    await renderPage(page, two('/home/ada', '/home/ada/projects'));
    const first = await copyOf(/notes\.txt/);
    await userEvent.click(await within(first).findByRole('button', { name: ts['copy.primary'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const d = await copyOf(/notes\.txt/);
    const words = fill(ts['copy.taken'], { name: 'notes.txt', folder: '/home/ada/projects', newName: 'notes-1.txt' });
    await within(d).findByText(words);
    expect(d).toHaveAccessibleDescription(expect.stringContaining(words));
  });
});
