// A computer on a paid plan's server (Plus, Pro). The servers list (GET /servers) never holds that server: the page reads
// it from the live subscriptions (usePlaceServers). Here the computer's Overview names that server by its own name (the
// row's server name is the machine's, which every server on it shares) and links to its panel by the server's id, the summary strip counts its slots and
// counts servers by id, and Get a computer never asks for KVM on it (the API refuses KVM on shared hardware).
import { definePage } from '@kit';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, containersRoute, localSetting, reply, type FixtureRule } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the list's queries, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { kvmAction, kvmFactsOfRow } from '../vms/links';
import { toPlace } from './create.testkit';
import { DEFAULT_FORM, check, kvmShared, noRamdisk, type CreateForm } from './create-logic';
import { computers } from './fixtures';
import page from './page';
import YourComputer from './widget';
import { OwnServerLabel, ServerLabel } from './parts/Bits';
import { ComputerCard } from './parts/ComputerCard';
import { ComputersList } from './parts/ComputersList';
import { Overview } from './parts/Overview';
import { serverFilterOptions, serverShown, serverWordsOf } from './parts/serverShown';
import { StatStrip } from './parts/StatStrip';
import strings from './strings.en.json';
import type { Computer, Server } from './types';

const world = vi.hoisted(() => ({ list: undefined as Server[] | undefined, place: undefined as Server[] | undefined }));
vi.mock('./data', async (orig) => {
  const data = await orig<Record<string, unknown>>();
  const useServers = data.useServers as () => unknown;
  const usePlaceServers = data.usePlaceServers as () => unknown;
  const answer = (rows: Server[]) => ({ data: rows, isPending: false, isError: false, error: null, refetch: async () => undefined });
  return {
    ...data,
    // The real hooks always run (hook order); a set value replaces their answer.
    useServers: () => {
      const real = useServers();
      return world.list ? answer(world.list) : real;
    },
    usePlaceServers: () => {
      const real = usePlaceServers();
      return world.place ? answer(world.place) : real;
    },
  };
});
afterEach(() => {
  world.list = undefined;
  world.place = undefined;
  localSetting('hub.v3.table.present.machines').set(null);
});

const T = 8000;
const PAID_ID = 'aaaaaaaaaaaaaaaaaaaaaa07';
const HOST = 'host-sg-3';
const srv = (x: Partial<Server>): Server => ({ id: 's1', name: 'node-1', place: '', cpu: 4, ram: 8, disk: 100, free: false, days: 30, status: 'active', cap: null, kind: 'metal', ...x });
/** A paid plan's server as usePlaceServers gives it (logic.ts subServer, with its own read's room). */
const PAID = srv({ id: PAID_ID, name: 'fra-7', displayName: 'Bright Lynx', days: null, kind: 'subserver', cap: { used: 3, max: 4 } });
const base = computers.find((x) => x.status === 'running') ?? computers[0]!;
/** A computer on that paid server: the row's server name is the machine's, and the slice's own name comes apart. */
const onPaid = (p: Partial<Computer> = {}): Computer => ({
  ...base,
  server_id: PAID_ID,
  server_name: HOST,
  subserver_name: 'fra-7',
  server_display_name: 'Bright Lynx',
  server: { ...(base.server ?? {}), id: PAID_ID, name: HOST, display_name: 'Bright Lynx', specs: {}, paid_subserver: true, is_free: false },
  ...p,
});

async function mount(node: ReactNode, rules: FixtureRule[] = []) {
  const Harness = () => <>{node}</>;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers', rules });
}

describe('Your computer on Home', () => {
  it.each([
    [[], 'Paid · Denver · 6 vCPU · 16 GB'],
    [[{ ...PAID, displayName: '', place: 'Denver', cpu: 6, ram: 16 }], 'Paid · Denver · 6 vCPU · 16 GB'],
    [[{ ...PAID, displayName: '', place: 'Denver', cpu: 6, ram: null }], 'Paid · Denver · 6 vCPU'],
    [[PAID], 'Bright Lynx'],
  ] as const)('shows each size fact once with %s', async (placement, expected) => {
    world.place = [...placement];
    const server = { id: PAID_ID, city: 'Denver', paid_subserver: true, is_free: false, specs: { cpu_cores: 6, ram_gb: 16 } };
    const computer = onPaid({ server_display_name: undefined, server, status: 'stopped' });
    await mount(<YourComputer />, [reply(containersRoute, answers.ok({ data: { computers: [computer] } }))]);
    expect(await screen.findByText(expected)).toBeVisible();
    expect(document.body.textContent?.match(/6\svCPU/g)).toHaveLength(1);
    expect(document.body.textContent?.match(/16\sGB/g)).toHaveLength(1);
  });
});

