// Get a computer in All realms with exactly one realm: the Realms list is offered, so the new computer can be put in
// that realm from the form.
import { definePage } from '@kit';
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { CreateDrawer } from './parts/CreateDrawer';
import { REALMS, toPlace } from './create.testkit';
import { projects } from './fixtures';
import strings from './strings.en.json';
import type { Realm, Server } from './types';

const servers: Server[] = [{ id: 's1', name: 'paris-1', place: 'Paris, France', cc: 'FR', cpu: 4, ram: 8, disk: 80, free: false, days: null, status: 'active', cap: null }];
const one: Realm[] = [{ id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Solo', color: 'teal', named: true, computers: 0 }];

async function mount(realms: Realm[]) {
  const Harness = () => <CreateDrawer isOpen servers={servers} serversError={false} projects={projects} realms={realms} onClose={() => {}} onDone={() => {}} />;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers', realm: 'all' });
  const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 30000 });
  await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
  return d;
}

describe('Get a computer: the Realms list in All realms', () => {
  it('one realm: the list shows it and it can be ticked', async () => {
    const d = await mount(one);
    await toPlace(d, REALMS);
    const list = await within(d).findByRole('group', { name: strings['create.realms'] });
    const box = within(list).getByRole('checkbox', { name: /Solo/ });
    await userEvent.click(box);
    expect(box).toBeChecked();
  }, 60000);

  // One number alone reads as if the other realms were empty.
  it('each realm shows its count of computers once every realm has one, else none does', async () => {
    const two = (count: number | null): Realm[] => [{ ...one[0]!, computers: 3 }, { ...one[0]!, id: 'b'.repeat(24), name: 'Duo', computers: count }];
    const known = await mount(two(1));
    await toPlace(known, REALMS);
    expect(within(known).getByRole('checkbox', { name: 'Solo 3 computers' })).toBeInTheDocument();
    expect(within(known).getByRole('checkbox', { name: 'Duo 1 computer' })).toBeInTheDocument();
    cleanup();
    const unknown = await mount(two(null));
    await toPlace(unknown, REALMS);
    expect(within(unknown).getByRole('checkbox', { name: 'Solo' })).toBeInTheDocument();
    expect(within(unknown).getByRole('checkbox', { name: 'Duo' })).toBeInTheDocument();
  }, 60000);

  it('no realm: no list and no entry in the menu', async () => {
    const d = await mount([]);
    expect(within(d).queryByRole('group', { name: strings['create.realms'], hidden: true })).toBeNull();
    expect(within(d).queryByRole('button', { name: REALMS })).toBeNull();
  }, 60000);
});
