// Vitest: Share folder checks the folder against the source's connected storage again right before it sends. A mount
// the source reports while the press's fresh read of its shares is out (the mount read was still running at the press)
// refuses the send: nothing is sent and the dialog says why.
import { answers, bootFixtureCore, queryClient, reply } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the dialog, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the dialog's kit fields read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { useFilesComputers } from '../data';
import { mountsRoute } from '../routes';
import { ATLAS_ID, shareRules } from './fixtures';
import { useShareWrites } from './manage';
import { ShareDialog } from './ShareDialog';
import type { ShareList } from './wire';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;

let releaseMounts: () => void = () => undefined;
let releaseGiven: (v: { list?: ShareList }) => void = () => undefined;

function Host() {
  const computers = useFilesComputers();
  const w = useShareWrites({ rows: [], computers: computers.rows ?? [], onChanged: () => undefined });
  const atlas = computers.rows?.find((c) => c.id === ATLAS_ID);
  if (!atlas) return null;
  const readGiven = () => new Promise<{ list?: ShareList }>((res) => { releaseGiven = res; });
  return <ShareDialog isOpen onClose={() => undefined} source={atlas} path="mnt/usb/photos" computers={computers.rows ?? []} given={[]} readGiven={readGiven} create={w.create} wait={null} own onShared={() => undefined} />;
}

describe('Share a folder: a mount reported during the read before the send', () => {
  it('refuses the send: the folder is checked against the mounts known after the read', async () => {
    const sent: string[] = [];
    const mountsAnswer = new Promise<void>((res) => { releaseMounts = res; });
    bootFixtureCore({ rules: [
      reply(mountsRoute, async () => { await mountsAnswer; return answers.ok({ mounts: [{ id: 'm1', backend_id: 'b1', mount_path: '/mnt/usb', label: 'USB', status: 'mounted' }] }); }),
      ...shareRules({ sent }),
    ] });
    render(routed(<QueryClientProvider client={queryClient}><Host /></QueryClientProvider>));
    const dialog = await screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
    await userEvent.click(within(dialog).getByRole('button', { name: new RegExp(strings['new.with']) }));
    const list = await screen.findByRole('dialog', { name: strings['new.with'] }, WAIT);
    await userEvent.click(within(list).getByRole('option', { name: /^cedar/ }));
    // The mount read is still out: nothing is known against the folder yet, so Share folder can be pressed.
    const go = within(dialog).getByRole('button', { name: strings['new.go'] });
    await waitFor(() => expect(go).toBeEnabled(), WAIT);
    await userEvent.click(go);
    // While the press's read of the shares is out, the source reports the mount.
    await act(async () => { releaseMounts(); });
    expect((await within(dialog).findAllByText(interpolate(strings['why.connected'], { name: 'atlas' }), undefined, WAIT)).length).toBeGreaterThan(0);
    await act(async () => { releaseGiven({ list: { rows: [], dropped: 0, of: `given:${ATLAS_ID}` } }); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(sent.filter((s) => s.startsWith('POST'))).toEqual([]);
  }, 60_000);
});
