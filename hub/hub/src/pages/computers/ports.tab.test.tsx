// Programs & addresses of a computer, the addresses: each program or port with every address it has, what only this computer
// reaches, what could not be read, and Hoody's own ports. The older links (?tab=ports, ?tab=advanced) open this place.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { interpolate } from '@kit';
import { answers, classifyRuntime, fixtureWorld, reply, type FixtureRule } from '@core';
import type * as Core from '@core';
import type * as dataModule from './data';
import { firewallRoutes } from './firewall.data';
import page from './page';
import { hoodyRows, PLACE, placeRow, pressInAddressMenu, SLOW, unfoldedRow, words } from './place.testing';
import strings from './strings.en.json';

/** What a test changes in the two reads; everything is back to the sample after each test. */
const START = {
  /** More short addresses beside the sample's. */
  aliases: [] as object[],
  /** The first short address has no address of its own. */
  blank: false,
  aliasesFail: false,
  portsFail: false,
  /** The computer answered without its list of ports. */
  portsMissing: false,
  /** Ports of Hoody's own programs that the list of programs does not have. */
  kit: false,
  /** The key may read and make short addresses. */
  may: true,
};
const h = vi.hoisted(() => ({ now: {} as Record<string, unknown> }));
const set = (x: Partial<typeof START>) => { h.now = { ...START, ...x }; };
set({});
afterEach(() => set({}));
vi.setConfig({ testTimeout: 60_000 });

vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (cap: Parameters<typeof core.useCan>[0]) => (cap === 'resources.proxy_aliases' ? (h.now as typeof START).may : core.useCan(cap)) };
});
vi.mock('./data', async (orig) => {
  const real = await orig<typeof dataModule>();
  return {
    ...real,
    useRuntime: (id: string | undefined, enabled: boolean) => {
      const q = real.useRuntime(id, enabled);
      const now = h.now as typeof START;
      if (now.portsFail) return { ...q, data: undefined, isPending: false, isError: true, error: new Error('read failed') };
      if (!q.data) return q;
      if (now.portsMissing) return { ...q, data: { ...q.data, yours: [], system: [] } };
      // As the computer reports them, through the real sorting: a loopback listener, and two of Hoody's, one without a name.
      const more = classifyRuntime({ network_services: [
        { port: 6006, program: 'tensorboard', protocol: 'tcp', ip: '127.0.0.1' },
        ...(now.kit ? [
          { port: 5601, program: '/hoody/plugins/', protocol: 'tcp', ip: '0.0.0.0', path: '/usr/bin/bun', args: '' },
          { port: 12002, program: '/hoody/plugins/', protocol: 'tcp', ip: '0.0.0.0', path: '/hoody/plugins/hoody-dom/hd', args: '/hoody/plugins/hoody-dom/hd serve' },
          { port: 12003, program: '/hoody/plugins/', protocol: 'tcp', ip: '127.0.0.1', path: '/hoody/plugins/hoody-inner/hi', args: '' },
        ] : []),
      ] }).yours;
      return { ...q, data: { ...q.data, yours: [...q.data.yours, ...more] } };
    },
    useAliases: (id: string | undefined) => {
      const q = real.useAliases(id);
      const now = h.now as typeof START;
      if (now.aliasesFail) return { ...q, data: undefined, isPending: false, isError: true, isSuccess: false, error: new Error('read failed') };
      if (!q.data) return q;
      return { ...q, data: [...q.data.map((a, i) => (now.blank && i === 0 ? { ...a, url: '' } : a)), ...now.aliases] };
    },
  } as typeof dataModule;
});

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const own = (port: number) => `https://${atlas.project_id}-${atlas.id}-http-${port}.${atlas.server_name}.fixture.invalid`;
const alias = (id: string, name: string, port: number, more: object = {}) => ({ id, name, port, program: 'http', url: `https://${name}.example.test`, createdAt: '2026-10-20T10:00:00Z', ...more });
const addressOf = (port: number) => interpolate(words['detail.own'], { port });

