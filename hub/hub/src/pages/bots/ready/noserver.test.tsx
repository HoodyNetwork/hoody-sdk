// The ready-made Bots for a person without a server: they can be looked at, but nothing says "pick one and answer its questions",
// and where Add stands otherwise there is the way to a server. With a server on its way or a computer, Add stays.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { setupFixtures, type FixtureRule } from '@core';
import serverWords from '@kit/states/strings.en.json';
import page from '../page';
import strings from '../strings.en.json';
import own from './Pages.strings.en.json';
import words from './Ready.strings.en.json';

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready')]);
}, 60_000);

const WAIT = { timeout: 20_000 };
const without = (path: string, rules: FixtureRule[] = []) => renderPage(page, {
  path: `/bots${path}`, state: 'eligible', rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] },
});
const SERVER = strings['list.computerRequired'];
const ADD = words['add.title'].replace('{{name}}', 'Website Builder');

describe('ready-made Bots without a server', () => {
  it.each([['a paid server or a code', []], ['in line for a free one', setupFixtures('waiting', { full: true })]] as const)('%s: the list says what they need and begins no Bot', async (_name, rules) => {
    const { router } = await without('/ready', [...rules]);
    const server = await screen.findByRole('button', { name: SERVER }, WAIT);
    expect(screen.getByText(strings['list.noComputer.title'])).toBeInTheDocument();
    expect(screen.queryByText(/answer its questions/)).toBeNull();
    expect(screen.queryByRole('button', { name: words.startEmpty })).toBeNull();
    expect(screen.queryByRole('region', { name: own.end })).toBeNull();
    // The Bots themselves can still be looked at.
    expect(screen.getByRole('button', { name: 'Website Builder' })).toBeInTheDocument();
    await userEvent.click(server);
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots'), WAIT);
  }, 60_000);

  it('the window and the page of one have the way to a server in the place of Add', async () => {
    const list = await without('/ready');
    await screen.findByRole('button', { name: SERVER }, WAIT);
    await userEvent.click(screen.getByRole('button', { name: 'Website Builder' }));
    const one = within(await screen.findByRole('dialog', { name: 'Website Builder' }, WAIT));
    expect(one.getByRole('button', { name: serverWords['availability.get'] })).toBeInTheDocument();
    expect(one.queryByRole('button', { name: ADD })).toBeNull();
    list.unmount();
    await without('/ready/hoody/website-builder');
    expect(await screen.findByRole('button', { name: SERVER }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: ADD })).toBeNull();
    // How it goes begins with the server.
    const goes = within(screen.getByRole('region', { name: own.goes }));
    expect(goes.getAllByRole('listitem')[0]).toHaveTextContent(SERVER);
  }, 60_000);
});

describe('ready-made Bots otherwise', () => {
  it.each([['paidSetup', {}], ['paidReserved', {}], ['provisioning', {}], ['provisioning', { full: true }]] as const)('%s %o, a server there or on its way: Add stays', async (state, how) => {
    await without('/ready/hoody/website-builder', setupFixtures(state, how));
    expect(await screen.findByRole('button', { name: ADD }, WAIT)).toBeInTheDocument();
    // The account's answer comes after the page: it does not change the button.
    await new Promise((r) => setTimeout(r, 500));
    expect(screen.queryByRole('button', { name: SERVER })).toBeNull();
  }, 60_000);

  it('with a computer: Add, and the empty Bot at the end of the list', async () => {
    await renderPage(page, { path: '/bots/ready' });
    expect(await screen.findByRole('button', { name: words.startEmpty }, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/answer its questions/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: SERVER })).toBeNull();
  }, 60_000);
});
