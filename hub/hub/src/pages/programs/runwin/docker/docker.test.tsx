// Vitest: "Run a program", Docker image (?win=run&way=image), through the real page: what the image brings along, what is sent
// to the computer, and what is said before anything is.
// drawn: the window is a form with pictures; its cards and tiles are drawn for the web
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import strings from './strings.en.json';
import { interpolate, useAskDock } from '@kit';
import { renderHook } from '@testing-library/react';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFixtureServer } from '../../fixtures';
import page from '../../page';
import { defaultAdds } from '../../sandbox/fixtures';

const SLOW = { timeout: 15000 };
const PATH = '/programs?win=run&way=image';
const win = () => screen.findByRole('dialog', { name: 'Run a program' }, SLOW);
const gone = () => waitFor(() => expect(screen.queryByRole('dialog', { name: 'Run a program' })).toBeNull(), SLOW);
const field = (dlg: HTMLElement) => within(dlg).getByRole('textbox', { name: 'Which image?' });
const fold = (dlg: HTMLElement, name: RegExp) => within(dlg).getByRole('button', { name });
const password = (dlg: HTMLElement) => within(dlg).findByLabelText('Password (POSTGRES_PASSWORD)', { selector: 'input,textarea' }, SLOW);
const sent = () => defaultAdds.map((a) => ({ route: a.route, ...(a.body as { command: string; name: string; environment?: Record<string, string>; ready_port?: number; boot?: boolean; autorestart?: string }) }));

/** `docker run` with these words, kept with a Stop that ends the container (its script: docker.pure.test.ts). */
const kept = (rest: string) => expect.stringMatching(new RegExp(`^sh -c 'trap "[^']*docker stop [^']+' ${rest.replace(/[.\\/]/g, '\\$&')}$`)) as string;

