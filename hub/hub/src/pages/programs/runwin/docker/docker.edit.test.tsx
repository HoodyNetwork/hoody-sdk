// Vitest: a Docker image that is kept already, through the real page: Edit opens the form it was made with, and Remove says what
// becomes of its data. And what the computer says by the time of the press.
// drawn: the window is a form with pictures; its cards and tiles are drawn for the web
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetChanges } from '@core/changes';
import { interpolate, showToast } from '@kit';
import strings from './strings.en.json';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFixtureServer } from '../../fixtures';
import page from '../../page';
import { editStore } from '../../parts/edit';
import { removeStore } from '../../parts/remove';
import { defaultAdds } from '../../sandbox/fixtures';
import { dockerWorld } from './fixtures';

vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: vi.fn() }));
const toasts = () => vi.mocked(showToast).mock.calls.map((c) => c[0].title);

const SLOW = { timeout: 15000 };
const RUN = '/programs?win=run&way=image';
const KEPT = '/programs?sel=prog%3A50';
const fold = (dlg: HTMLElement, name: RegExp) => within(dlg).getByRole('button', { name });

beforeEach(() => {
  resetFixtureServer();
  resetChanges();
  editStore.reset();
  removeStore.reset();
  vi.mocked(showToast).mockClear();
});

async function menuItem(name: RegExp) {
  const pane = await screen.findByRole('region', { name: 'Details' }, SLOW);
  await within(pane).findAllByText('postgres', undefined, SLOW);
  await userEvent.click(within(pane.querySelector('header') as HTMLElement).getByRole('button', { name: 'More actions' }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name }));
}

