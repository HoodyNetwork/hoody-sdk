// "Your access rules keep this Hub out": the words, the grouping and the way out, wherever a failed read is shown. With the sample
// world behind a stand-in for the proxy (core/fixtures.edge.ts).
// drawn: which reason, buttons and grouping stand in the place of a failed read is what the kit part draws, and nothing else tells it
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, defineRoute, fixtureWorld } from '@core';
import { fixtureSession } from '@core/fixture-boot';
import { bootFixtureCore } from '@core/fixture-boot';
import { edgeWorld, type EdgeScene, type EdgeWorld } from '@core/fixtures.edge';
import { webHostEnv } from '@core/host-env';
import { computersPage } from '@core/power';
import { rulesChanged } from '@core/shut-out';
import { answers, reply, type FixtureRule } from '@core/transport';
import { ShellDataProvider } from '../../shell/context';
import { Band } from '../states/Band';
import { ErrorState } from '../states/States';
import { ComputerReads } from './ComputerReads';
import { ShutOutState } from './ShutOut';
import { UnreadComputers, type UnreadComputer } from './UnreadComputers';

const nav = vi.hoisted(() => ({ go: vi.fn(), page: true }));
vi.mock('../nav', async (real) => ({ ...(await real<object>()), useGo: () => nav.go }));
vi.mock('../../shell/pageLinks', async (real) => ({ ...(await real<object>()), usePageLink: (id: string) => (nav.page ? { kind: 'hub', href: `/${id}` } : null) }));

const agent = defineRoute({ method: 'GET', path: '/shut-notice-test', scope: 'agent', realm: 'none' });
let world: EdgeWorld;
const computer = (id: string) => fixtureWorld.computers.find((c) => c.id === id)!;
async function refused(scene: EdgeScene, rules: readonly FixtureRule[] = []): Promise<{ id: string; name: string; error: unknown }[]> {
  world = edgeWorld(scene);
  bootFixtureCore({ edge: world, rules: [...rules, reply(agent, answers.ok({}))] });
  await computersPage.fetch();
  return Promise.all(world.computers.map(async (id) => ({
    id, name: computer(id).name,
    error: await api(agent, { target: { project: { id: world.project }, container: { id, server_name: computer(id).server_name } } }).then(() => null, (e: unknown) => e),
  })));
}
const shell = (n: ReactNode) => <ShellDataProvider value={{ realms: [], realmId: 'all', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }}>{n}</ShellDataProvider>;
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); });
const words = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ');

afterEach(() => { cleanup(); nav.go.mockReset(); nav.page = true; });

it('in a small place it is one line that wraps, as a failed read there: the reason and the way on', async () => {
  const [row] = await refused('one');
  render(shell(<ErrorState size="compact" title="Couldn't load" error={row!.error} />));
  await settle();
  const line = screen.getByRole('alert');
  expect(line).toHaveTextContent(`Your access rules keep this Hub out of ${row!.name}.`);
  expect(line).not.toHaveTextContent("Couldn't load");
  expect(line).not.toHaveAttribute('data-empty-compact');
  expect(within(line).getByRole('button', { name: 'Look at the rules' })).toBeInTheDocument();
});

describe('the one row of a list for the computers it could not read', () => {
  const row = (r: { id: string; name: string }): UnreadComputer => ({ id: r.id, name: r.name, reason: 'noAnswer', href: '/x' });
  it('says the reason where it is the only fault, and its panel leads to the rules and offers no Refresh for them', async () => {
    const rows = await refused('six');
    render(shell(<UnreadComputers computers={[...rows.map(row), { id: 'z', name: 'zinc', reason: 'off', href: '/z' }]} place="menu" />));
    await settle();
    await userEvent.click(screen.getByRole('button', { name: 'Your access rules keep this Hub out of 6 computers.' }));
    const panel = within(await screen.findByRole('dialog'));
    expect(words()).toContain('Computers: atlas, borealis, cedar, fjord, granite, and harbor');
    expect(panel.getByRole('link', { name: 'zinc' })).toBeInTheDocument();
    expect(panel.queryByRole('link', { name: 'atlas' })).toBeNull();
    await userEvent.click(panel.getByRole('button', { name: 'Look at the rules' }));
    expect(nav.go).toHaveBeenCalledWith(expect.stringContaining('win=project-rules'));
  });
  it('a computer that did not start does not take the reason off the row; the panel lists it', async () => {
    const rows = await refused('six');
    render(shell(<UnreadComputers computers={[...rows.map(row), { id: 'z', name: 'zinc', reason: 'attention', href: '/z' }]} place="menu" />));
    await settle();
    await userEvent.click(screen.getByRole('button', { name: 'Your access rules keep this Hub out of 6 computers.' }));
    expect(within(await screen.findByRole('dialog')).getByRole('link', { name: 'zinc' })).toBeInTheDocument();
  });
  it('another computer that is only silent: the row counts all, the panel still gives the reason', async () => {
    const rows = await refused('six');
    render(shell(<UnreadComputers computers={[...rows.map(row), row({ id: 'z', name: 'zinc' })]} />));
    await settle();
    await userEvent.click(screen.getByRole('button', { name: '7 computers could not be read' }));
    await screen.findByRole('dialog');
    expect(words()).toContain('Your access rules keep this Hub out of 6 computers.');
  });
});

