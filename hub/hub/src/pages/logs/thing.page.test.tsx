// Vitest: Logs opened for one web address, from its link to the way back.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { logsLinkFor } from './links';
import strings from './strings.en.json';
import thing from './thing.strings.en.json';

const { default: page } = await import('./page');

afterEach(cleanup);

const HOST = 'release-notes.link.example';
const path = logsLinkFor({ host: HOST, behind: 3000, from: `/domains/addresses?address=${HOST}` });
/** The row that names the thing, above the time line; its buttons stand under it. */
const named = (name: string) => screen.findByRole('list', { name });
const box = () => screen.getByRole('searchbox', { name: strings['act.search'] });
/** The line of a kind of problem in the time line. The rows of the list are buttons with the same path, and often there first. */
const kindOf = async (path: string) => (await screen.findAllByRole('button', { name: (name) => name.includes(path) && name.endsWith(strings['tl.kind'].split('. ').at(-1)!) }))[0]!;
const back = (name: string) => screen.getByRole('button', { name: thing.backTo.replace('{{name}}', name) });

describe('Logs of a web address', () => {
  it('shows the calls to it alone, names it, and leads to what its program wrote', async () => {
    const { router } = await renderPage(page, { path });
    const head = await named(HOST);
    expect(within(head).getByText(HOST)).toBeInTheDocument();
    expect(within(head).getByText(thing['host.why'])).toBeInTheDocument();
    expect(box()).toHaveValue('');
    expect(await screen.findAllByText(/\/december/)).not.toHaveLength(0);
    expect(screen.queryByText(/\/api\/search/)).toBeNull();
    expect(back(HOST)).toBeInTheDocument();
    await userEvent.setup().click(await screen.findByRole('button', { name: thing.output.replace('{{name}}', 'web') }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ src: 'programs' }));
    expect(String((router.state.location.search as Record<string, unknown>).program)).toBe('1');
    expect(await named('web')).toBeInTheDocument();
    expect(await screen.findAllByText(/GET \/health 200/)).not.toHaveLength(0);
    // Back leads to the address, so it does not say "Back to web".
    expect(screen.getByRole('button', { name: thing.back })).toBeInTheDocument();
  });

  it('a kind of problem in the time line stays at this address', async () => {
    await renderPage(page, { path });
    await named(HOST);
    const user = userEvent.setup();
    await user.click(await kindOf('/december'));
    await waitFor(() => expect(box()).toHaveValue('/december'));
    expect(back(HOST)).toBeInTheDocument();
    // Pressed again it is taken off, and the address is still the one shown.
    await user.click(await kindOf('/december'));
    await waitFor(() => expect(box()).toHaveValue(''));
    expect(back(HOST)).toBeInTheDocument();
  });

  it('a search the log cannot look for inside an address looks at every line and says so; cleared, the address is back', async () => {
    const { router } = await renderPage(page, { path });
    await named(HOST);
    const user = userEvent.setup();
    await user.type(box(), 'search');
    await waitFor(() => expect(screen.queryByRole('list', { name: HOST })).toBeNull());
    expect(await screen.findAllByText(/\/api\/search/)).not.toHaveLength(0);
    await user.clear(box());
    await named(HOST);
    expect(router.state.location.search).toMatchObject({ host: HOST });
  });

  it('the output begins without the search of the address, and Back finds that search again', async () => {
    const { router } = await renderPage(page, { path });
    await named(HOST);
    const user = userEvent.setup();
    await user.click(await kindOf('/december'));
    await waitFor(() => expect(box()).toHaveValue('/december'));
    await user.click(await screen.findByRole('button', { name: thing.output.replace('{{name}}', 'web') }));
    await named('web');
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue(''));
    expect(await screen.findAllByText(/health 200 4ms/)).not.toHaveLength(0);
    router.history.back();
    await named(HOST);
    await waitFor(() => expect(box()).toHaveValue('/december'));
  });

  it('a kind of problem of another address, pressed while every line is looked at, shows its lines', async () => {
    const { router } = await renderPage(page, { path });
    await named(HOST);
    const user = userEvent.setup();
    await user.type(box(), 'search');
    await user.click(await kindOf('/api/search'));
    await waitFor(() => expect(box()).toHaveValue('/api/search'));
    expect(await screen.findAllByText(/\/api\/search/)).not.toHaveLength(0);
    expect(screen.queryByText(strings['st.noMatchesTitle'])).toBeNull();
    expect(screen.queryByRole('list', { name: HOST })).toBeNull();
    expect(router.state.location.search).not.toHaveProperty('host');
  });

  it('an own domain is found by the address it is served at', async () => {
    await renderPage(page, { path: logsLinkFor({ host: 'www.ada.dev', from: '/domains/ada.dev' }) });
    await named('www.ada.dev');
    expect(await screen.findAllByText(/\/december|\/style\.css|\/november|\/feed\.xml/)).not.toHaveLength(0);
  });

  it('a Bot whose address has no name yet still says that the page is narrowed', async () => {
    await renderPage(page, { path: logsLinkFor({ bot: 'bu_636869656600000000000000', window: '24h' }) });
    await named('bu_636869656600000000000000');
    expect(screen.getByRole('button', { name: thing.all })).toBeInTheDocument();
  });

  it('a shared port shows the calls to its own address, named by its number', async () => {
    await renderPage(page, { path: logsLinkFor({ behind: 5173, from: '/tunnels' }) });
    await named('Port 5173');
    expect(back('Port 5173')).toBeInTheDocument();
    expect(await screen.findAllByText(/\/src\/main\.tsx/)).not.toHaveLength(0);
    expect(screen.queryByText(/\/december/)).toBeNull();
  });

  it('one Bot shows the calls to it alone, under the name of its address', async () => {
    const host = 'chief-my-app-bot.hoody.bot';
    await renderPage(page, { path: logsLinkFor({ bot: 'bu_636869656600000000000000', host, window: '24h', from: '/bots?sel=chief' }) });
    await named(host);
    expect(back(host)).toBeInTheDocument();
    expect(await screen.findAllByText(/\/v1\/chat\/completions/)).not.toHaveLength(0);
    expect(screen.queryByText(/support-desk/)).toBeNull();
    expect(screen.getByRole('searchbox', { name: strings['act.search'] })).toHaveValue('');
    await userEvent.setup().click(screen.getByRole('button', { name: thing.all }));
    await waitFor(() => expect(screen.queryByRole('list', { name: host })).toBeNull());
  });

  it('Show all logs takes the narrowing and the name away', async () => {
    await renderPage(page, { path });
    await named(HOST);
    await userEvent.setup().click(screen.getByRole('button', { name: thing.all }));
    await waitFor(() => expect(screen.queryByRole('list', { name: HOST })).toBeNull());
    expect(screen.getByRole('searchbox', { name: strings['act.search'] })).toHaveValue('');
  });
});
