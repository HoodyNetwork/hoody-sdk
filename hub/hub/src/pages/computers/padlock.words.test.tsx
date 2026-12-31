// Vitest: the padlock describes the setting, never safety. A computer whose scope says rules exist
// reads "Has access rules", never Private or Locked, since the list cannot prove who the rules let in; its popover
// opens the access drawer when this session may see access rules, and offers no such button otherwise.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { interpolate } from '@kit';
import { computers } from './fixtures';
import { access } from './logic';
import page from './page';
import strings from './strings.en.json';
import accessStrings from './parts/AccessDrawer.strings.en.json';
import { permissionsTesting } from './permissions.testing';

const { landedOnPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

const ruled = computers.find((c) => access(c).state === 'set');
if (!ruled) throw new Error('fixture computer with access rules');
const lockOf = (state: string) => screen.findByRole('button', { name: interpolate(strings['access.aria'], { name: ruled.name, state }) }, { timeout: 8000 });

describe('computers: the padlock says what is set, never Private or Locked', () => {
  it('the words never claim privacy', () => {
    const words = Object.entries(strings).filter(([k]) => /^(access\.set|access\.short\.set|filter\.access\.set)/.test(k)).map(([, v]) => v);
    expect(words.length).toBeGreaterThan(0);
    for (const w of words) expect(w).not.toMatch(/\b(Private|Locked|Only people you allow)\b/);
  });

  it('a row with rules reads "Has access rules", and its popover lands on the Permissions tab', async () => {
    await renderPage(page, { path: '/computers' });
    const lock = await lockOf(strings['access.set']);
    // The screen has the sign alone beside the name; its name and its popover say the words.
    const row = lock.closest('[data-row-id]') as HTMLElement;
    expect(row).toHaveTextContent(ruled.name);
    expect(row).not.toHaveTextContent(/Private|Locked/);
    await userEvent.click(lock);
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] });
    await userEvent.click(within(pop).getByRole('button', { name: strings['access.view'] }));
    await landedOnPermissions(strings, accessStrings['perm.who.title']);
  }, 40000);

  it('the Permissions tab follows the list: a row that leaves the list takes its rules off the page', async () => {
    const r = await renderPage(page, { path: '/computers' });
    await userEvent.click(await lockOf(strings['access.set']));
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] });
    await userEvent.click(within(pop).getByRole('button', { name: strings['access.view'] }));
    await landedOnPermissions(strings, accessStrings['perm.who.title']);
    // The page's list is its first page and the walk through all of them: the row leaves every list that holds it.
    const isRow = (x: unknown) => { const c = x as { id?: string; name?: string } | null; return c?.id === ruled.id && c.name === ruled.name; };
    const without = (d: unknown): unknown => (Array.isArray(d) ? d.filter((x) => !isRow(x)).map(without)
      : d !== null && typeof d === 'object' && Object.getPrototypeOf(d) === Object.prototype ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, without(v)])) : d);
    const held = r.queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(without(q.state.data)) !== JSON.stringify(q.state.data));
    expect(held.length).toBeGreaterThan(0);
    act(() => { for (const q of held) r.queryClient.setQueryData(q.queryKey, without); });
    await waitFor(() => expect(screen.queryAllByText(accessStrings['perm.who.title'])).toHaveLength(0), { timeout: 8000 });
    expect(screen.queryByRole('radiogroup', { name: accessStrings['acc.choice'] })).toBeNull();
  }, 40000);

  it('a session that may not see access rules gets no button to open them', async () => {
    await renderPage(page, { path: '/computers', state: 'limited' });
    await userEvent.click(await lockOf(strings['access.set']));
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] });
    expect(within(pop).queryByRole('button', { name: strings['access.view'] })).toBeNull();
  }, 40000);
});
