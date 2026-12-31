// Where the room upgrade shows on the Computers list and detail. The summary strip's slots,
// an opened computer in the browser beside the room on its server, the terminal's Overview beside the size (its first size figure,
// CPU) or under the usage, never both, a card only near or full and the create form's quiet line. The server each place reads is set per test; who may see the piece is the kit's gate.
import { definePage } from '@kit';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { links as billingLinks } from '../billing/links';
import { computers } from './fixtures';
import { handleOf, serverKey, serverLabel } from './logic';
import page from './page';
import { ComputerCard } from './parts/ComputerCard';
import { CreateDrawer } from './parts/CreateDrawer';
import { Overview } from './parts/Overview';
import { StatStrip } from './parts/StatStrip';
import { CPU_UPGRADE_READS } from './parts/upgrade';
import strings from './strings.en.json';
import type { Computer, Server, Usage } from './types';
import type { useServerOf as UseServerOf } from './parts/useServerOf';
import { findWhere, whereFact, whereWords } from './usage.testing';

const world = vi.hoisted(() => ({
  server: undefined as Server | undefined,
  /** True: the Overview reads its server through the real hook (from `servers`), not `server`. */
  realServer: false,
  usage: undefined as Usage | undefined,
  usageState: { isPending: false, isError: false },
  servers: undefined as Server[] | undefined,
}));
vi.mock('./parts/useServerOf', async (orig) => {
  const real = await orig<{ useServerOf: typeof UseServerOf }>();
  return {
    useServerOf: (c: Computer) => {
      const found = real.useServerOf(c);
      return world.realServer ? found : world.server;
    },
  };
});
vi.mock('./data', async (orig) => {
  const data = await orig<Record<string, unknown>>();
  const useServers = data.useServers as () => unknown;
  const usePlaceServers = data.usePlaceServers as () => unknown;
  return {
    ...data,
    useUsage: () => ({ data: world.usage, ...world.usageState, refetch: async () => undefined }),
    // The test of the real server hook sets the list's servers; other tests keep the fixtures.
    // The real hooks always run (hook order), and a set value replaces their answer.
    useServers: () => {
      const real = useServers();
      return world.servers ? { data: world.servers, isPending: false, isError: false, error: null, refetch: async () => undefined } : real;
    },
    // The pickers and the list's server lookups read the servers through usePlaceServers (the list plus paid plans).
    usePlaceServers: () => {
      const real = usePlaceServers();
      return world.servers ? { data: world.servers, isPending: false, isError: false, error: null, refetch: async () => undefined } : real;
    },
  };
});
afterEach(() => {
  world.server = undefined;
  world.realServer = false;
  world.usage = undefined;
  world.usageState = { isPending: false, isError: false };
  world.servers = undefined;
});

const T = 8000;
const srv = (x: Partial<Server>): Server => ({ id: 's1', name: 'node-1', place: '', cpu: 4, ram: 8, disk: 100, free: false, days: 30, status: 'active', cap: { used: 1, max: 4 }, kind: 'subserver', ...x });
/** A sample whose CPU was at `pct` in the last `reads` reads (by default long enough for the upgrade). */
const use = (pct: number, reads = CPU_UPGRADE_READS): Usage => ({ cpu: pct, cpuHighReads: pct >= 75 ? reads : 0, mem: { used: 1, total: 8 }, disk: { used: 1, total: 100 }, at: '2026-11-03T00:00:00Z' });
const link = (label: string) => screen.queryByRole('link', { name: new RegExp(label) });
const room = () => link(strings['srv.upgrade']);
const power = () => link(strings['ov.upgrade']);

async function mount(node: ReactNode) {
  const Harness = () => <>{node}</>;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers' });
}

describe('the summary strip\'s slots', () => {
  it('a free slice among the servers: the quiet link to the plans, under the slots', async () => {
    await mount(<StatStrip computers={computers} servers={[srv({ free: true, kind: 'free' })]} />);
    await screen.findByText(strings['strip.slots'], undefined, { timeout: T });
    expect(room()).toHaveAttribute('data-upgrade', 'quiet');
    // The page router is hash-based here, so the link carries the billing path after its #.
    expect(room()?.getAttribute('href')).toContain(billingLinks.plans);
  });

  it('paid slices below 75 %: none', async () => {
    await mount(<StatStrip computers={computers} servers={[srv({ cap: { used: 2, max: 4 } })]} />);
    await screen.findByText(strings['strip.slots'], undefined, { timeout: T });
    expect(room()).toBeNull();
  });

  it('a full shared server beside an empty whole machine: the shown 4 of 44 and the link agree (no "Full")', async () => {
    await mount(<StatStrip computers={computers} servers={[srv({ cap: { used: 4, max: 4 } }), srv({ id: 'm', name: 'metal-1', kind: 'metal', cap: { used: 0, max: 40 } })]} />);
    await screen.findByText(strings['strip.slots'], undefined, { timeout: T });
    expect(screen.getByText(strings['srv.capOf'].replace('{{used}}', '4').replace('{{max}}', '44'))).toBeInTheDocument();
    expect(room()).toBeNull();
  });

  it('paid slices at 75 %: near', async () => {
    await mount(<StatStrip computers={computers} servers={[srv({ cap: { used: 3, max: 4 } })]} />);
    await screen.findByText(strings['strip.slots'], undefined, { timeout: T });
    expect(room()).toHaveAttribute('data-upgrade', 'near');
  });
});