describe('a Hub opened from disk, which gets no answer it can read', () => {
  // location.origin there: "null" in Firefox, "file://" in Chromium and Safari.
  async function silent(origin: string): Promise<{ id: string; name: string; error: unknown }[]> {
    vi.spyOn(webHostEnv, 'pageAddress', 'get').mockReturnValue({ origin, pathname: '/hub.html', search: '', protocol: origin.startsWith('https') ? 'https:' : 'file:' });
    world = edgeWorld('one');
    bootFixtureCore({ edge: { ...world, toProgram: () => ({ network: true }) }, rules: [reply(agent, answers.ok({}))] });
    await computersPage.fetch();
    return Promise.all(world.computers.map(async (id) => ({
      id, name: computer(id).name,
      error: await api(agent, { target: { project: { id: world.project }, container: { id, server_name: computer(id).server_name } } }).then(() => null, (e: unknown) => e),
    })));
  }
  afterEach(() => { vi.restoreAllMocks(); });
  it.each(['null', 'file://'])('origin %s: the rules give the reason, also where the page calls it "no answer" itself', async (origin) => {
    const rows = await silent(origin);
    render(shell(<ComputerReads failures={rows.map((r) => ({ ...r, reason: 'unreachable' as const, retry: vi.fn() }))} />));
    await settle();
    expect(words()).toContain(`Your access rules keep this Hub out of ${rows[0]!.name}.`);
    expect(screen.getByRole('button', { name: 'Look at the rules' })).toBeInTheDocument();
  });
  it('at a web address no answer stays no answer', async () => {
    const rows = await silent('https://api.example.com');
    render(shell(<ComputerReads failures={rows.map((r) => ({ ...r, reason: 'unreachable' as const, retry: vi.fn() }))} />));
    await settle();
    expect(words()).not.toContain('Your access rules');
  });
});