describe('Get a computer: KVM needs a bare-metal server', () => {
  const form = (server: string, p: Partial<CreateForm> = {}): CreateForm => ({ ...DEFAULT_FORM, name: 'my-box', server, color: '#4ECDC4', colorStart: '#4ECDC4', kvm: true, ...p });
  const servers = [PAID, srv({ id: 'free1', name: 'ash-3', free: true, kind: 'free' }), srv({ id: 'm1', name: 'n12', kind: 'metal' }), srv({ id: 'u1', name: 'odd', kind: null })];

  it('a paid plan\'s server (shared hardware) refuses KVM before anything is sent, with the bare-metal reason', () => {
    const r = check(form(PAID_ID), servers);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.kvm).toBe('kvmShared');
    expect(strings['create.error.kvmShared']).toMatch(/bare metal/);
  });

  it('a free slice refuses it the same way', () => {
    const r = check(form('free1'), servers);
    expect(!r.ok && r.errors.kvm).toBe('kvmShared');
  });

  it('a bare-metal server sends kvm; a server of unknown kind leaves the answer to the API', () => {
    for (const id of ['m1', 'u1']) {
      const r = check(form(id), servers);
      expect(r.ok && r.body.kvm, id).toBe(true);
    }
  });

  it('KVM off is never refused, whatever the server', () => {
    expect(check(form(PAID_ID, { kvm: false }), servers).ok).toBe(true);
  });

  it('kvmShared: shared for a free slice and a paid plan\'s server, not for bare metal, unknown or no server', () => {
    expect(servers.map((x) => kvmShared(x))).toEqual([true, true, false, false]);
    expect(kvmShared(undefined)).toBe(false);
  });

  it('the computer\'s own KVM switch on a paid plan\'s server is blocked as shared hardware (nothing is sent)', () => {
    const f = kvmFactsOfRow({ id: base.id, name: base.name, status: 'stopped', kvm: false, server: { id: PAID_ID, paid_subserver: true, is_free: false } });
    expect(f && kvmAction(f)).toEqual({ kind: 'blocked', reason: 'shared' });
  });

  it('a RAM disk is asked for on shared hardware only: a rented machine is sent false, an unknown kind is left to the API', () => {
    expect(servers.map((x) => noRamdisk(x))).toEqual([false, false, true, false]);
    expect(noRamdisk(undefined)).toBe(false);
    const sent = (id: string, ramdisk: boolean) => {
      const r = check(form(id, { kvm: false, ramdisk }), servers);
      return r.ok ? r.body.ramdisk : 'refused';
    };
    expect(servers.map((x) => sent(x.id, true))).toEqual([undefined, undefined, false, undefined]);
    expect(servers.map((x) => sent(x.id, false))).toEqual([false, false, false, false]);
  });
});

describe('the summary strip on a paid plan\'s server', () => {
  it('counts the paid server\'s slots, which the servers list does not hold', async () => {
    const listed = [srv({ cap: { used: 1, max: 4 } })];
    world.list = listed;
    world.place = [...listed, PAID];
    await mount(<StatStrip computers={[onPaid()]} servers={listed} />);
    await screen.findByText(strings['strip.slots'], undefined, { timeout: T });
    expect(screen.getByText(strings['srv.capOf'].replace('{{used}}', '4').replace('{{max}}', '8'))).toBeInTheDocument();
  });

  it('counts servers by id: two paid servers on one host are two servers', async () => {
    world.list = [];
    world.place = [];
    const other = onPaid({ id: 'cccccccccccccccccccccc01', server_id: 'bbbbbbbbbbbbbbbbbbbbbb08', subserver_name: 'fra-8', server: { ...onPaid().server, id: 'bbbbbbbbbbbbbbbbbbbbbb08' } });
    await mount(<StatStrip computers={[onPaid(), other]} servers={[]} />);
    const label = await screen.findByText(strings['strip.servers'], undefined, { timeout: T });
    const item = label.parentElement!;
    expect(within(item).getByText('2')).toBeInTheDocument();
  });
});

