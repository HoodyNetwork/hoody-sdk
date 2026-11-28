// New realm on fixtures: a computer whose stored realm list the API cannot read (409 REALM_IDS_UNREADABLE on every
// write that names the set read before). The results offer one action, Replace its realm list, behind a question that
// names the computer and what its list becomes; confirmed, the whole set is sent once WITHOUT expected_realm_ids and
// the usual read-back settles it; cancelled, nothing is sent. A set that only changed in between (412) never offers it.
import { beforeEach, describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { markUnreadable, moveBeforePut, realmSends, resetRealmsWorld } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const T = 8000;
const [ATLAS, BOREALIS] = fixtureWorld.computers;
if (!ATLAS || !BOREALIS) throw new Error('fixture computers');
const puts = (id: string) => realmSends.filter((s) => s.method === 'PUT' && s.path.includes(`/computers/${id}`)).map((s) => s.body as { realm_ids: string[]; expected_realm_ids?: string[] });
const say = (key: keyof typeof strings, v: Record<string, string>) => Object.entries(v).reduce((s, [k, x]) => s.replaceAll(`{{${k}}}`, x), strings[key]);
const repair = () => screen.queryByRole('button', { name: strings['repair.action'] });

async function made(name: string, computer: string) {
  const field = await screen.findByLabelText(strings['name.label'], undefined, { timeout: T });
  await waitFor(() => expect(screen.getByRole('button', { name: strings.next })).toBeEnabled(), { timeout: T });
  await userEvent.type(field, name);
  await userEvent.click(screen.getByRole('button', { name: strings.next }));
  const row = await waitFor(() => {
    const r = screen.getByText(computer).closest<HTMLElement>('[data-row-id]');
    expect(r, computer).not.toBeNull();
    return r as HTMLElement;
  }, { timeout: T });
  await userEvent.click(within(row).getByRole('checkbox'));
  await userEvent.click(screen.getByRole('button', { name: strings.next }));
  await userEvent.click(await screen.findByRole('button', { name: strings.create }));
}

beforeEach(() => resetRealmsWorld());

describe('realms: a computer whose stored realm list cannot be read', () => {
  it('the refusal has its own label and one action; its question names the computer and the realm; confirmed, the whole set goes out once without expected_realm_ids and the computer is added', async () => {
    markUnreadable(ATLAS.id);
    const { router } = await renderPage(page, { path: '/realms/new' });
    await made('Studio', ATLAS.name);
    // In the computer's row, and as the label of the note that explains it.
    expect((await screen.findAllByText(strings['item.unreadable'], undefined, { timeout: T })).length).toBeGreaterThan(0);
    expect(puts(ATLAS.id)).toHaveLength(1);
    expect(puts(ATLAS.id)[0]).toHaveProperty('expected_realm_ids');
    await userEvent.click(await screen.findByRole('button', { name: strings['repair.action'] }, { timeout: T }));
    const ask = await screen.findByRole('alertdialog', { name: strings['repair.title'] });
    expect(within(ask).getByText(say('repair.body', { names: ATLAS.name, realm: 'Studio' }))).toBeInTheDocument();
    expect(puts(ATLAS.id)).toHaveLength(1);
    await userEvent.click(within(ask).getByRole('button', { name: strings['repair.go'] }));
    await waitFor(() => expect(puts(ATLAS.id)).toHaveLength(2), { timeout: T });
    const sent = puts(ATLAS.id)[1]!;
    expect(sent).not.toHaveProperty('expected_realm_ids');
    expect(sent.realm_ids).toEqual(puts(ATLAS.id)[0]!.realm_ids);
    // The usual read-back proves it: the run is made in full and goes on to the new realm's Computers.
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers'), { timeout: T });
    expect(puts(ATLAS.id)).toHaveLength(2);
  }, 40000);

  it('the question cancelled sends nothing, and the action stays', async () => {
    markUnreadable(ATLAS.id);
    await renderPage(page, { path: '/realms/new' });
    await made('Studio', ATLAS.name);
    await userEvent.click(await screen.findByRole('button', { name: strings['repair.action'] }, { timeout: T }));
    const ask = await screen.findByRole('alertdialog', { name: strings['repair.title'] });
    await userEvent.click(within(ask).getByRole('button', { name: /^cancel$/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: strings['repair.title'] })).toBeNull());
    await new Promise((r) => setTimeout(r, 300));
    expect(puts(ATLAS.id)).toHaveLength(1);
    expect(repair()).not.toBeNull();
  }, 40000);

  it('a set that changed between the read and the write (412) never offers it', async () => {
    moveBeforePut(BOREALIS.id, [...BOREALIS.realm_ids, 'f'.repeat(24)]);
    await renderPage(page, { path: '/realms/new' });
    await made('Studio', BOREALIS.name);
    // In the computer's row, and as the label of the note that explains it.
    expect((await screen.findAllByText(strings['item.changed'], undefined, { timeout: T })).length).toBeGreaterThan(0);
    expect(puts(BOREALIS.id)).toHaveLength(1);
    expect(repair()).toBeNull();
    expect(screen.queryByText(strings['item.unreadable'])).toBeNull();
  }, 40000);
});
