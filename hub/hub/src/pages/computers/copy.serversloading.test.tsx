// The Copy drawer while its servers are still being read (the page reads them again as the drawer opens): the Server
// field says they are loading, never "No room on …'s server right now" (nothing is known yet), and Make copy sends
// nothing. Once the servers are read, the computer's own server is the one offered.
import { definePage } from '@kit';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { CopyDrawer } from './parts/Drawers';
import { computers, copySends, projects } from './fixtures';
import strings from './strings.en.json';
import type { Server } from './types';

const src = computers[0]!;
const own: Server = { id: src.server_id ?? 's-a', name: 'paris-1', place: 'Paris, France', cc: 'FR', cpu: 4, ram: 8, disk: 80, free: false, days: null, status: 'active', cap: null };
const noRoom = strings['copyd.noServer'].replace('{{name}}', src.name);
const sameServer = strings['copyd.sameServer'].replace('{{name}}', src.name);

async function mount() {
  const Harness = () => {
    const [list, setList] = useState<Server[] | undefined>(undefined);
    return (
      <>
        <button type="button" onClick={() => setList([own])}>servers-read</button>
        <button type="button" onClick={() => setList([{ ...own, cap: { used: 2, max: 2 } }])}>servers-read-full</button>
        <CopyDrawer c={src} projects={projects} servers={list} onClose={() => {}} onDone={() => {}} />
      </>
    );
  };
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers' });
  return screen.findByRole('dialog', { name: strings['copyd.title'].replace('{{name}}', src.name) }, { timeout: 30000 });
}

beforeEach(() => {
  copySends.length = 0;
});

describe('Copy drawer: the servers still being read', () => {
  it('says the servers are loading, never that the server has no room; then offers the own server', async () => {
    const d = await mount();
    expect(within(d).getByText(strings['state.loading'])).toBeTruthy();
    expect(within(d).queryByText(noRoom)).toBeNull();
    expect(within(d).queryByText(sameServer)).toBeNull();
    // Nothing can be sent while no server is known.
    expect(within(d).getByRole('button', { name: strings['copyd.go'] })).toBeDisabled();
    act(() => { fireEvent.click(screen.getByText('servers-read')); });
    await waitFor(() => expect(within(d).getByText(sameServer)).toBeTruthy());
    expect(within(d).queryByText(strings['state.loading'])).toBeNull();
    expect(within(d).queryByText(noRoom)).toBeNull();
    expect(copySends.length).toBe(0);
  }, 60000);

  it('a read that shows the own server full says so (the words are kept for a known server)', async () => {
    const d = await mount();
    act(() => { fireEvent.click(screen.getByText('servers-read-full')); });
    await waitFor(() => expect(within(d).getByText(noRoom)).toBeTruthy());
    expect(within(d).queryByText(strings['state.loading'])).toBeNull();
  }, 60000);
});