describe('the Overview of a computer on a paid plan\'s server', () => {
  const overview = (c: Computer) => <Overview c={c} projects={undefined} realms={undefined} usageOn={false} onUsageOn={() => {}} canStart={false} onStart={() => {}} />;

  it('names the server by its own name and links to its panel by the server id', async () => {
    world.list = [];
    world.place = [PAID];
    await mount(overview(onPaid()));
    const a = await screen.findByRole('link', { name: /Bright Lynx/ }, { timeout: T });
    expect(a.getAttribute('href')).toContain(`server=${PAID_ID}`);
    expect(screen.queryByRole('link', { name: new RegExp(HOST) })).toBeNull();
  });

  it('before the paid server is known: the slice\'s own name from the row, linked by the id', async () => {
    world.list = [];
    await mount(overview(onPaid()));
    const a = await screen.findByRole('link', { name: /Bright Lynx/ }, { timeout: T });
    expect(a.getAttribute('href')).toContain(`server=${PAID_ID}`);
  });

  it('a whole machine listed under the host\'s name is not taken for the paid server (found by id only)', async () => {
    world.list = [srv({ id: 'dddddddddddddddddddddd01', name: HOST })];
    await mount(overview(onPaid()));
    const a = await screen.findByRole('link', { name: /Bright Lynx/ }, { timeout: T });
    expect(a.getAttribute('href')).toContain(`server=${PAID_ID}`);
    expect(screen.queryByRole('link', { name: new RegExp(HOST) })).toBeNull();
  });
});

describe('serverShown (the Overview and the computer\'s head)', () => {
  it('the found server\'s name (same id only), else the slice\'s own name, else the row\'s; the link by id, by name without one', () => {
    expect(serverShown(onPaid(), { ...PAID, displayName: 'Denver Lab' })).toEqual({ name: 'Denver Lab', href: expect.stringContaining(`server=${PAID_ID}`) });
    expect(serverShown(onPaid(), srv({ id: 'dddddddddddddddddddddd01', name: HOST })).name).toBe('Bright Lynx');
    expect(serverShown(onPaid(), undefined)).toEqual({ name: 'Bright Lynx', href: expect.stringContaining(`server=${PAID_ID}`) });
    expect(serverShown(onPaid({ subserver_name: null }), undefined).name).toBe('Bright Lynx');
    expect(serverShown(onPaid({ subserver_name: null, server: { name: HOST } }), undefined).name).toBe('Bright Lynx');
    const noId: Computer = { ...onPaid({ subserver_name: null, server_id: undefined, server_display_name: null }), server: { name: HOST, paid_subserver: true } };
    expect(serverShown(noId, srv({ id: 'x1', name: HOST }))).toEqual({ name: 'Paid', href: null });
    const none: Computer = { ...noId, server: undefined, server_name: undefined };
    expect(serverShown(none, undefined)).toEqual({ name: 'Server', href: null });
  });
});

describe('Get a computer on a paid plan\'s server: the KVM switch', () => {
  it('cannot be turned on, and says it needs a bare-metal server', async () => {
    await renderPage(page, { path: '/computers?get=1', state: 'paidOnly' });
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 20000 });
    await within(d).findByRole('button', { name: /Bright Lynx/ }, { timeout: 20000 });
    await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
    await toPlace(d, strings['create.two.start']);
    const sw = within(d).getByRole('switch', { name: strings['create.kvm'] });
    expect(sw.matches(':disabled, [aria-disabled="true"]')).toBe(true);
    expect(within(d).getByText(strings['create.error.kvmShared'])).toBeInTheDocument();
    expect(within(d).queryByText(strings['create.kvmHelp'])).toBeNull();
    // The RAM disk is the other way round: shared hardware has one.
    const ram = within(d).getByRole('switch', { name: strings['create.ramdisk'] });
    expect(ram).toBeChecked();
    expect(ram).toBeEnabled();
    expect(ram).toHaveAccessibleDescription(strings['create.ramdiskHelp']);
  }, 40000);
});

describe('Get a computer on a rented server: the RAM disk switch', () => {
  it('is off and greyed out with the reason, and comes back on with a server that has one', async () => {
    // The shared sample world: a machine of its own, a paid plan with room and a full free server.
    await renderPage(page, { path: '/computers?get=1', state: 'world' });
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 20000 });
    // The dropdown shows the picked server; its list opens over the form. A full server can't be picked: it says so beside its name.
    const pick = async (name: RegExp) => {
      await userEvent.click(await within(d).findByRole('button', { name: /Swift Otter|Bright Lynx/ }, { timeout: 20000 }));
      expect(await screen.findByRole('option', { name: /Vivid Hawk\s+This server is full/ })).toBeInTheDocument();
      await userEvent.click(await screen.findByRole('option', { name }));
      await waitFor(() => expect(screen.queryByRole('option')).toBeNull());
    };
    await pick(/Swift Otter/);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
    await toPlace(d, strings['create.two.start']);
    const ram = () => within(d).getByRole('switch', { name: strings['create.ramdisk'] });
    expect(ram()).toBeDisabled();
    expect(ram()).not.toBeChecked();
    // What it is, then why it is off here.
    expect(ram()).toHaveAccessibleDescription(`${strings['create.ramdiskHelp']} ${strings['ramdisk.rented']}`);
    // The server is picked on the first step: back there, and in again.
    await userEvent.click(within(d).getByRole('button', { name: strings['create.backToFirst'] }));
    await pick(/Bright Lynx/);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
    await toPlace(d, strings['create.two.start']);
    expect(ram()).toBeEnabled();
    expect(ram()).toBeChecked();
    expect(ram()).toHaveAccessibleDescription(strings['create.ramdiskHelp']);
  }, 60000);
});