describe('six computers that one project keeps shut', () => {
  it('is one notice: how many, which project, which group, which computers have rules of their own', async () => {
    const rows = await refused('six');
    render(shell(<ComputerReads failures={rows.map((r) => ({ ...r, retry: vi.fn() }))} />));
    await settle();
    expect(words()).toContain('Your access rules keep this Hub out of 6 computers.');
    expect(words()).toContain('Project “Home base” lets only the group “admin” in. borealis and granite also have rules of their own.');
    expect(words()).toContain('Computers: atlas, borealis, cedar, fjord, granite, and harbor');
    expect(document.querySelectorAll('[data-computer-reads]')).toHaveLength(1);
  });

  it('"Only my IP" after the address changed: the notice names the address that gets in', async () => {
    const rows = await refused('moved');
    render(shell(<ComputerReads failures={rows.map((r) => ({ ...r, retry: vi.fn() }))} />));
    await settle();
    expect(words()).toContain('The rule is set on the computer itself. It lets only the address 203.0.113.9 in.');
    expect(screen.getByRole('button', { name: 'Look at the rules' })).toBeInTheDocument();
  });

  it('names the address that gets in, and never a website open to everyone as one', async () => {
    const rows = await refused('six');
    const site = { 'hub-open': { type: 'ip', range: '0.0.0.0/0' } }, opens = { 'hub-open': { http: [8080] } };
    world.saveProject((d) => ({ ...d, groups: { ...site, 'hub-my-ip': { type: 'ip', range: '203.0.113.9/32' } }, permissions: { ...opens, 'hub-my-ip': { '*': true, logs: true } } }));
    render(shell(<ComputerReads failures={rows.map((r) => ({ ...r, retry: vi.fn() }))} />));
    await settle();
    expect(words()).toContain('Project “Home base” lets only the address 203.0.113.9 in.');
    world.saveProject((d) => ({ ...d, groups: site, permissions: opens }));
    act(() => rulesChanged({ project: world.project }));
    await settle();
    expect(words()).toContain('Project “Home base” opens only some websites to everyone. It lets nobody in to the rest.');
    expect(words()).not.toContain('hub-open');
  });

  it('offers no useless retry, and the way to the project’s rules', async () => {
    const rows = await refused('six');
    render(shell(<ComputerReads failures={rows.map((r) => ({ ...r, retry: vi.fn() }))} />));
    await settle();
    expect(screen.queryByRole('button', { name: /try again|retry/i })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Look at the rules' }));
    expect(nav.go).toHaveBeenCalledWith('/computers/projects?psel=Home%20base.0001&win=project-rules');
  });

  it('leaves every other failure as it was, with its own retry', async () => {
    const rows = await refused('six');
    const again = vi.fn();
    render(shell(<ComputerReads failures={[...rows, { id: 'x', name: 'ember', reason: 'timeout', retry: again }]} />));
    await settle();
    expect(document.querySelectorAll('[data-computer-reads]')).toHaveLength(2);
    expect(words()).toContain('ember: The request took too long.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('says that it is shut out at once, and the rest when it is read', async () => {
    const rows = await refused('six');
    render(shell(<ComputerReads failures={rows} />));
    expect(words()).toContain('Access rules keep this Hub out of 6 computers.');
    expect(words()).not.toContain('Your access rules');
    await settle();
    expect(words()).toContain('Your access rules keep this Hub out of 6 computers.');
  });
});

describe('the same words wherever one read failed', () => {
  it('an error state, a band and an empty place', async () => {
    const [row] = await refused('one');
    const again = vi.fn();
    render(shell(<><ErrorState title="Couldn't read the folder" error={row!.error} onRetry={again} /><Band error={row!.error} actions={<button onClick={again}>Try again</button>}>Showing what we read before</Band><ShutOutState computers={[{ computer: row!.id }]} /></>));
    await settle();
    expect(screen.getAllByText(/Your access rules keep this Hub out of atlas\./)).toHaveLength(3);
    expect(words()).not.toContain("Couldn't read the folder");
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Look at the rules' })).toHaveLength(3);
  });

  it('a rule of the computer itself opens the computer’s permissions', async () => {
    const [row] = await refused('own');
    render(shell(<ErrorState error={row!.error} />));
    await settle();
    expect(words()).toContain('The rule is set on the computer itself. It lets only the group “admin” in.');
    await userEvent.click(screen.getByRole('button', { name: 'Look at the rules' }));
    expect(nav.go.mock.calls[0]?.[0]).toMatch(/^\/computers\?sel=atlas[^&]*&tab=permissions$/);
  });

  it('links switched off, and a hook that refuses, each say so', async () => {
    const off = await refused('off');
    const v = render(shell(<ComputerReads failures={off} />));
    await settle();
    expect(words()).toContain("The web addresses of 2 computers are switched off, so this Hub can't open their programs.");
    v.unmount();
    const [hook] = await refused('script');
    render(shell(<ErrorState error={hook!.error} />));
    await settle();
    expect(words()).toContain('A hook on the web address refuses this Hub.');
  });
});

describe('once the computer let the Hub in', () => {
  it('says nothing of the reason any more and reads again by itself, once', async () => {
    const [row] = await refused('one');
    const again = vi.fn(), listAgain = vi.fn();
    render(shell(<><ErrorState error={row!.error} onRetry={again} /><ComputerReads failures={[{ ...row!, retry: listAgain }]} /></>));
    await settle();
    expect(again).not.toHaveBeenCalled();
    world.saveProject((d) => ({ ...d, default: 'allow' }));
    await act(async () => { await api(agent, { target: { project: { id: world.project }, container: { id: row!.id, server_name: computer(row!.id).server_name } } }); });
    await settle();
    expect(words()).not.toMatch(/keep(s)? (this|the) Hub out/);
    expect(again).toHaveBeenCalledTimes(1);
    expect(listAgain).toHaveBeenCalledTimes(1);
  });
});

describe('who can’t change the rules gets a sentence and no button', () => {
  it('somebody else’s project', async () => {
    const rows = await refused('member');
    render(shell(<ComputerReads failures={rows} />));
    await settle();
    expect(words()).toContain('Access rules keep this Hub out of 6 computers.');
    expect(words()).toContain('Only the owner of project “Home base” can let this Hub in.');
    expect(within(document.body).queryAllByRole('button')).toEqual([]);
  });

  it('an access key', async () => {
    const rows = await refused('six', [fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read'] })]);
    render(shell(<ComputerReads failures={rows} />));
    await settle();
    expect(words()).toContain('This sign-in uses an access key. Only the owner of the project can let this Hub in, from their own account.');
    expect(within(document.body).queryAllByRole('button')).toEqual([]);
  });

  it('a Hub without the Computers page has no dead button either', async () => {
    nav.page = false;
    const rows = await refused('six');
    render(shell(<ComputerReads failures={rows} />));
    await settle();
    expect(screen.queryByRole('button', { name: 'Look at the rules' })).toBeNull();
  });
});

it('rules that could not be read: said, with one retry that reads the rules and nothing else', async () => {
  const rows = await refused('six');
  const { hoody } = world;
  world.hoody = (r) => (r.path.endsWith('/proxy/permissions') ? { status: 500, body: { error: 'SERVER_ERROR' } } : hoody(r));
  render(shell(<ComputerReads failures={rows} />));
  await settle();
  expect(words()).toContain("The Hub couldn't read the rules.");
  const before = world.calls.length;
  world.hoody = hoody;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await settle();
  expect(words()).toContain('Project “Home base” lets only the group “admin” in.');
  expect(world.calls.length).toBe(before);
});