describe('Run a program: a Docker image', () => {
  beforeEach(() => resetFixtureServer());

  it('postgres: its port and data come from the image, its password is asked for, and it is kept running', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.click(within(dlg).getByRole('button', { name: 'postgres' }));
    await waitFor(() => expect(fold(dlg, /^Data/)).toHaveTextContent('/var/lib/postgresql is kept'), SLOW);
    // 5432 is in use on this computer.
    expect(fold(dlg, /^Ports/)).toHaveTextContent(/5433, only on/);
    expect(fold(dlg, /^Variables/)).toHaveTextContent('POSTGRES_PASSWORD is missing');
    await user.type(await password(dlg), 'open sesame');
    await user.click(fold(dlg, /^Show the command/));
    expect(within(dlg).getByRole('figure', { name: 'Show the command' })).toHaveTextContent('docker run --rm --name postgres -p 127.0.0.2:5433:5432 --env POSTGRES_PASSWORD -v postgres-data:/var/lib/postgresql postgres');
    expect(within(dlg).getByRole('figure', { name: 'Show the command' })).not.toHaveTextContent('sesame');
    await user.click(within(dlg).getByRole('button', { name: 'Run postgres' }));
    await gone();
    expect(sent()).toMatchObject([{
      route: 'add', name: 'postgres', boot: true, environment: { POSTGRES_PASSWORD: 'open sesame' },
      command: kept('postgres --rm --name postgres -p 127.0.0.2:5433:5432 --env POSTGRES_PASSWORD -v postgres-data:/var/lib/postgresql postgres'),
    }]);
    // Nothing outside reaches it, so no port of it is waited for or has an address.
    expect(sent()[0]).not.toHaveProperty('ready_port');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: expect.stringMatching(/^prog:/) }), SLOW);
    expect(JSON.stringify(router.state.location)).not.toMatch(/sesame/);
  }, 90000);

  it('without its password nothing is sent, and the field says why', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.type(field(dlg), 'postgres:17');
    await password(dlg);
    await waitFor(() => expect(within(dlg).getByRole('button', { name: 'Run postgres' })).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    await user.click(within(dlg).getByRole('button', { name: 'Run postgres' }));
    expect(await within(dlg).findByText(/^Type a password\. postgres:17 doesn't start without it\./)).toBeInTheDocument();
    expect(within(dlg).getByText('Something marked above needs a look first.')).toBeInTheDocument();
    expect(sent()).toEqual([]);
  }, 60000);

  it('while the image is looked up nothing starts: its data folder is not known yet', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.click(field(dlg));
    await user.paste('redis');
    const run = within(dlg).getByRole('button', { name: 'Run redis' });
    expect(run).toHaveAttribute('aria-disabled', 'true');
    expect(fold(dlg, /^Data/)).not.toHaveTextContent('Nothing kept');
    await user.click(run);
    expect(sent()).toEqual([]);
    await waitFor(() => expect(run).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    expect(fold(dlg, /^Data/)).toHaveTextContent('/data is kept');
  }, 60000);

  it('a web server gets an address on a free port, and the window says who can open it', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.type(field(dlg), 'nginx');
    await waitFor(() => expect(fold(dlg, /^Ports/)).toHaveTextContent('8080, has an address'), SLOW);
    expect((await within(dlg).findAllByText('Its access rules decide who can open it.')).length).toBeGreaterThan(0);
    await user.click(within(dlg).getByRole('button', { name: 'Run nginx' }));
    await gone();
    expect(sent()).toMatchObject([{ command: kept('nginx --rm --name nginx -p 8080:80 nginx'), ready_port: 8080 }]);
  }, 60000);

  it('a port in use is said before anything is sent', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.type(field(dlg), 'nginx');
    await waitFor(() => expect(fold(dlg, /^Ports/)).toHaveTextContent('8080'), SLOW);
    await user.click(fold(dlg, /^Ports/));
    const port = within(dlg).getByRole('textbox', { name: /^Port on / });
    await user.clear(port);
    await user.type(port, '3000');
    await user.click(within(dlg).getByRole('button', { name: 'Run nginx' }));
    expect(await within(dlg).findByText(/^Port 3000 is in use on /)).toBeInTheDocument();
    expect(sent()).toEqual([]);
  }, 60000);

  it('a whole docker run line fills the form; what no field takes stays in Other Docker options', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.click(field(dlg));
    await user.paste('docker run -d --restart always --name cache -p 6379:6379 -e SECRET=hush --shm-size 1g redis:7 --save 60 1');
    expect(field(dlg)).toHaveValue('redis:7');
    expect(within(dlg).getByText('The form is filled from your line.')).toBeInTheDocument();
    expect(within(dlg).getByText(/^Left out: -d\./)).toBeInTheDocument();
    expect(dlg).not.toHaveTextContent('hush');
    await user.click(fold(dlg, /^More options/));
    expect(fold(dlg, /^Data/)).not.toHaveTextContent('is kept');
    expect(within(dlg).getByRole('textbox', { name: 'Name' })).toHaveValue('cache');
    expect(within(dlg).getByRole('textbox', { name: 'Other Docker options' })).toHaveValue('--shm-size 1g');
    expect(within(dlg).getByRole('textbox', { name: 'Command and arguments' })).toHaveValue('--save 60 1');
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));
  }, 60000);

  it('an image its registry does not have is not started', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.type(field(dlg), 'postgres:nope');
    expect((await within(dlg).findAllByText('There is no postgres:nope. Check its name and version.', undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(dlg).getByRole('button', { name: 'Run postgres' })).toHaveAttribute('aria-disabled', 'true');
  }, 60000);

  it('a computer without Docker says so, and starts nothing', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH, state: 'no-docker' });
    const dlg = await win();
    expect((await within(dlg).findAllByText(/ has no Docker\.$/, undefined, SLOW)).length).toBeGreaterThan(0);
    await user.type(field(dlg), 'redis');
    expect(within(dlg).getByRole('button', { name: 'Run redis' })).toHaveAttribute('aria-disabled', 'true');
  }, 60000);

  it('without Docker: an agent can install it, and a computer that has it is one press away', async () => {
    const user = userEvent.setup();
    const setComputer = vi.fn();
    await renderPage(page, { path: PATH, state: 'no-docker', shell: { realms: [], realmId: 'all', computers: [], setComputer } });
    const dlg = await win();
    const others = await within(dlg).findByRole('group', { name: 'These have Docker' }, SLOW);
    expect(within(others).getAllByRole('button').map((b) => b.textContent)).toEqual(['cedar']);
    await user.click(within(others).getByRole('button', { name: 'cedar' }));
    expect(setComputer).toHaveBeenCalledWith(fixtureWorld.computers.find((c) => c.name === 'cedar')?.id);
    await user.click(within(dlg).getByRole('button', { name: 'Let an agent install it' }));
    await gone();
    // The words wait in the agent's box on that computer; nothing is sent by the press.
    const draft = renderHook(() => useAskDock()).result.current.takeDraft(fixtureWorld.current.id);
    expect(draft?.text).toMatch(/^Install Docker on /);
    expect(draft?.start).toBeUndefined();
  }, 60000);

  it('a database port with an address is warned about, and one press closes it', async () => {
    const user = userEvent.setup();
    const { id, name } = fixtureWorld.current;
    await renderPage(page, { path: PATH, shell: { realms: [], realmId: 'all', computers: [{ id, name, running: true }] } });
    const dlg = await win();
    await user.click(field(dlg));
    await user.paste('docker run -d -p 6379:6379 redis');
    expect(await within(dlg).findByText(/Port 6379 is for programs/, undefined, SLOW)).toBeInTheDocument();
    await user.click(within(dlg).getByRole('button', { name: interpolate(strings['ports.close'], { computer: name }) }));
    expect(within(dlg).queryByText(/Port 6379 is for programs/)).toBeNull();
    expect(fold(dlg, /^Ports/)).toHaveTextContent('6379, only on');
    await user.click(fold(dlg, /^Ports/));
    expect(await within(dlg).findByText(interpolate(strings['ports.reach.here'], { computer: name }))).toBeVisible();
    expect(await within(dlg).findByText(/^Only programs on .+ reach it\.$/, undefined, SLOW)).toBeInTheDocument();
    await user.click(await within(dlg).findByRole('button', { name: 'Keep its data' }, SLOW));
    await user.click(within(dlg).getByRole('button', { name: 'Run redis' }));
    await gone();
    expect(sent()).toMatchObject([{ command: kept('redis --rm --name redis -p 127.0.0.2:6379:6379 -v redis-data:/data redis') }]);
    expect(sent()[0]).not.toHaveProperty('ready_port');
  }, 60000);

  it('a web port gets no such warning; on the computer\'s own network the window does not say that nobody reaches it', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.type(field(dlg), 'nginx');
    await waitFor(() => expect(fold(dlg, /^Ports/)).toHaveTextContent('8080'), SLOW);
    expect(within(dlg).queryByText(/for programs/)).toBeNull();
    await user.clear(field(dlg));
    await user.paste('docker run -d --network host nginx');
    expect(await within(dlg).findByText(/^Every port it opens gets an address\./, undefined, SLOW)).toBeInTheDocument();
    expect(within(dlg).queryByText(/^Nothing outside Docker reaches it/)).toBeNull();
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));
  }, 60000);

  it('data nobody keeps: said at once, one press keeps it', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.click(field(dlg));
    await user.paste('docker run -d -p 6379:6379 redis');
    await user.click(await within(dlg).findByRole('button', { name: 'Keep its data' }, SLOW));
    expect(fold(dlg, /^Data/)).toHaveTextContent('/data is kept');
    expect(within(dlg).queryByRole('button', { name: 'Keep its data' })).toBeNull();
  }, 60000);

  it('only this once: a single run, without a start with the computer', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.type(field(dlg), 'nginx');
    await waitFor(() => expect(fold(dlg, /^Ports/)).toHaveTextContent('8080'), SLOW);
    await user.click(within(dlg).getByRole('radio', { name: /^Only this once/ }));
    await user.click(within(dlg).getByRole('button', { name: 'Run nginx once' }));
    await gone();
    expect(sent()).toMatchObject([{ route: 'quickStart', command: kept('nginx --rm --name nginx -p 8080:80 nginx') }]);
    expect(sent()[0]).not.toHaveProperty('boot');
  }, 60000);

  it('in a terminal: only an image that is on the computer, and the window says so', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: PATH });
    const dlg = await win();
    await user.type(field(dlg), 'postgres');
    await user.click(within(dlg).getByRole('radio', { name: /^In a terminal/ }));
    expect((await within(dlg).findAllByText(/^postgres isn't on .+ yet\. The other two ways download it\.$/, undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(dlg).getByRole('button', { name: 'Open' })).toHaveAttribute('aria-disabled', 'true');
    // What was typed is still there on the way back.
    await user.click(within(dlg).getByRole('radio', { name: /^Keep it running/ }));
    expect(field(dlg)).toHaveValue('postgres');
  }, 60000);
});