describe('Edit a Docker image that is kept', () => {
  const open = async () => {
    await renderPage(page, { path: KEPT, state: 'docker-kept' });
    await menuItem(/^Edit postgres/);
    const image = await screen.findByRole('textbox', { name: 'Which image?' }, SLOW);
    const dlg = image.closest('[role="dialog"]') as HTMLElement;
    await waitFor(() => expect(within(dlg).queryByText(/^Looking for /)).toBeNull(), SLOW);
    return dlg;
  };
  const save = (dlg: HTMLElement) => within(dlg).getByRole('button', { name: 'Save' });

  it('opens the form with its values; the password is set and never shown', async () => {
    const dlg = await open();
    expect(within(dlg).getByRole('textbox', { name: 'Which image?' })).toHaveValue('postgres:17');
    expect(fold(dlg, /^Ports/)).toHaveTextContent(/5433, only on/);
    expect(fold(dlg, /^Data/)).toHaveTextContent('/var/lib/postgresql/data is kept');
    expect(fold(dlg, /^Variables/)).toHaveTextContent('2 set');
    expect(fold(dlg, /^More options/)).toHaveTextContent('512m');
    expect(within(dlg).getByLabelText('Password (POSTGRES_PASSWORD)', { selector: 'input,textarea' })).toHaveValue('');
    expect(within(dlg).getByText('It is set. Type here to change it.')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/trap "|FAKE-never-shown/);
    expect(save(dlg)).toBeDisabled();
  }, 60000);

  it('a port with an address: the line and the port a start waits for change together, and nothing else is sent', async () => {
    const dlg = await open();
    await userEvent.click(fold(dlg, /^Ports/));
    expect(within(dlg).getByText(interpolate(strings['ports.reach.here'], { computer: 'atlas' }))).toBeVisible();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Add port' }));
    const inside = within(dlg).getAllByRole('textbox', { name: 'Port in the image' })[1] as HTMLElement;
    const host = within(dlg).getAllByRole('textbox', { name: /^Port on / })[1] as HTMLElement;
    await userEvent.clear(host);
    await userEvent.type(host, '8085');
    await userEvent.type(inside, '8080');
    await userEvent.click(save(dlg));
    await waitFor(() => expect(dockerWorld.edits).toHaveLength(1), SLOW);
    expect(Object.keys(dockerWorld.edits[0] ?? {}).sort()).toEqual(['command', 'ready_port']);
    expect(dockerWorld.edits[0]).toMatchObject({ ready_port: 8085, command: expect.stringContaining('-p 127.0.0.2:5433:5432 -p 8085:8080 --env POSTGRES_PASSWORD --env TZ') });
    await waitFor(() => expect(toasts()).toEqual(['postgres was saved.']), SLOW);
    // The variables it did not touch are still there.
    expect(dockerWorld.program.environment).toEqual({ POSTGRES_PASSWORD: 'FAKE-never-shown', TZ: 'UTC' });
  }, 60000);

  it('a new password takes the other variables along with their stored values', async () => {
    const dlg = await open();
    await userEvent.type(within(dlg).getByLabelText('Password (POSTGRES_PASSWORD)', { selector: 'input,textarea' }), 'other');
    expect(within(dlg).getByText(/^The data keeps the password it was made with\./)).toBeInTheDocument();
    await userEvent.click(save(dlg));
    await waitFor(() => expect(dockerWorld.edits).toEqual([{ environment: { POSTGRES_PASSWORD: 'other', TZ: 'UTC' } }]), SLOW);
    await waitFor(() => expect(toasts()).toEqual(['postgres was saved.']), SLOW);
  }, 60000);
});

describe('Remove a Docker image that is kept', () => {
  const ask = async () => {
    await renderPage(page, { path: KEPT, state: 'docker-kept' });
    await menuItem(/^Remove postgres/);
    const dlg = await screen.findByRole('alertdialog', { name: 'Remove postgres?' }, SLOW);
    await within(dlg).findByText(/^Its data stays on .+, in postgres-data\./, undefined, SLOW);
    return dlg;
  };

  it('says that its data stays, and leaves it', async () => {
    const dlg = await ask();
    expect(within(dlg).getByRole('switch', { name: /^Delete its data too/ })).not.toBeChecked();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Remove it' }));
    await waitFor(() => expect(toasts()).toEqual(['postgres was removed.']), SLOW);
    expect(dockerWorld.dropped).toEqual([]);
  }, 60000);

  it('deletes it too when asked, after the program is gone', async () => {
    const dlg = await ask();
    await userEvent.click(within(dlg).getByRole('switch', { name: /^Delete its data too/ }));
    expect(within(dlg).queryByText(/^Its data stays on /)).toBeNull();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Remove it' }));
    await waitFor(() => expect(toasts()).toEqual(['postgres was removed.', 'postgres-data was deleted.']), SLOW);
    expect(dockerWorld.dropped).toEqual(['docker volume rm postgres-data']);
  }, 60000);
});

describe('what the computer says', () => {
  const win = () => screen.findByRole('dialog', { name: 'Run a program' }, SLOW);
  const field = (dlg: HTMLElement) => within(dlg).getByRole('textbox', { name: 'Which image?' });
  const cancel = (dlg: HTMLElement) => userEvent.click(within(dlg).getByRole('button', { name: 'Cancel' }));

  it.each([
    ['docker-down', /^Docker isn't running on .+\.$/, 'Let an agent start it'],
    ['docker-denied', /^Your programs may not use Docker on .+\.$/, 'Let an agent allow it'],
  ] as const)('%s: said at once, and nothing starts', async (state, line, help) => {
    await renderPage(page, { path: RUN, state });
    const dlg = await win();
    expect((await within(dlg).findAllByText(line, undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(dlg).getByRole('button', { name: help })).toBeInTheDocument();
    await userEvent.type(field(dlg), 'nginx');
    expect(within(dlg).getByRole('button', { name: 'Run nginx' })).toHaveAttribute('aria-disabled', 'true');
    await cancel(dlg);
  }, 60000);

  it('little room is said before a download, and never keeps it from starting', async () => {
    dockerWorld.free = 1_300_000;
    await renderPage(page, { path: RUN });
    const dlg = await win();
    await userEvent.type(field(dlg), 'nginx');
    expect(await within(dlg).findByText(/^Only 1\.3 GB is free on .+\. A large image may not fit\.$/, undefined, SLOW)).toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: 'Run nginx' })).not.toHaveAttribute('aria-disabled', 'true');
    // One that is there already takes no more room.
    await userEvent.clear(field(dlg));
    await userEvent.type(field(dlg), 'redis');
    await within(dlg).findByText(/^It is on .+ already\.$/, undefined, SLOW);
    expect(within(dlg).queryByText(/is free on/)).toBeNull();
    await cancel(dlg);
  }, 60000);

  it('a port that is taken by the time of the press: nothing is sent, the next free one is shown, and the next press sends it', async () => {
    await renderPage(page, { path: RUN });
    const dlg = await win();
    await userEvent.type(field(dlg), 'nginx');
    await waitFor(() => expect(fold(dlg, /^Ports/)).toHaveTextContent('8080'), SLOW);
    dockerWorld.listening = ['0.0.0.0:8080'];
    await userEvent.click(within(dlg).getByRole('button', { name: 'Run nginx' }));
    expect(await within(dlg).findByText(/^Something changed on .+ meanwhile, so nothing was sent\./, undefined, SLOW)).toBeInTheDocument();
    expect(fold(dlg, /^Ports/)).toHaveTextContent('8081');
    expect(defaultAdds).toEqual([]);
    await userEvent.click(within(dlg).getByRole('button', { name: 'Run nginx' }));
    await waitFor(() => expect(defaultAdds).toHaveLength(1), SLOW);
    expect(defaultAdds[0]?.body).toMatchObject({ ready_port: 8081 });
  }, 60000);

  it('a container of the same name, made by hand: another name is chosen, and a typed one is refused', async () => {
    dockerWorld.containers = ['nginx'];
    await renderPage(page, { path: RUN });
    const dlg = await win();
    await userEvent.type(field(dlg), 'nginx');
    const run = await within(dlg).findByRole('button', { name: 'Run nginx-2' }, SLOW);
    await waitFor(() => expect(run).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    await userEvent.click(fold(dlg, /^More options/));
    await userEvent.type(within(dlg).getByRole('textbox', { name: 'Name' }), 'nginx');
    await userEvent.click(within(dlg).getByRole('button', { name: 'Run nginx' }));
    expect(await within(dlg).findByText(/^nginx is in use on .+ already\. Take another name\./)).toBeInTheDocument();
    expect(defaultAdds).toEqual([]);
    await cancel(dlg);
  }, 60000);

  it('data from before is said, with the old password it keeps', async () => {
    dockerWorld.volumes = ['postgres-data'];
    await renderPage(page, { path: RUN });
    const dlg = await win();
    await userEvent.type(field(dlg), 'postgres');
    await waitFor(() => expect(fold(dlg, /^Data/)).toHaveTextContent('Its data from before is used'), SLOW);
    expect(within(dlg).getByText(/^postgres-data is there from before, and its data keeps its old password\./)).toBeInTheDocument();
    await cancel(dlg);
  }, 60000);

  it('the computer’s own network, and ports in the free field: the window never says that nobody reaches it', async () => {
    await renderPage(page, { path: RUN });
    const dlg = await win();
    await userEvent.click(field(dlg));
    const reach = async (line: string, says: RegExp, ports: string) => {
      await userEvent.clear(field(dlg));
      await userEvent.paste(line);
      expect(await within(dlg).findByText(says, undefined, SLOW)).toBeInTheDocument();
      expect(fold(dlg, /^Ports/)).toHaveTextContent(ports);
      expect(dlg).not.toHaveTextContent(/Only programs on .+ reach it|Nothing outside Docker reaches it/);
    };
    await reach('docker run -d --network host nginx', /^Every port it opens gets an address\. Anyone with it can open it/, 'All it opens');
    await reach('docker run -d --network host -p 127.0.0.1:80:80 nginx', /^Every port it opens gets an address\./, 'All it opens');
    await reach('docker run -d -P nginx', /^A port in your own options gets an address\. Anyone with it can open it/, 'In your own options');
    await reach('docker run -d -p 9000-9010:9000-9010 nginx', /^A port in your own options gets an address\./, 'In your own options');
    await cancel(dlg);
  }, 60000);
});