describe('a paid plan\'s server is named by its own name in the list and on the cards', () => {
  it('the list\'s server label: the placement server with that id, never the machine\'s name', async () => {
    world.list = [srv({ id: 'dddddddddddddddddddddd01', name: HOST })];
    world.place = [PAID];
    await mount(<OwnServerLabel computer={onPaid({ subserver_name: null })} />);
    expect(await screen.findByText('Bright Lynx', undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText(HOST)).toBeNull();
  });

  it('before the paid server is known: the slice\'s own name the row gives', async () => {
    world.list = [];
    await mount(<OwnServerLabel computer={onPaid()} />);
    expect(await screen.findByText('Bright Lynx', undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText(HOST)).toBeNull();
  });

  it('a card names its server by the server\'s own name', async () => {
    world.list = [];
    world.place = [PAID];
    await mount(<ComputerCard computer={onPaid({ subserver_name: null, server: { ...onPaid().server, city: '' , country_name: '' } })} projects={undefined} realms={undefined} caps="all" current={false} op={undefined} usage={undefined} showUsage={false} server={PAID} onAction={() => {}} check={null} menu={null} />);
    const where = await screen.findByTitle(new RegExp('Bright Lynx'), undefined, { timeout: T });
    expect(where).toHaveTextContent('Bright Lynx');
    expect(screen.queryByText(HOST)).toBeNull();
  });
});

describe('the computers list on a paid plan\'s server', () => {
  const rows = (): Computer[] => [
    onPaid({ id: 'eeeeeeeeeeeeeeeeeeeeee01', name: 'paid-box', subserver_name: null }),
    { ...base, id: 'eeeeeeeeeeeeeeeeeeeeee02', name: 'metal-box', server_id: 'ffffffffffffffffffffff01', server_name: 'g-1', subserver_name: null, server: { ...(base.server ?? {}), id: 'ffffffffffffffffffffff01', name: 'g-1', paid_subserver: false, is_free: false } },
  ];
  const list = () => <ComputersList computers={rows()} projects={[]} realms={[]} caps="all" currentId={undefined} loading={false} error={null} onRetry={() => {}} ops={{}} usage={undefined} servers={[]} onAction={() => {}} onBulk={() => {}} empty={null} />;

  it('the Server cell names it by its own name, and a search for that name finds the row', async () => {
    localSetting('hub.v3.table.present.machines').set('list');
    world.list = [];
    world.place = [PAID];
    const router = createRouter({ routeTree: createRootRoute({ component: list }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
    await act(async () => {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      await router.load();
    });
    expect(await screen.findByText('Bright Lynx', undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText(HOST)).toBeNull();
    await userEvent.type(screen.getByRole('searchbox'), 'Bright Lynx');
    expect(await screen.findByText('paid-box', undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByText('metal-box')).toBeNull();
  });

  it('a paid server with no own name known: no name at all, never the machine\'s', async () => {
    world.list = [];
    world.place = [];
    await mount(<ServerLabel computer={onPaid({ subserver_name: null })} name={serverShown(onPaid({ subserver_name: null }), undefined).name} />);
    expect(screen.queryByText(HOST)).toBeNull();
  });
});

describe('the flag beside a server\'s name', () => {
  // The Hub's own list holds none of these: the words come from the computer itself.
  const ashburn = onPaid({ server: { ...onPaid().server, city: 'Ashburn', region: 'Virginia', country: 'US', country_name: 'United States' } as Computer['server'] });

  const singapore = onPaid({ server: { ...onPaid().server, city: 'Singapore', country: 'SG', country_name: 'Singapore' } as Computer['server'] });
  const said = () => screen.getAllByRole('img').map((x) => x.getAttribute('aria-label'));

  it('says the whole place, only the rest of it where the city stands beside it, and nothing where nothing is left to say', async () => {
    world.list = [];
    world.place = [];
    await mount(<><ServerLabel computer={ashburn} place={false} name="one" /><ServerLabel computer={ashburn} place={false} cityUnder name="two" /><ServerLabel computer={ashburn} place={false} name="Free server · Ashburn" /><ServerLabel computer={ashburn} name="three" /><ServerLabel computer={ashburn} cityOnly name="" /><ServerLabel computer={singapore} name="four" /></>);
    expect(await screen.findByText('four', undefined, { timeout: T })).toBeInTheDocument();
    expect(said()).toEqual(['Ashburn, US East', 'US East', 'US East', 'US East', 'US East']);
  });

  it('on a computer\'s card the city stands beside the flag, so it says the rest', async () => {
    world.list = [];
    world.place = [];
    await mount(<ComputerCard computer={ashburn} projects={undefined} realms={undefined} caps="all" current={false} op={undefined} usage={undefined} showUsage={false} onAction={() => {}} check={null} menu={null} />);
    expect(await screen.findByRole('img', { name: 'US East' }, { timeout: T })).toBeInTheDocument();
  });

  it('in the computer\'s facts too', async () => {
    world.list = [];
    world.place = [];
    await mount(<Overview c={ashburn} projects={undefined} realms={undefined} usageOn={false} onUsageOn={() => {}} canStart={false} onStart={() => {}} />);
    expect((await screen.findAllByRole('img', { name: 'US East' }, { timeout: T })).length).toBeGreaterThan(0);
  });
});

describe('a paid plan\'s server whose own name is not known yet', () => {
  const unnamed = (): Computer => onPaid({ subserver_name: null, server_display_name: null, server: { ...onPaid().server, display_name: null, city: 'Singapore', country_name: 'Singapore' } });

  it('the card still shows where it is, with no server name', async () => {
    world.list = [];
    world.place = [];
    await mount(<ComputerCard computer={unnamed()} projects={undefined} realms={undefined} caps="all" current={false} op={undefined} usage={undefined} showUsage={false} onAction={() => {}} check={null} menu={null} />);
    expect(await screen.findByText(strings['card.location'], undefined, { timeout: T })).toBeInTheDocument();
    // Its place once: there is no name to stand beside it.
    expect(screen.getAllByText(/Singapore/)).toHaveLength(1);
    expect(screen.queryByText(HOST)).toBeNull();
  });

  it('the Overview still links to its panel by id, named "Server"', async () => {
    world.list = [];
    world.place = [];
    await mount(<Overview c={unnamed()} projects={undefined} realms={undefined} usageOn={false} onUsageOn={() => {}} canStart={false} onStart={() => {}} />);
    const a = await screen.findByRole('link', { name: /Paid · Singapore/ }, { timeout: T });
    expect(a.getAttribute('href')).toContain(`server=${PAID_ID}`);
    expect(screen.queryByText(HOST)).toBeNull();
  });

  it('with no id at all, a server found by the machine\'s name is not taken for it', () => {
    const noIds: Computer = { ...unnamed(), server_id: undefined, server: { ...unnamed().server, id: undefined } };
    expect(serverShown(noIds, srv({ id: 'm9', name: HOST })).name).toBe('Paid · Singapore');
  });
});

describe('the list\'s Server filter and the copy pickers name a paid plan\'s server by its own name', () => {
  const unnamed = (): Computer => onPaid({ subserver_name: null, server_display_name: null, server: { ...onPaid().server, display_name: null, city: 'Singapore' } });

  it('the filter option: the placement server\'s name by id, else the place, never the machine\'s', () => {
    const metal: Computer = { ...base, id: 'eeeeeeeeeeeeeeeeeeeeee03', server_id: 'ffffffffffffffffffffff01', server: { ...(base.server ?? {}), id: 'ffffffffffffffffffffff01', name: 'g-1' } };
    expect(serverFilterOptions([onPaid({ subserver_name: null }), metal], [PAID], 'Server')).toEqual([{ key: PAID_ID, name: 'Bright Lynx' }, { key: 'ffffffffffffffffffffff01', name: base.server_display_name }]);
    expect(serverFilterOptions([unnamed()], [], 'Server')).toEqual([{ key: PAID_ID, name: 'Paid · Singapore' }]);
    expect(serverFilterOptions([onPaid({ subserver_name: null, server: { ...onPaid().server, city: '', country_name: '' } })], [], 'Server')).toEqual([{ key: PAID_ID, name: 'Bright Lynx' }]);
  });

  it('the copy pickers\' server words: own name, else the place', () => {
    expect(serverWordsOf(onPaid(), undefined)).toBe('Bright Lynx');
    expect(serverWordsOf(unnamed(), undefined)).toBe('Paid · Singapore');
    expect(serverWordsOf(onPaid({ subserver_name: null }), PAID)).toBe('Bright Lynx');
  });
});
