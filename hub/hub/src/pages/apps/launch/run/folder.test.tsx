// Vitest: the folder an app starts in (Run a program, An app, More settings), from the field to the open.
// drawn: the window is a form with pictures; its cards and tiles are drawn for the web
import { useRef, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- the sample's own folders: what the chooser reads
import { failListingWhile } from '../../../files/fixtures';
import { useCurrentComputer } from '@core';
import type { PageManifest } from '@kit';
import folderWords from '../../../../kit/pick/folder.strings.en.json';
import type { Item, Opens } from '../../logic';
import { harness } from '../harness';
import type { Apps } from '../useApps';
import { AppForm } from './AppWay';

const itemOf = (opensIn: Opens): Item => ({ id: 'htop', name: 'htop', type: 'row', opensIn } as unknown as Item);

function Form({ opensIn, image, open }: { opensIn: Opens; image: boolean; open: Apps['open'] }): ReactNode {
  const press = useRef<(() => void) | null>(null);
  const target = useCurrentComputer();
  return (
    <>
      <AppForm a={{ open, pressed: () => false, cid: undefined } as unknown as Apps} item={itemOf(opensIn)} image={image} target={target} computerField={null} computer="atlas" block={undefined} onFoot={() => undefined} press={press} />
      <button type="button" onClick={() => press.current?.()}>go</button>
    </>
  );
}

async function show(opensIn: Opens, image = false) {
  const open = vi.fn();
  const page: PageManifest = { ...harness, load: () => Promise.resolve({ default: () => <Form opensIn={opensIn} image={image} open={open as unknown as Apps['open']} /> }) };
  await renderPage(page, { path: '/apps' });
  await userEvent.click(await screen.findByRole('button', { name: /^More settings/ }, { timeout: 15000 }));
  return open;
}

describe('the folder an app starts in', () => {
  it('a typed one goes with the open; untouched, none does', async () => {
    const open = await show('terminal');
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(open.mock.lastCall?.[1]).not.toHaveProperty('cwd');
    await userEvent.click(screen.getByRole('button', { name: /Starts in this folder/ }));
    await userEvent.click(await screen.findByRole('combobox'));
    await userEvent.paste('/srv/reports');
    // The computer gives no answer about that folder: the chooser says so, and it is taken all the same.
    const stop = failListingWhile('/srv/reports');
    const choose = await screen.findByRole('button', { name: /^Choose .*reports/ }, { timeout: 8000 });
    await waitFor(() => expect(choose).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(choose);
    await userEvent.click(await screen.findByRole('button', { name: folderWords.anyway }, { timeout: 8000 }));
    stop();
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(open.mock.lastCall?.[1]).toMatchObject({ cwd: '/srv/reports' });
  }, 60000);

  it('is not asked for a page of the web', async () => {
    await show('web');
    expect(screen.queryByRole('button', { name: /Starts in this folder/ })).toBeNull();
  }, 60000);

  it('nor for an image', async () => {
    await show('terminal', true);
    expect(screen.queryByRole('button', { name: /Starts in this folder/ })).toBeNull();
  }, 60000);
});