describe('an opened computer in the browser: one link, beside the room on its server ("Where it runs")', () => {
  const c = computers.find((x) => x.status === 'running') ?? computers[0]!;
  const free = srv({ free: true, kind: 'free' });
  const links = () => screen.getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) });
  async function open(usage: boolean): Promise<HTMLElement> {
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}` });
    const section = await findWhere();
    if (usage) await userEvent.click(within(section).getByRole('button', { name: whereWords['where.usage'] }));
    return section;
  }

  it.each([
    ['a free slice, usage not shown: quiet', free, undefined, 'quiet'],
    ['a free slice, all below 75 %: quiet', free, use(40), 'quiet'],
    ['a free slice at 80 %: near', free, use(80), 'near'],
    ['a CPU peak seen in fewer reads: still quiet', free, use(80, CPU_UPGRADE_READS - 1), 'quiet'],
    ['a paid slice, memory at 75 % or more needs no second read: near', srv({}), { ...use(10), mem: { used: 7, total: 8 } }, 'near'],
  ] as const)('%s', async (_, server, usage, prominence) => {
    world.server = server;
    world.usage = usage;
    const section = await open(usage !== undefined);
    if (usage) expect(await within(section).findByRole('meter', { name: strings['usage.cpu'].replace('{{pct}}', String(usage.cpu)) }, { timeout: T })).toBeInTheDocument();
    expect(within(whereFact(section, 'where.space')).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', prominence);
    expect(links()).toHaveLength(1);
  }, 60_000);

  it('a failed read that keeps an old reading at 80 %: the error shows, and the link is quiet', async () => {
    world.server = free;
    world.usage = use(80);
    world.usageState = { isPending: false, isError: true };
    const section = await open(true);
    expect(await within(section).findByText(strings['usage.failed'], undefined, { timeout: T })).toBeInTheDocument();
    expect(within(whereFact(section, 'where.space')).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'quiet');
    expect(links()).toHaveLength(1);
  }, 60_000);

  it.each([
    ['a paid slice with every meter below 75 %', srv({}), use(40)],
    ['a whole machine at 99 %', srv({ kind: 'metal' }), use(99)],
  ] as const)('%s: none', async (_, server, usage) => {
    world.server = server;
    world.usage = usage;
    const section = await open(true);
    expect(await within(section).findByRole('meter', { name: strings['usage.cpu'].replace('{{pct}}', String(usage.cpu)) }, { timeout: T })).toBeInTheDocument();
    expect(power()).toBeNull();
  }, 60_000);

  // All computers shows how full a computer is, without the link: the offer stands on the opened computer.
  it('through the real server hook: a computer at 90 % on a free slice shows near', async () => {
    world.realServer = true;
    world.servers = [srv({ id: serverKey(c), name: serverLabel(c).name, free: true, kind: 'free' })];
    world.usage = use(90);
    const section = await open(true);
    await waitFor(() => expect(within(whereFact(section, 'where.space')).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'near'), { timeout: T });
  }, 60_000);
});

// The terminal's Overview (parts/Overview.tsx), the same rules at its own place.
describe('the Overview, one place only', () => {
  const c = computers.find((x) => x.status === 'running') ?? computers[0]!;
  const overview = (usageOn: boolean) => <Overview c={c} projects={undefined} realms={undefined} usageOn={usageOn} onUsageOn={() => {}} canStart={false} onStart={() => {}} />;
  // The words after the number of cores: "4 dedicated cores".
  const CPU = /^((dedicated )?cores?|vCPU)$/;
  /** The figure's phrase and what stands under it. */
  const sizeRow = () => screen.getByText(CPU).parentElement!.parentElement as HTMLElement;
  const usageSection = () => screen.getByRole('heading', { name: strings['ov.status'] }).closest('#status') as HTMLElement;

  it('a free slice: quiet, beside Size', async () => {
    world.server = srv({ free: true, kind: 'free' });
    await mount(overview(false));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(sizeRow()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'quiet');
    expect(screen.getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveLength(1);
    // Under the phrase, never between the number and its word.
    expect(screen.getByText(CPU).parentElement).toHaveTextContent(/^\d+ (dedicated cores?|cores?|vCPU)$/);
  });

  it('a usage tile at 75 % or more moves it under the tiles, near, and Size no longer has it', async () => {
    world.server = srv({ free: true, kind: 'free' });
    world.usage = use(80);
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(usageSection()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'near');
    expect(within(sizeRow()).queryByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toBeNull();
    expect(screen.getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveLength(1);
  });

  it('a CPU peak seen in fewer reads: the tile shows it, the link stays quiet beside Size', async () => {
    world.server = srv({ free: true, kind: 'free' });
    world.usage = use(80, CPU_UPGRADE_READS - 1);
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(usageSection()).getByText('80%')).toBeInTheDocument();
    expect(within(sizeRow()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'quiet');
    expect(screen.getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveLength(1);
  });

  it('memory at 75 % or more needs no second read', async () => {
    world.server = srv({});
    world.usage = { ...use(10), mem: { used: 7, total: 8 } };
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(usageSection()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'near');
  });

  it('a free slice with the usage tiles shown, all below 75 %: still beside Size, not under the tiles', async () => {
    world.server = srv({ free: true, kind: 'free' });
    world.usage = use(40);
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(sizeRow()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'quiet');
    // The tiles share the Status and usage section with the size facts: the one link is the one beside the size.
    expect(screen.getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveLength(1);
  });

  it('a refetch still pending over an old reading at 80 %: the tiles are not drawn, so it stays beside Size', async () => {
    world.server = srv({ free: true, kind: 'free' });
    world.usage = use(80);
    world.usageState = { isPending: true, isError: false };
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(sizeRow()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveLength(1);
  });

  it('a failed refetch that keeps an old reading at 80 %: the error shows, and the link stays beside Size', async () => {
    world.server = srv({ free: true, kind: 'free' });
    world.usage = use(80);
    world.usageState = { isPending: false, isError: true };
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(usageSection()).getByText(strings['usage.failed'])).toBeInTheDocument();
    expect(within(sizeRow()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveLength(1);
  });

  it('through the real server hook: the server the servers read gives for this computer (a free slice) gives the quiet link', async () => {
    world.realServer = true;
    world.servers = [srv({ id: serverKey(c), name: serverLabel(c).name, free: true, kind: 'free' })];
    await mount(overview(false));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(within(sizeRow()).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'quiet');
  });

  it('a paid slice with every tile below 75 %: none', async () => {
    world.server = srv({});
    world.usage = use(40);
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(power()).toBeNull();
  });

  it('a whole machine at 99 %: none', async () => {
    world.server = srv({ kind: 'metal' });
    world.usage = use(99);
    await mount(overview(true));
    await screen.findByText(CPU, undefined, { timeout: T });
    expect(power()).toBeNull();
  });
});

describe('a computer card only near or full', () => {
  const c = computers.find((x) => x.status === 'running') ?? computers[0]!;
  // The list hands each card its server (the card reads no data of its own).
  const card = (u: Usage | null, server: Server | undefined) => <ComputerCard computer={c} projects={undefined} realms={undefined} caps="all" current={false} op={undefined} usage={u} showUsage server={server} onAction={() => {}} check={null} menu={null} />;

  it('a bar at 75 % or more: near, inside the card; one only', async () => {
    await mount(card(use(80), srv({ free: true, kind: 'free' })));
    const art = await screen.findByRole('article', { name: c.name }, { timeout: T });
    expect(within(art).getByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveAttribute('data-upgrade', 'near');
    expect(within(art).getAllByRole('link', { name: new RegExp(strings['ov.upgrade']) })).toHaveLength(1);
  });

  it('a CPU peak seen in fewer reads: the bar shows it, no link', async () => {
    await mount(card(use(100, CPU_UPGRADE_READS - 1), srv({ free: true, kind: 'free' })));
    const art = await screen.findByRole('article', { name: c.name }, { timeout: T });
    expect(within(art).getByText('100%')).toBeInTheDocument();
    expect(power()).toBeNull();
  });

  it('a free slice below 75 % gets none (never quiet on a card)', async () => {
    await mount(card(use(60), srv({ free: true, kind: 'free' })));
    await screen.findByRole('article', { name: c.name }, { timeout: T });
    expect(power()).toBeNull();
  });

  it('a server the list does not carry (yet): none', async () => {
    await mount(card(use(100), undefined));
    await screen.findByRole('article', { name: c.name }, { timeout: T });
    expect(power()).toBeNull();
  });

  it('a whole machine at 100 %: none', async () => {
    await mount(card(use(100), srv({ kind: 'metal' })));
    await screen.findByRole('article', { name: c.name }, { timeout: T });
    expect(power()).toBeNull();
  });
});

describe('the create form\'s quiet line', () => {
  const drawer = (servers: Server[]) => <CreateDrawer isOpen servers={servers} serversError={false} projects={undefined} realms={undefined} onClose={() => {}} onDone={() => {}} />;

  it('a full server among them: quiet, to the plans', async () => {
    await mount(drawer([srv({}), srv({ id: 's2', name: 'node-2', cap: { used: 4, max: 4 } })]));
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    const l = within(d).getByRole('link', { name: new RegExp(strings['srv.upgrade']) });
    expect(l).toHaveAttribute('data-upgrade', 'quiet');
    expect(l.getAttribute('href')).toContain(billingLinks.plans);
  });

  it('room on every server: none', async () => {
    await mount(drawer([srv({})]));
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    expect(within(d).queryByRole('link', { name: new RegExp(strings['srv.upgrade']) })).toBeNull();
  });
});