describe('computers: the addresses, on Programs & addresses', () => {
  it.each(['ports', 'advanced'])('an older link (?tab=%s) opens this place', async (tab) => {
    const r = await renderPage(page, { path: `/computers?sel=atlas.00a1&tab=${tab}` });
    await placeRow('web');
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ tab: 'programs' }));
  });

  it('a program has its short address first and its port\'s own address behind Show; copying gives each whole', async () => {
    const written: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x: string) => (written.push(x), Promise.resolve()) } });
    await renderPage(page, { path: PLACE });
    const web = await unfoldedRow('web');
    const link = within(web).getByRole('link', { name: /^my-app\.example\.test/ });
    expect(link).toHaveAttribute('href', 'https://my-app.example.test');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    // The port's own address holds the computer's ID: written out only when asked.
    expect(document.body.textContent).not.toContain(atlas.id);
    await userEvent.click(within(web).getByRole('button', { name: 'Copy my-app' }));
    await userEvent.click(within(web).getByRole('button', { name: `Copy ${addressOf(3000)}` }));
    await waitFor(() => expect(written).toEqual(['https://my-app.example.test', own(3000)]));
    await userEvent.click(within(web).getByRole('button', { name: interpolate(words['hidden.show.name'], { name: addressOf(3000) }) }));
    // Shown whole, and still a button: the address with the computer's ID never stands in an href or the status bar.
    const shown = within(web).getByRole('button', { name: new RegExp(`${addressOf(3000)} \\(opens`) });
    expect(shown).toHaveTextContent(own(3000));
    expect(web.querySelector(`a[href*="${atlas.id}"]`)).toBeNull();
  });

  it('what only this computer reaches says so: a database, and a program that listens inside', async () => {
    await renderPage(page, { path: PLACE });
    const only = interpolate(words['inside.only'], { name: 'atlas' });
    for (const name of ['postgres', 'tensorboard']) {
      expect(within(await placeRow(name)).queryByRole('button', { name: new RegExp(`^(Copy|Open) `) })).toBeNull();
    }
    // A database is not offered a web address: its row says who reaches it. The other one is, and why it has none is its tip.
    expect(await placeRow('postgres')).toHaveTextContent(only);
    expect(within(await placeRow('postgres')).queryByRole('button', { name: /on the web$/ })).toBeNull();
    const board = await placeRow('tensorboard');
    expect(within(board).getByRole('button', { name: interpolate(words['up.name'], { name: 'tensorboard' }) })).toBeInTheDocument();
    await userEvent.click(within(board).getByRole('button', { name: new RegExp(words['address.none']) }));
    expect(await screen.findByText(interpolate(words['up.local'], { name: 'atlas' }))).toBeInTheDocument();
  });

  it('a new address asks which port, one beside a port knows it; Remove asks about that address', async () => {
    await renderPage(page, { path: PLACE });
    await userEvent.click(within(await unfoldedRow('caddy')).getByRole('button', { name: words['address.name'] }));
    expect(await screen.findByRole('dialog', { name: interpolate(strings['aliasd.title'], { port: 8080 }) })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: words['address.add'] }));
    expect(within(await screen.findByRole('dialog', { name: strings['alias.make'] })).getByRole('textbox', { name: strings['aliasd.port'] })).toHaveValue('');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await pressInAddressMenu('web', 'my-app', words['alias.remove']);
    expect(await screen.findByRole('dialog', { name: interpolate(strings['aliasr.title'], { name: 'my-app' }) })).toBeInTheDocument();
  });

  it('a key without the right to short addresses: said once, and no way to make one', async () => {
    set({ may: false });
    await renderPage(page, { path: PLACE });
    const web = await unfoldedRow('web');
    expect(screen.getByText(words['aliases.lacks'])).toBeInTheDocument();
    expect(within(web).queryByRole('link', { name: /my-app/ })).toBeNull();
    for (const name of [words['address.add'], words['address.name']]) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('button', { name: /on the web$/ })).toBeNull();
  });

  it('an address of another of Hoody\'s programs is a row of its own, never one of the port with the same number', async () => {
    set({ aliases: [alias('al7', 'my-term', 3000, { program: 'terminal' })] });
    await renderPage(page, { path: PLACE });
    expect(within(await unfoldedRow('web')).queryByText(/my-term/)).toBeNull();
    expect(await within(await placeRow('my-term')).findByText('Terminal 3000', undefined, SLOW)).toBeInTheDocument();
  });

  it('an address made a moment ago says that it may still be spreading; an older one does not', async () => {
    set({ aliases: [alias('al8', 'new-demo', 8080, { createdAt: new Date().toISOString() })] });
    await renderPage(page, { path: PLACE });
    expect(within(await unfoldedRow('caddy')).getByText(/may still be spreading/)).toBeInTheDocument();
    expect(within(await unfoldedRow('web')).queryByText(/may still be spreading/)).toBeNull();
  });

  it('an address the answer gives no link for shows none, and nothing to copy or open', async () => {
    set({ blank: true });
    await renderPage(page, { path: PLACE });
    const web = await placeRow('web');
    expect(within(web).queryByRole('button', { name: 'Copy my-app' })).toBeNull();
    expect(within(web).getByRole('button', { name: `Copy ${addressOf(3000)}` })).toBeInTheDocument();
  });
});

