// Vitest: Share a folder refuses a second share of the same folder of THIS computer to the same computer, and only
// that. In the All computers view `given` holds every computer's shares: another computer's share of a folder with the
// same path to the same receiver does not make this one "already shared".
import { answers, bootFixtureCore, queryClient, reply } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the dialog, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the dialog's kit fields read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import pickStrings from '../../../kit/pick/folder.strings.en.json';
import { act, render, renderHook, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { useFilesComputers, type FilesComputer } from '../data';
import { folderRoute, mountsRoute } from '../routes';
import { ATLAS_ID, CEDAR_ID, GRANITE_ID, shareRules } from './fixtures';
import { useFolderReads } from './folderReads';
import { useShareWrites } from './manage';
import { ShareDialog } from './ShareDialog';
import type { ShareRow } from './wire';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;
const row = (source: string): ShareRow => ({
  id: `s-${source}`, sourceComputerId: source, sourcePath: '/srv/data', mountPath: null, targetType: 'computer', targetComputerId: CEDAR_ID,
  targetProjectId: null, mode: 'readonly', enabled: true, status: 'active', statusMessage: null, expiresAt: null, expiryKnown: true,
});

function Host({ given }: { given: ShareRow[] }) {
  const computers = useFilesComputers();
  const w = useShareWrites({ rows: [], computers: computers.rows ?? [], onChanged: () => undefined });
  const atlas = computers.rows?.find((c) => c.id === ATLAS_ID);
  if (!atlas) return null;
  return <ShareDialog isOpen onClose={() => undefined} source={atlas} path="srv/data" computers={computers.rows ?? []} given={given} readGiven={() => new Promise(() => undefined)} create={w.create} wait={null} own onShared={() => undefined} />;
}

async function openFor(given: ShareRow[]): Promise<HTMLElement> {
  bootFixtureCore({ rules: shareRules({ sent: [] }) });
  render(routed(<QueryClientProvider client={queryClient}><Host given={given} /></QueryClientProvider>));
  const dialog = await screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
  expect(dialog).toHaveTextContent(interpolate(strings['new.subtitle'], { name: 'atlas' }));
  await userEvent.click(within(dialog).getByRole('button', { name: new RegExp(strings['new.with']) }));
  const list = await screen.findByRole('dialog', { name: strings['new.with'] }, WAIT);
  await userEvent.click(within(list).getByRole('option', { name: /^cedar/ }));
  return dialog;
}
const existsWords = strings['why.exists'].replace('{{to}}', 'cedar');

describe('Share a folder: already shared means from this computer', () => {
  it('another computer\'s share of the same path to the same receiver does not turn Share off', async () => {
    const dialog = await openFor([row(GRANITE_ID)]);
    expect(within(dialog).queryByText(existsWords)).toBeNull();
    expect(within(dialog).getByRole('button', { name: strings['new.go'] })).toBeEnabled();
  }, 60_000);

  it('this computer\'s own share of that folder to that receiver does', async () => {
    const dialog = await openFor([row(ATLAS_ID)]);
    expect(within(dialog).getAllByText(existsWords).length).toBeGreaterThan(0);
  }, 60_000);
});

describe('Share a folder: connected storage at a custom mount path', () => {
  it('a folder below a mount the source reports (not a standard mount root) is refused with why', async () => {
    bootFixtureCore({ rules: [reply(mountsRoute, answers.ok({ mounts: [{ id: 'm1', backend_id: 'b1', mount_path: '/mnt/usb', label: 'USB', status: 'mounted' }] })), ...shareRules({ sent: [] })] });
    render(routed(<QueryClientProvider client={queryClient}><MountHost /></QueryClientProvider>));
    const dialog = await screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
    expect((await within(dialog).findAllByText(interpolate(strings['why.connected'], { name: 'atlas' }), undefined, WAIT)).length).toBeGreaterThan(0);
  }, 60_000);
});

describe('Share a folder: folders that could not be read', () => {
  it('a computer that is on no server yet is not asked, and offers no way to ask', async () => {
    let asked = 0;
    bootFixtureCore({ rules: [reply(folderRoute, () => { asked += 1; return answers.ok({ path: '/srv', count: 0, skipped: [], entries: [] }); })] });
    const computer: FilesComputer = { id: ATLAS_ID, name: 'atlas', project_id: 'p', server_name: '', status: 'running', rules: 'unknown' };
    const { result } = renderHook(() => useFolderReads(computer), { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> });
    act(() => result.current.want('srv/'));
    await waitFor(() => expect(result.current.reading).toBe(true));
    expect(result.current.retry).toBeUndefined();
    expect(asked).toBe(0);
  });

  it('Try again asks the computer once more', async () => {
    let down = true;
    let asked = 0;
    const folder = reply(folderRoute, () => { asked += 1; return down ? answers.pending5xx(503) : answers.ok({ path: '/srv', count: 0, skipped: [], entries: [] }); });
    bootFixtureCore({ rules: [folder, ...shareRules({ sent: [] })] });
    render(routed(<QueryClientProvider client={queryClient}><Host given={[]} /></QueryClientProvider>));
    const dialog = await screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
    await userEvent.click(within(dialog).getByRole('button', { name: new RegExp(strings['new.folder']) }));
    const again = await screen.findByRole('button', { name: pickStrings.again }, { timeout: 20_000 });
    down = false;
    const before = asked;
    await userEvent.click(again);
    await waitFor(() => expect(asked).toBeGreaterThan(before), WAIT);
    await waitFor(() => expect(screen.queryByRole('button', { name: pickStrings.again })).toBeNull(), WAIT);
  }, 60_000);
});

function MountHost() {
  const computers = useFilesComputers();
  const w = useShareWrites({ rows: [], computers: computers.rows ?? [], onChanged: () => undefined });
  const atlas = computers.rows?.find((c) => c.id === ATLAS_ID);
  if (!atlas) return null;
  return <ShareDialog isOpen onClose={() => undefined} source={atlas} path="mnt/usb/photos" computers={computers.rows ?? []} given={[]} readGiven={() => new Promise(() => undefined)} create={w.create} wait={null} own onShared={() => undefined} />;
}