describe('computers: the addresses, when something was not read', () => {
  it('failed short addresses: said once with Try again, never "nothing runs here"', async () => {
    set({ aliasesFail: true });
    await renderPage(page, { path: PLACE });
    await placeRow('web');
    expect(screen.getByText(words['failed.aliases'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: words.again })).toBeInTheDocument();
    expect(screen.queryByText(words.empty)).toBeNull();
  });

  it('failed ports: said once, and no address is called dead', async () => {
    set({ portsFail: true, aliases: [alias('al9', 'old-demo', 9999)] });
    await renderPage(page, { path: PLACE });
    expect(await placeRow('old-demo')).toHaveTextContent(words['state.unknown']);
    expect(screen.getByText(words['failed.ports'])).toBeInTheDocument();
    expect(screen.queryByText(words['state.silent'])).toBeNull();
  });

  it('an answer without the list of ports is not "nothing listens": no address is called dead', async () => {
    set({ portsMissing: true, aliases: [alias('al9', 'old-demo', 9999)] });
    await renderPage(page, { path: PLACE });
    await placeRow('old-demo');
    expect(screen.queryByText(words['state.silent'])).toBeNull();
  });

  it('an address of a port where nothing listens says so', async () => {
    set({ aliases: [alias('al9', 'old-demo', 9999)] });
    await renderPage(page, { path: PLACE });
    expect(await placeRow('old-demo')).toHaveTextContent(interpolate(words['reason.silent'], { port: 9999 }));
  });
});

describe('computers: a port the computer\'s own firewall closes for everyone', () => {
  const rule = (over: object = {}): FixtureRule[] => [reply(firewallRoutes.rules, answers.ok({ statusCode: 200, data: { ingress: [{ action: 'drop', protocol: 'tcp', description: 'Closed', destination_port: '3000', state: 'enabled', ...over }], egress: [] } }))];

  it('is said in its row, with the way to the firewall rules', async () => {
    const r = await renderPage(page, { path: PLACE, rules: rule() });
    await waitFor(async () => expect(await placeRow('web')).toHaveTextContent(words['reason.blocked']), SLOW);
    expect(await placeRow('caddy')).not.toHaveTextContent(words['state.blocked']);
    await userEvent.click(within(await placeRow('web')).getByRole('link', { name: words['reason.firewall'] }));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ tab: 'network' }));
  });

  it.each([['for one sender only', rule({ source: '203.0.113.5' })], ['that is off', rule({ state: 'disabled' })], ['that cannot be read', [reply(firewallRoutes.rules, answers.refused(403, 'FORBIDDEN'))]]])('a rule %s marks nothing', async (_, rules) => {
    await renderPage(page, { path: PLACE, rules });
    await placeRow('web');
    await new Promise((x) => setTimeout(x, 500));
    expect(screen.queryByText(words['state.blocked'])).toBeNull();
  });
});

describe('computers: ports of Hoody\'s own programs', () => {
  it('one that is not in the list of programs has its name, port and address; none can get a short address', async () => {
    set({ kit: true });
    await renderPage(page, { path: PLACE });
    const list = await hoodyRows();
    const rowOf = (name: string) => within(list).getByText(name).closest('li') as HTMLElement;
    expect(rowOf('hoody-dom')).toHaveTextContent(interpolate(words['name.port'], { port: 12002 }));
    expect(within(rowOf('hoody-dom')).getByRole('button', { name: `Copy ${addressOf(12002)}` })).toBeInTheDocument();
    // Without a name it goes by its port, never by its folder.
    expect(within(rowOf(interpolate(words['name.port'], { port: 5601 }))).getByRole('button', { name: `Copy ${addressOf(5601)}` })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('/hoody/plugins/');
    expect(rowOf('hoody-inner')).toHaveTextContent(interpolate(words['inside.only'], { name: 'atlas' }));
    expect(within(list).queryByRole('button', { name: words['address.name'] })).toBeNull();
  });

  it.each([[12002, true], [7681, false]])('the window for a new address refuses port %i, wherever the link comes from', async (port, kit) => {
    set({ kit });
    await renderPage(page, { path: `/computers?sel=atlas.00a1&alias=${port}` });
    const d = await screen.findByRole('dialog', undefined, SLOW);
    await waitFor(() => expect(d).toHaveTextContent(interpolate(strings['aliasd.kit'], { port })), SLOW);
    expect(within(d).queryByRole('textbox', { name: strings['aliasd.name'] })).toBeNull();
    expect(within(d).getByRole('button', { name: strings['aliasd.go'] })).toBeDisabled();
  });

  it('a port that is not one of them, and one whose ports could not be read, can get an address', async () => {
    for (const portsFail of [false, true]) {
      set({ portsFail });
      const r = await renderPage(page, { path: '/computers?sel=atlas.00a1&alias=12002' });
      const d = await screen.findByRole('dialog', undefined, SLOW);
      await waitFor(() => expect(within(d).getByRole('button', { name: strings['aliasd.go'] })).toBeEnabled(), SLOW);
      r.unmount();
    }
  });
});
