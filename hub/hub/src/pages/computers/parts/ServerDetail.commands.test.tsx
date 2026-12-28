// The server control commands on a live page: the real core over a fake fetch. A reading runs through execute-command and
// each of the two reboots through its own operation, one at a time per server. A run is sent once: nothing before the
// warned confirm, a lost answer is held ("may have run", never failed, never resent), no read ever frees a hold (a fresh boot
// time proves nothing about this send), and only a person's warned Dismiss, from the change that sent it, frees it.
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { coreSource, defineRoute } from '@core';
import { boot, calls, onFetch, R1, settle, type Reply } from '@core/test/env';
import { interpolate } from '@kit';
import { pressOffline } from '@app/testing.offline';
import type { Computer, Server } from '../types';
import { useRunner } from './runner';
import { ServerDetailBody } from './ServerDetail';
import { identityOf, type RunVars } from './ServerDetail.commands.logic';
import { useRebootForced, useRebootGraceful, useRunServerCommand } from './ServerDetail.data';
import detail from './ServerDetail.strings.en.json';
import strings from '../strings.en.json';
import kitStrings from '@kit/strings.en.json';

const out = vi.hoisted(() => ({ billing: vi.fn(), plans: vi.fn(), has: { billing: true, buy: true } }));
vi.mock('./useOut', () => ({
  useOut: () => ({ ...out, has: out.has, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));
// A token session sees no commands ('account' is never part of its access).
const session = { account: true };
vi.mock('@core', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const realCan = real.useCan as (cap: string) => boolean;
  const useCan = (cap: string): boolean => {
    const held = realCan(cap);
    return cap === 'account' ? session.account : held;
  };
  return { ...real, useCan };
});

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const RID = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const UP = '1'.repeat(24);
const GRACEFUL = '2'.repeat(24);
const FORCED = '8'.repeat(24);
const row = (o: Record<string, unknown> = {}, sv: Record<string, unknown> = {}) => ({
  id: RID,
  status: 'active',
  rental_end: '2026-12-01T00:00:00.000Z',
  amount: '70.00',
  remaining_days: 38,
  server_id: SID,
  is_free_tier: false,
  server: { id: SID, name: 'node-7', display_name: 'Swift Otter', country: 'SG', city: 'Singapore', datacenter: 'SIN-DC1', is_vm: false, kvm_supported: true, specs: { cpu: { cores: 64 } }, ...sv },
  ...o,
});
const server: Server = { id: SID, name: 'node-7', displayName: 'Swift Otter', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, days: 38, status: 'active', cap: null };
const computer = (id: string, name: string, server_id: string): Computer => ({ id, name, status: 'running', project_id: 'p', server_id }) as Computer;
const computers = [computer('0123456789abcdef0000a1b2', 'atlas', SID), computer('0123456789abcdef0000c3d4', 'borealis', SID)];

const uptime = { id: UP, name: 'Uptime', slug: 'check-uptime', description: 'Get system uptime', risk_level: 'low', requires_confirmation: false, parameter_schema: null };
const graceful = { id: GRACEFUL, name: 'Graceful reboot', slug: 'reboot-graceful', description: 'Stops your running computers cleanly, then restarts the server.', risk_level: 'critical', requires_confirmation: true, cooldown_seconds: 1500, rate_limit_per_day: 10, parameter_schema: null };
const forced = { id: FORCED, name: 'Forced reboot', slug: 'reboot-forced', description: 'Restarts the server immediately; running computers are not stopped first.', risk_level: 'critical', requires_confirmation: true, cooldown_seconds: 600, rate_limit_per_day: 10, parameter_schema: null };
/** The forced reboot: the row most tests press (the one that stops everything at once). */
const reboot = forced;
const info = { id: SID, name: 'node-7', is_ready: true, rental_status: 'rented', commands_available: true };
type Kind = 'graceful' | 'forced';
const started = (kind: Kind, sid = SID): Reply => ({ status: 200, body: { data: { server_id: sid, reboot: kind, status: 'started', command_log_id: 'c'.repeat(24), started_at: '2026-11-23T10:00:00.000Z' } } });

const world = {
  rows: [row()] as unknown[],
  commands: [uptime, graceful, forced] as unknown[],
  info: info as Record<string, unknown>,
  uptime: 90_000 as number | null,
  /** The start of the test on the API's clock; runtime times are offsets from it. */
  t0: 0,
  /** When the runtime figures were collected (the API's ts); null: just now, on every read. */
  ts: null as number | null,
  runtimeStale: false,
  runtimeDown: false,
  /** Another server's runtime, by rental id: [uptime_s, ts]. */
  other: {} as Record<string, [number, number]>,
  exec: ((): Reply => ({ status: 200, body: { data: { status: 'completed', output: '{"uptime_seconds": 90000}', exit_code: 0 } } })) as () => Reply,
  reboot: ((kind: Kind): Reply => started(kind)) as (kind: Kind) => Reply,
  /** The account's computers as the list reads now (counted again at Yes). */
  list: ((): Reply => listed(computers)) as () => Reply,
};
const listed = (rows: readonly Computer[]): Reply => ({ status: 200, body: { data: { computers: rows, pagination: { totalPages: 1, total: rows.length } } } });
const serve = () =>
  onFetch((c) => {
    if (c.method === 'POST' && c.url.includes('/execute-command')) return world.exec();
    if (c.method === 'POST' && c.url.includes('/reboot/graceful')) return world.reboot('graceful');
    if (c.method === 'POST' && c.url.includes('/reboot/forced')) return world.reboot('forced');
    if (c.url.includes('/available-commands')) return { status: 200, body: { data: { commands: world.commands, server_info: world.info } } };
    if (c.url.includes('/runtime')) {
      if (world.runtimeDown) return { status: 503, body: { message: 'down' } };
      const o = Object.entries(world.other).find(([id]) => c.url.includes(id))?.[1];
      return { status: 200, body: { data: { scope: 'server', uptime_s: o ? o[0] : world.uptime, ts: new Date(o ? o[1] : (world.ts ?? Date.now())).toISOString(), cpu: { busy_pct: 1 }, mem: { pct: 4 }, storage: { pct: 7 }, stale: world.runtimeStale } } };
    }
    if (/\/computers(\?|$)/.test(c.url)) return world.list();
    return { status: 200, body: { data: world.rows } };
  });
const posts = () => calls.filter((c) => c.method === 'POST');

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};
const body = <ServerDetailBody server={server} computers={computers} whole everyone={computers} sure subs={[]} />;
const mount = async () => {
  render(<QueryClientProvider client={queryClient}>{body}</QueryClientProvider>);
  await act(flush);
};
const press = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name }));
  await act(flush);
};
const runBtn = (n: string) => interpolate(detail['sd.cmd.runNamed'], { name: n });
const gracefulBtn = detail['sd.cmd.reboot.graceful.run'];
const forcedBtn = detail['sd.cmd.reboot.forced.run'];
const restartBtn = forcedBtn;
const btnOf = (kind: Kind) => (kind === 'graceful' ? gracefulBtn : forcedBtn);
const nameOf = (kind: Kind) => (kind === 'graceful' ? graceful.name : forced.name);
const goOf = (kind: Kind) => detail[`sd.cmd.reboot.${kind}.confirm.go`];
const forcedGo = goOf('forced');
/** A Run the panel offers but will not act on: it stays focusable and says why (kit ReasonButton). */
const isOff = (el: HTMLElement) => el.getAttribute('aria-disabled') === 'true';
const held = (name: string = reboot.name) => screen.queryByText(interpolate(detail['sd.cmd.held'], { command: name, server: 'Swift Otter' }));

beforeEach(() => {
  cleanup();
  boot();
  queryClient.clear();
  out.has.billing = true;
  session.account = true;
  world.rows = [row()];
  world.commands = [uptime, graceful, forced];
  world.info = info;
  world.uptime = 90_000;
  world.t0 = Date.now();
  world.ts = null;
  world.other = {};
  world.runtimeStale = false;
  world.runtimeDown = false;
  world.exec = () => ({ status: 200, body: { data: { status: 'completed', output: '{"uptime_seconds": 90000}', exit_code: 0 } } });
  world.reboot = (kind) => started(kind);
  world.list = () => listed(computers);
  serve();
});

describe('server control', () => {
  it('lists what the API offers as actions, and a reading runs once, waits, and shows its output', async () => {
    await mount();
    expect(await screen.findByText('Get system uptime')).toBeInTheDocument();
    expect(screen.queryByText('Critical')).toBeNull();
    await press(runBtn('Uptime'));
    expect(posts()).toHaveLength(1);
    expect(posts()[0]?.url).toContain(`/servers/${SID}/execute-command`);
    expect(posts()[0]?.body).toEqual({ command_id: UP, parameters: {}, wait: true });
    expect(await screen.findByText('{"uptime_seconds": 90000}')).toBeInTheDocument();
  });

  it('a finished reading says it finished, and one that did not finish cleanly says so; neither shows the raw run status', async () => {
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.out.ok'], { command: 'Uptime' }))).toBeInTheDocument();
    expect(screen.queryByText(/completed/)).toBeNull();
    cleanup();
    queryClient.clear();
    world.exec = () => ({ status: 200, body: { data: { status: 'failed', output: 'no', exit_code: 1 } } });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.out.bad'], { command: 'Uptime' }))).toBeInTheDocument();
    expect(screen.queryByText(/failed|\?\./)).toBeNull();
  });

  it('a refusal the API gives no reason for says nothing ran and to try again later', async () => {
    world.exec = () => ({ status: 400, body: { statusCode: 400, error: 'SOMETHING_ELSE', code: 'SOMETHING_ELSE', message: 'no', data: {} } });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.refused.generic'], { command: 'Uptime' }))).toBeInTheDocument();
    expect(detail['sd.cmd.refused.generic']).toMatch(/Try again later\. Nothing was run\.$/);
  });

  it('each reboot sends nothing until its own warned confirm, which names the server and says what happens to the computers on it', async () => {
    for (const kind of ['graceful', 'forced'] as const) {
      cleanup();
      queryClient.clear();
      await mount();
      await press(btnOf(kind));
      const dialog = await screen.findByRole('alertdialog');
      expect(within(dialog).getByText(interpolate(detail[`sd.cmd.reboot.${kind}.confirm.title`], { server: 'Swift Otter' }))).toBeInTheDocument();
      expect(within(dialog).getByText(interpolate(detail[`sd.cmd.reboot.${kind}.confirm.body`], { server: 'Swift Otter' }))).toBeInTheDocument();
      expect(within(dialog).getByText(interpolate(detail['sd.cmd.confirm.on_other'], { count: 2 }))).toBeInTheDocument();
      // Which computers come back is a line of its own in the question, before the person confirms.
      expect(within(dialog).getByText(detail['sd.cmd.reboot.after'])).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: goOf(kind) })).toBeInTheDocument();
      expect(posts()).toHaveLength(0);
      await userEvent.click(within(dialog).getByRole('button', { name: (n, el) => /^(Cancel|Close)$/.test(n) && !el.hasAttribute('data-dialog-close') }));
      await act(flush);
      expect(posts()).toHaveLength(0);
    }
    // The words: what each kind does to running computers, and what happens after (automatic start), never a promise
    // that every computer comes back.
    expect(detail['sd.cmd.reboot.graceful.confirm.body']).toMatch(/stopped cleanly/);
    expect(detail['sd.cmd.reboot.forced.confirm.body']).toMatch(/not stopped first, so unsaved work in them is lost/);
    expect(detail['sd.cmd.reboot.after']).toMatch(/set to start automatically \(the default\) start again/);
    expect(detail['sd.cmd.reboot.after']).toMatch(/automatic start turned off stay stopped/);
  });

  it('a confirmed reboot is sent once to its own operation, with no command body, and its start is said in its own words', async () => {
    for (const kind of ['graceful', 'forced'] as const) {
      cleanup();
      boot();
      queryClient.clear();
      serve();
      await mount();
      await press(btnOf(kind));
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: goOf(kind) }));
      await act(flush);
      expect(posts()).toHaveLength(1);
      expect(posts()[0]?.url).toContain(`/servers/${SID}/reboot/${kind}`);
      expect(posts()[0]?.body).toBeNull();
      expect(calls.some((c) => c.url.includes('/execute-command'))).toBe(false);
      expect(await screen.findByText(interpolate(detail[`sd.cmd.reboot.${kind}.started`], { server: 'Swift Otter' }))).toBeInTheDocument();
      expect(held(nameOf(kind))).toBeNull();
    }
  });

  const sendRebootLost = async (reply: Reply, kind: Kind = 'forced') => {
    world.reboot = () => reply;
    await mount();
    await screen.findByText('Get system uptime');
    await press(btnOf(kind));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: goOf(kind) }));
    await act(flush);
  };

  it('a 200 that does not say this server started this reboot is not proof: it is held as "may have run"', async () => {
    for (const reply of [
      started('graceful'),
      started('forced', 'cccccccccccccccccccccccc'),
      { status: 200, body: { data: { server_id: SID, reboot: 'forced', status: 'queued' } } },
      { status: 200, body: { data: {} } },
    ] as Reply[]) {
      cleanup();
      boot();
      queryClient.clear();
      serve();
      await sendRebootLost(reply, 'forced');
      expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: forced.name, server: 'Swift Otter' }))).toBeInTheDocument();
      expect(screen.queryByText(interpolate(detail['sd.cmd.reboot.forced.started'], { server: 'Swift Otter' }))).toBeNull();
    }
  });

  it('a lost answer, a 5xx or the 502 SERVER_REBOOT_OUTCOME_UNKNOWN is "may have run", never failed, and nothing is sent again by Check again', async () => {
    for (const reply of [
      { status: 500, body: { message: 'x' } },
      { status: 200, network: true },
      { status: 502, body: { statusCode: 502, error: 'SERVER_REBOOT_OUTCOME_UNKNOWN', code: 'SERVER_REBOOT_OUTCOME_UNKNOWN', message: 'unknown', data: {} } },
    ] as Reply[]) {
      cleanup();
      boot();
      queryClient.clear();
      serve();
      await sendRebootLost(reply);
      expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: reboot.name, server: 'Swift Otter' }))).toBeInTheDocument();
      expect(screen.queryByText(/did not accept|did not start|Nothing was run/)).toBeNull();
      expect(isOff(screen.getByRole('button', { name: restartBtn }))).toBe(true);
      expect(isOff(screen.getByRole('button', { name: gracefulBtn }))).toBe(true);
      expect(isOff(screen.getByRole('button', { name: runBtn('Uptime') }))).toBe(true);
      await userEvent.click(screen.getByRole('button', { name: strings['held.check'] }));
      await act(flush);
      expect(posts()).toHaveLength(1);
    }
  });

  it('the hold is still there after the panel is closed and opened again, and offers no second send', async () => {
    await sendRebootLost({ status: 500, body: { message: 'x' } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: reboot.name, server: 'Swift Otter' }))).toBeInTheDocument();
    cleanup();
    await mount();
    expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: reboot.name, server: 'Swift Otter' }))).toBeInTheDocument();
    expect(isOff(screen.getByRole('button', { name: restartBtn }))).toBe(true);
    expect(posts()).toHaveLength(1);
  });

  it('only a warned Dismiss frees what no read proved, and then a new run is possible', async () => {
    await sendRebootLost({ status: 500, body: { message: 'x' } });
    await userEvent.click(await screen.findByRole('button', { name: detail['sd.cmd.stop'] }));
    const ask = await screen.findByRole('alertdialog');
    // The warning names the command and the server it concerns, not only "this".
    expect(within(ask).getByText(interpolate(detail['sd.cmd.dismiss.title'], { command: reboot.name }))).toBeInTheDocument();
    expect(within(ask).getByText(interpolate(detail['sd.cmd.dismiss.body'], { command: reboot.name, server: 'Swift Otter' }))).toBeInTheDocument();
    expect(held()).not.toBeNull();
    await userEvent.click(within(ask).getByRole('button', { name: detail['sd.cmd.stopGo'] }));
    await act(flush);
    await waitFor(() => expect(held()).toBeNull());
    expect(isOff(screen.getByRole('button', { name: restartBtn }))).toBe(false);
    expect(posts()).toHaveLength(1);
  });

  // One test per sender (each a whole mount, send and three dismiss attempts): the three together outran the 15 s test limit
  // on a loaded host.
  it.each(['reading', 'graceful', 'forced'] as const)('a hold sent by the %s change is dismissed through its own runner; the other two free nothing', async (only) => {
    let probe!: { reading: ReturnType<typeof useRunner<RunVars>>; graceful: ReturnType<typeof useRunner<RunVars>>; forced: ReturnType<typeof useRunner<RunVars>> };
    const pick = (i: Record<string, unknown>) => i.serverId === SID;
    const vars = (i: Record<string, unknown>): RunVars => ({ serverId: String(i.serverId), rentalId: String(i.rentalId), serverName: String(i.serverName), commandId: '', commandName: String(i.commandName), slug: String(i.slug), readOnly: i.readOnly === true, params: {} });
    function Probe() {
      probe = {
        reading: useRunner(useRunServerCommand(), { lock: 'server.command', change: 'runCommand', pick, vars }),
        graceful: useRunner(useRebootGraceful(), { lock: 'server.command', change: 'rebootGraceful', pick, vars }),
        forced: useRunner(useRebootForced(), { lock: 'server.command', change: 'rebootForced', pick, vars }),
      };
      return null;
    }
    const sends: readonly [keyof typeof probe, () => Promise<void>][] = [
      ['reading', async () => { world.exec = () => ({ status: 500, body: { message: 'x' } }); await mount(); await press(runBtn('Uptime')); }],
      ['graceful', () => sendRebootLost({ status: 500, body: { message: 'x' } }, 'graceful')],
      ['forced', () => sendRebootLost({ status: 500, body: { message: 'x' } }, 'forced')],
    ];
    for (const [sender, sendIt] of sends.filter(([k]) => k === only)) {
      cleanup();
      boot();
      queryClient.clear();
      serve();
      await sendIt();
      render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
      await act(flush);
      // Every runner sees the hold; only its sender is not "elsewhere".
      for (const k of ['reading', 'graceful', 'forced'] as const) {
        expect(probe[k].held).not.toBeNull();
        expect(probe[k].elsewhere === null).toBe(k === sender);
      }
      for (const k of (['reading', 'graceful', 'forced'] as const).filter((x) => x !== sender)) {
        const other = probe[k].dismiss;
        let freed = true;
        await act(async () => { freed = await other(); });
        expect(freed).toBe(false);
        await act(flush);
        expect(probe[sender].held).not.toBeNull();
      }
      const own = probe[sender].dismiss;
      let freed = false;
      await act(async () => { freed = await own(); });
      await act(flush);
      expect(freed).toBe(true);
      expect(probe[sender].held).toBeNull();
      expect(posts()).toHaveLength(1);
    }
  });

  it('a hold another page sent shows the page\'s "sent from another page" words and no button', async () => {
    const route = defineRoute({ method: 'POST', path: '/servers/:id/reboot/forced', scope: 'base' });
    const other = coreSource('scripts', { reads: {}, changes: { reboot: { route, input: (v: RunVars) => ({ params: { id: v.serverId } }), lock: 'server.command', lockKey: (v: RunVars) => ({ server: v.serverId }), identity: (v: RunVars) => identityOf(v) } } });
    let m!: ReturnType<typeof other.useMutation<unknown, RunVars>>;
    function Other() { m = other.useMutation<unknown, RunVars>('reboot'); return null; }
    world.reboot = () => ({ status: 500, body: { message: 'x' } });
    render(<QueryClientProvider client={queryClient}><Other /></QueryClientProvider>);
    await act(async () => { await m.mutateAsync({ serverId: SID, rentalId: RID, serverName: 'Swift Otter', commandId: FORCED, commandName: forced.name, slug: forced.slug, readOnly: false, params: {} }); await flush(); });
    await mount();
    expect(await screen.findByText(interpolate(strings['held.elsewhere'], { page: strings['held.from.other'] }))).toBeInTheDocument();
    expect(held()).toBeNull();
    expect(screen.queryByRole('button', { name: strings['held.check'] })).toBeNull();
    expect(screen.queryByRole('button', { name: detail['sd.cmd.stop'] })).toBeNull();
    expect(isOff(screen.getByRole('button', { name: gracefulBtn }))).toBe(true);
    expect(posts()).toHaveLength(1);
  });

  it('one send at a time across the three: while a reboot is out, no other run or reboot is sent', async () => {
    world.reboot = (kind) => ({ ...started(kind), delayMs: 300 });
    await mount();
    await press(gracefulBtn);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: goOf('graceful') }));
    await userEvent.click(screen.getByRole('button', { name: forcedBtn }));
    await userEvent.click(screen.getByRole('button', { name: runBtn('Uptime') }));
    await act(flush);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    await act(flush);
    expect(posts()).toHaveLength(1);
    expect(posts()[0]?.url).toContain('/reboot/graceful');
  });

  it('a hold stays shown when the list goes empty, at the head of the section', async () => {
    await sendRebootLost({ status: 500, body: { message: 'x' } });
    expect(held()).not.toBeNull();
    world.commands = [];
    await act(async () => { await queryClient.invalidateQueries(); });
    await act(flush);
    expect(screen.getByRole('heading', { name: detail['sd.control'] })).toBeInTheDocument();
    expect(held()).not.toBeNull();
    expect(screen.queryByRole('button', { name: restartBtn })).toBeNull();
  });

  it('the confirm is bound to the row that opened it: when that row goes, it closes and sends nothing', async () => {
    await mount();
    await press(forcedBtn);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    world.commands = [uptime, graceful];
    await act(async () => { await queryClient.invalidateQueries(); });
    await act(flush);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(posts()).toHaveLength(0);
    expect(await screen.findByText(interpolate(detail['sd.cmd.notSent'], { command: forced.name }))).toBeInTheDocument();
  });

  it('a reboot the server did not start says so (nothing stopped, not counted) and is not held; nor is any other refusal', async () => {
    world.reboot = () => ({ status: 409, body: { statusCode: 409, error: 'SERVER_REBOOT_NOT_STARTED', code: 'SERVER_REBOOT_NOT_STARTED', message: 'no', data: {} } });
    await sendRebootLost(world.reboot('graceful'), 'graceful');
    expect(await screen.findByText(interpolate(detail['sd.cmd.reboot.notStarted'], { server: 'Swift Otter' }))).toBeInTheDocument();
    expect(held(graceful.name)).toBeNull();
    expect(isOff(screen.getByRole('button', { name: gracefulBtn }))).toBe(false);
    cleanup();
    boot();
    queryClient.clear();
    serve();
    await sendRebootLost({ status: 403, body: { statusCode: 403, error: 'INSUFFICIENT_PERMISSIONS', code: 'INSUFFICIENT_PERMISSIONS', message: 'no', data: {} } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.refused.generic'], { command: forced.name }))).toBeInTheDocument();
    expect(held()).toBeNull();
  });

  it('a daily-limit refusal of a reboot says only that it cannot be rebooted yet (never that it was rebooted, never "today"), with the wait the API named', async () => {
    await sendRebootLost({ status: 409, body: { statusCode: 409, error: 'SERVER_COMMAND_RATE_LIMITED', code: 'SERVER_COMMAND_RATE_LIMITED', message: 'limit', data: { retry_after_seconds: 7200 } }, headers: { 'Retry-After': '7200' } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.reboot.refused.notYetIn'], { server: 'Swift Otter', wait: '2 hours' }))).toBeInTheDocument();
    expect(screen.queryByText(/today|was rebooted|too many times/)).toBeNull();
    expect(held()).toBeNull();
    cleanup();
    boot();
    queryClient.clear();
    serve();
    await sendRebootLost({ status: 409, body: { statusCode: 409, error: 'SERVER_COMMAND_RATE_LIMITED', code: 'SERVER_COMMAND_RATE_LIMITED', message: 'limit', data: {} } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.reboot.refused.notYet'], { server: 'Swift Otter' }))).toBeInTheDocument();
    expect(screen.queryByText(/Try again in about/)).toBeNull();
  });

  it('a cooldown refusal of a reboot takes its wait from the answer, never from the pressed row', async () => {
    // A forced press 12 minutes after a graceful reboot still waits 13 minutes, not the forced row's 10.
    await sendRebootLost({ status: 409, body: { statusCode: 409, error: 'SERVER_COMMAND_COOLDOWN', code: 'SERVER_COMMAND_COOLDOWN', message: 'wait', data: { retry_after_seconds: 780 } } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.reboot.refused.notYetIn'], { server: 'Swift Otter', wait: '13 minutes' }))).toBeInTheDocument();
    expect(screen.queryByText(/was rebooted|a short time ago/)).toBeNull();
    expect(screen.queryByText(/10 minutes\. Nothing was run/)).toBeNull();
    expect(held()).toBeNull();
    cleanup();
    boot();
    queryClient.clear();
    serve();
    await sendRebootLost({ status: 409, body: { statusCode: 409, error: 'SERVER_COMMAND_COOLDOWN', code: 'SERVER_COMMAND_COOLDOWN', message: 'wait', data: {} } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.reboot.refused.notYet'], { server: 'Swift Otter' }))).toBeInTheDocument();
    expect(screen.queryByText(/Try again in about/)).toBeNull();
  });

  it('a reading whose answer is lost is held the same way (every run is send-once)', async () => {
    world.exec = () => ({ status: 200, network: true });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: 'Uptime', server: 'Swift Otter' }))).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });

  it('a refusal the API answers is not held: it says nothing ran and the command can be run again', async () => {
    world.exec = () => ({ status: 409, body: { statusCode: 409, error: 'SERVER_COMMAND_COOLDOWN', code: 'SERVER_COMMAND_COOLDOWN', message: 'wait', data: {} } });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.refused.cooldown'], { command: 'Uptime' }))).toBeInTheDocument();
    expect(screen.queryByText(strings['held.check'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: runBtn('Uptime') }))).toBe(false);
  });

  it('a 429 is a refusal that says it ran nothing (the "too often" sentence), is not held, and the command can be run again', async () => {
    world.exec = () => ({ status: 429, body: { statusCode: 429, error: 'Too Many Requests', message: 'Rate limit exceeded for this command', data: { rate_limit_type: 'hourly' } } });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.refused.limit'], { command: 'Uptime' }), { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(strings['held.check'])).toBeNull();
    expect(screen.queryByText(/may already have run/)).toBeNull();
    expect(isOff(screen.getByRole('button', { name: runBtn('Uptime') }))).toBe(false);
    expect(posts()).toHaveLength(1);
  });

  it('a cooldown refusal says how long the command waits between runs when the list said so, and nothing was run', async () => {
    world.commands = [{ ...uptime, cooldown_seconds: 300 }];
    world.exec = () => ({ status: 409, body: { statusCode: 409, error: 'SERVER_COMMAND_COOLDOWN', code: 'SERVER_COMMAND_COOLDOWN', message: 'Command cooldown active. Wait 120 seconds.', data: {} } });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.refused.cooldownIn'], { command: 'Uptime', wait: '5 minutes' }))).toBeInTheDocument();
    expect(screen.queryByText(strings['held.check'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: runBtn('Uptime') }))).toBe(false);
  });

  it('the hourly and daily limits the API answers as a 409 are the same "too often" refusal, and nothing was run', async () => {
    world.exec = () => ({ status: 409, body: { statusCode: 409, error: 'SERVER_COMMAND_RATE_LIMITED', code: 'SERVER_COMMAND_RATE_LIMITED', message: 'Hourly rate limit exceeded (3/hour).', data: {} } });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.refused.limit'], { command: 'Uptime' }), { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(strings['held.check'])).toBeNull();
  });

  it('a command that asks for confirmation is warned even when it is low risk, and a medium-risk one is warned even when it asks for none', async () => {
    world.commands = [
      { ...uptime, id: '4'.repeat(24), slug: 'low-asks', name: 'Low asks', requires_confirmation: true },
      { ...uptime, id: '5'.repeat(24), slug: 'medium-quiet', name: 'Medium quiet', risk_level: 'medium', requires_confirmation: false },
    ];
    await mount();
    for (const name of ['Low asks', 'Medium quiet']) {
      await press(runBtn(name));
      const dialog = await screen.findByRole('alertdialog');
      expect(within(dialog).getByText(interpolate(detail['sd.cmd.confirm.title'], { command: name, server: 'Swift Otter' }))).toBeInTheDocument();
      expect(posts()).toHaveLength(0);
      await userEvent.click(within(dialog).getByRole('button', { name: (n, el) => /^(Cancel|Close)$/.test(n) && !el.hasAttribute('data-dialog-close') }));
      await act(flush);
    }
    expect(posts()).toHaveLength(0);
  });

  it('the warning says how many of the person\'s computers are on the server, and says so when that is not known', async () => {
    cleanup();
    render(<QueryClientProvider client={queryClient}><ServerDetailBody server={server} computers={[computers[0] as Computer]} whole everyone={[computers[0] as Computer]} sure subs={[]} /></QueryClientProvider>);
    await act(flush);
    await press(restartBtn);
    let dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(interpolate(detail['sd.cmd.confirm.on_one'], { count: 1 }))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: (n, el) => /^(Cancel|Close)$/.test(n) && !el.hasAttribute('data-dialog-close') }));
    await act(flush);
    // The same from a list of several pages, which can lack a computer: only a least, and none found says nothing.
    for (const [everyone, words] of [[[computers[0] as Computer], interpolate(detail['sd.cmd.confirm.atLeast_one'], { count: 1 })], [[], detail['sd.cmd.confirm.unknown']]] as const) {
      cleanup();
      render(<QueryClientProvider client={queryClient}><ServerDetailBody server={server} computers={everyone} whole everyone={everyone} subs={[]} /></QueryClientProvider>);
      await act(flush);
      await press(restartBtn);
      dialog = await screen.findByRole('alertdialog');
      expect(within(dialog).getByText(words)).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: (n, el) => /^(Cancel|Close)$/.test(n) && !el.hasAttribute('data-dialog-close') }));
      await act(flush);
    }
    cleanup();
    render(<QueryClientProvider client={queryClient}><ServerDetailBody server={server} computers={undefined} subs={[]} /></QueryClientProvider>);
    await act(flush);
    await press(restartBtn);
    dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(detail['sd.cmd.confirm.unknown'])).toBeInTheDocument();
    expect(within(dialog).getByText(/Running computers are not stopped first/)).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('with a realm picked and the account\'s computers not known the warning states no number: the list holds that realm\'s only, the server stops them all', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    serve();
    world.commands = [{ ...uptime, id: '5'.repeat(24), slug: 'medium-quiet', name: 'Medium quiet', risk_level: 'medium' }, graceful, forced];
    for (const list of [[], computers]) {
      cleanup();
      render(<QueryClientProvider client={queryClient}><ServerDetailBody server={server} computers={list} whole subs={[]} /></QueryClientProvider>);
      await act(flush);
      for (const name of [runBtn('Medium quiet'), gracefulBtn, forcedBtn]) {
        await press(name);
        const dialog = await screen.findByRole('alertdialog');
        expect(within(dialog).getByText(detail['sd.cmd.confirm.unknown']), name).toBeInTheDocument();
        expect(dialog, name).not.toHaveTextContent(/of your computers (is|are) on this server\./);
        await userEvent.click(within(dialog).getByRole('button', { name: (n, el) => /^(Cancel|Close)$/.test(n) && !el.hasAttribute('data-dialog-close') }));
        await act(flush);
      }
    }
    expect(posts()).toHaveLength(0);
  });

  it('a second press while a run is still out sends nothing', async () => {
    world.exec = () => ({ status: 200, delayMs: 150, body: { data: { status: 'completed', output: 'up', exit_code: 0 } } });
    await mount();
    const btn = await screen.findByRole('button', { name: runBtn('Uptime') });
    await userEvent.click(btn);
    await userEvent.click(btn);
    await act(flush);
    await waitFor(() => expect(screen.getByText('up')).toBeInTheDocument());
    expect(posts()).toHaveLength(1);
  });

  it('a command with parameters shows a form, needs its required fields, and sends them', async () => {
    world.commands = [{ ...uptime, id: '3'.repeat(24), slug: 'echo', name: 'Echo', parameter_schema: { type: 'object', properties: { word: { type: 'string' } }, required: ['word'] } }];
    await mount();
    const btn = await screen.findByRole('button', { name: runBtn('Echo') });
    expect(isOff(btn)).toBe(true);
    await userEvent.type(screen.getByRole('textbox', { name: /word/ }), 'hello');
    const ready = screen.getByRole('button', { name: runBtn('Echo') });
    expect(isOff(ready)).toBe(false);
    await userEvent.click(ready);
    await act(flush);
    expect(posts()[0]?.body).toEqual({ command_id: '3'.repeat(24), parameters: { word: 'hello' }, wait: true });
  });

  it('a server that is not ready, or whose rental is not current, offers the commands disabled and says why', async () => {
    for (const i of [{ ...info, is_ready: false }, { ...info, rental_status: 'hold' }, { ...info, rental_status: 'active' }]) {
      cleanup();
      queryClient.clear();
      world.info = i;
      await mount();
      expect((await screen.findAllByText(detail['sd.cmd.notReady'])).length).toBeGreaterThan(0);
      expect(isOff(screen.getByRole('button', { name: runBtn('Uptime') }))).toBe(true);
      expect(isOff(screen.getByRole('button', { name: forcedBtn }))).toBe(true);
    }
  });

  it('an empty list, or the API saying commands are not available here, draws no section; an unreadable one says it could not be read', async () => {
    for (const [commands, i] of [[[], info], [[uptime, graceful, forced], { ...info, commands_available: false }]] as const) {
      cleanup();
      queryClient.clear();
      world.commands = [...commands];
      world.info = i;
      await mount();
      await screen.findByText(detail['sd.about']);
      await act(flush);
      expect(calls.some((c) => c.url.includes('/available-commands'))).toBe(true);
      expect(screen.queryByText(detail['sd.control'])).toBeNull();
      expect(screen.queryByRole('button', { name: forcedBtn })).toBeNull();
    }
    cleanup();
    queryClient.clear();
    onFetch((c) => (c.url.includes('/available-commands') ? { status: 500, body: { message: 'down' } } : c.url.includes('/runtime') ? { status: 409, body: {} } : { status: 200, body: { data: world.rows } }));
    await mount();
    expect(await screen.findByText(kitStrings['state.errorTitle'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: runBtn('Uptime') })).toBeNull();
  });

  it('a commands answer without this server\'s own block, or naming another server, reads as failed and offers no reboot', async () => {
    for (const i of [{ ...info, id: 'cccccccccccccccccccccccc' }, { is_ready: true, rental_status: 'rented', commands_available: true }]) {
      cleanup();
      queryClient.clear();
      world.info = i;
      await mount();
      expect(await screen.findByText(kitStrings['state.errorTitle'])).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: forcedBtn })).toBeNull();
      expect(screen.queryByRole('button', { name: gracefulBtn })).toBeNull();
    }
  });

  it('a press while another send of this server is still out (after a remount) says it is still being sent, never "not sent", and sends nothing', async () => {
    world.reboot = (kind) => ({ ...started(kind), delayMs: 2500 });
    await mount();
    await screen.findByText('Get system uptime');
    await press(restartBtn);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: forcedGo }));
    // The panel is closed and opened again while the first request is out: nothing here knows of it.
    cleanup();
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.inFlight'], { command: 'Uptime', server: 'Swift Otter' }))).toBeInTheDocument();
    // It says the earlier run may have finished, and sends the person to look before running again.
    expect(screen.getByText(/It may have finished since\..*before running anything again/)).toBeInTheDocument();
    expect(screen.queryByText(/was not sent/)).toBeNull();
    expect(posts()).toHaveLength(1);
    await act(async () => { await new Promise((r) => setTimeout(r, 2600)); });
    await act(flush);
    expect(posts()).toHaveLength(1);
  });

  it('two presses in the same tick send once and do not show "not sent"', async () => {
    world.exec = () => ({ status: 200, delayMs: 200, body: { data: { status: 'completed', output: 'up', exit_code: 0 } } });
    await mount();
    const btn = await screen.findByRole('button', { name: runBtn('Uptime') });
    await act(async () => {
      btn.click();
      btn.click();
    });
    await act(flush);
    expect(screen.queryByText(/still being sent/)).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    await act(flush);
    expect(posts()).toHaveLength(1);
    expect(screen.queryByText(/was not sent/)).toBeNull();
    expect(screen.queryByText(/still being sent/)).toBeNull();
  });

  it('a confirm open while the server stops being ready closes by itself, sends nothing, and says so', async () => {
    await mount();
    await screen.findByText('Get system uptime');
    await press(restartBtn);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    world.info = { ...info, is_ready: false };
    await act(async () => { await queryClient.invalidateQueries(); });
    await act(flush);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(posts()).toHaveLength(0);
    expect(await screen.findByText(interpolate(detail['sd.cmd.notSent'], { command: reboot.name }))).toBeInTheDocument();
    // It says nothing ran and what to wait for.
    expect(detail['sd.cmd.notSent']).toMatch(/so nothing was run\. Try again once Run is available\.$/);
  });

  const goNow = async () => {
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: forcedGo }));
    await act(flush);
  };

  it('more computers on the server than the question named: it stays open with the new number, and only a second Yes restarts', async () => {
    await mount();
    await press(restartBtn);
    expect(within(await screen.findByRole('alertdialog')).getByText(interpolate(detail['sd.cmd.confirm.on_other'], { count: 2 }))).toBeInTheDocument();
    world.list = () => listed([...computers, computer('0123456789abcdef0000e5f6', 'cygnus', SID), computer('0123456789abcdef0000a7b8', 'elsewhere', 'd'.repeat(24))]);
    await goNow();
    expect(await within(screen.getByRole('alertdialog')).findByText(interpolate(detail['sd.cmd.confirm.on_other'], { count: 3 }))).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    await goNow();
    await waitFor(() => expect(posts()).toHaveLength(1));
  });

  it('the count cannot be read at Yes: nothing is sent yet, and the question says it is not known', async () => {
    await mount();
    await press(restartBtn);
    world.list = () => ({ status: 400, body: { message: 'no' } });
    await goNow();
    expect(await within(await screen.findByRole('alertdialog')).findByText(detail['sd.cmd.confirm.unknown'])).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    await goNow();
    await waitFor(() => expect(posts()).toHaveLength(1));
  });

  it('the panel is left while the computers are counted: nothing is sent', async () => {
    await mount();
    await press(restartBtn);
    world.list = () => ({ ...listed(computers), delayMs: 150 });
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: forcedGo }));
    cleanup();
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(calls.some((c) => /\/computers\?/.test(c.url))).toBe(true);
    expect(posts()).toHaveLength(0);
  });

  it('Yes without a connection: refused at once, and nothing goes out when the connection is back', async () => {
    await mount();
    await press(restartBtn);
    await pressOffline(goNow, () => null);
    expect(posts()).toHaveLength(0);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('a server with no computers of the person says so in the warning', async () => {
    cleanup();
    render(<QueryClientProvider client={queryClient}><ServerDetailBody server={server} computers={[]} whole everyone={[]} sure subs={[]} /></QueryClientProvider>);
    await act(flush);
    await press(restartBtn);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(interpolate(detail['sd.cmd.confirm.on_other'], { count: 0 }))).toBeInTheDocument();
  });

  it('is not offered for a free server, a slice of a shared host, a server whose kind is not said, a rental that is not current, or in an access-token session, and asks nothing there', async () => {
    for (const [rows, account] of [
      [[row({ is_free_tier: true })], true],
      [[row({}, { is_vm: true })], true],
      [[row({}, { is_vm: undefined })], true],
      [[row({ status: 'hold' })], true],
      [[row({ status: 'expired' })], true],
      [[row({ status: 'terminated' })], true],
      [[row()], false],
    ] as const) {
      cleanup();
      boot();
      queryClient.clear();
      world.rows = [...rows];
      session.account = account;
      serve();
      await mount();
      await screen.findByText(detail['sd.about']);
      await act(flush);
      expect(screen.queryByText(detail['sd.control'])).toBeNull();
      expect(calls.some((c) => c.url.includes('/available-commands'))).toBe(false);
    }
  });

  it('a held run is never freed by a read, even one that shows the server just restarted, and Check again sends nothing; only the warned Dismiss frees it', async () => {
    await sendRebootLost({ status: 500, body: { message: 'x' } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: reboot.name, server: 'Swift Otter' }))).toBeInTheDocument();
    // The runtime now reads as a fresh boot, collected well after the send: nothing here can say that this send did it.
    world.uptime = 45;
    world.ts = world.t0 + 300_000;
    const runtimeGets = () => calls.filter((c) => c.method === 'GET' && c.url.includes(`/rentals/${RID}/runtime`)).length;
    const before = runtimeGets();
    await userEvent.click(screen.getByRole('button', { name: strings['held.check'] }));
    await act(flush);
    // Check again did read this rental's usage again, and the fresh-boot answer was taken in; it still frees nothing.
    expect(runtimeGets()).toBe(before + 1);
    const runtime = queryClient.getQueryCache().findAll({ predicate: (q) => q.queryKey.includes('serverRuntime') }).map((q) => q.state.data as { uptimeS?: number } | undefined);
    expect(runtime.some((d) => d?.uptimeS === 45)).toBe(true);
    expect(held()).not.toBeNull();
    expect(screen.getByText(interpolate(detail['sd.cmd.stillUnknown'], { command: reboot.name }))).toBeInTheDocument();
    // The words themselves: nothing proves it ran or did not run, so it stays held.
    expect(screen.getByText(/Nothing here can tell whether .* ran, so it stays held/)).toBeInTheDocument();
    expect(screen.queryByText(/Forced reboot did not run\./)).toBeNull();
    expect(isOff(screen.getByRole('button', { name: restartBtn }))).toBe(true);
    expect(posts()).toHaveLength(1);
  });

  it('two panels confirming the same reboot at once send it once', async () => {
    world.reboot = (kind) => ({ ...started(kind), delayMs: 3000 });
    await mount();
    await screen.findByText('Get system uptime');
    render(<QueryClientProvider client={queryClient}>{body}</QueryClientProvider>);
    await act(flush);
    const buttons = await screen.findAllByRole('button', { name: restartBtn });
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[0] as HTMLElement);
    await act(flush);
    const dialogs = await screen.findAllByRole('alertdialog');
    const go = (d: HTMLElement) => within(d).getByRole('button', { name: forcedGo });
    // The second panel is opened before the first confirms.
    expect(dialogs).toHaveLength(1);
    await act(async () => { go(dialogs[0] as HTMLElement).click(); });
    await userEvent.click(buttons[1] as HTMLElement);
    await act(flush);
    const second = screen.queryAllByRole('alertdialog');
    for (const d of second) await act(async () => { go(d).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 3100)); });
    await act(flush);
    expect(posts()).toHaveLength(1);
    expect(screen.queryAllByText(interpolate(detail['sd.cmd.inFlight'], { command: reboot.name, server: 'Swift Otter' })).length).toBeGreaterThan(0);
  });

  it('a held run on one server does not hold, or show on, the panel of another server', async () => {
    await sendRebootLost({ status: 500, body: { message: 'x' } });
    expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: reboot.name, server: 'Swift Otter' }))).toBeInTheDocument();
    cleanup();
    const SID2 = 'cccccccccccccccccccccccc';
    world.rows = [row(), row({ id: 'dddddddddddddddddddddddd', server_id: SID2 }, { id: SID2, name: 'node-8', display_name: 'Bright Lynx' })];
    world.info = { id: SID2, name: 'node-8', is_ready: true, rental_status: 'rented', commands_available: true };
    render(<QueryClientProvider client={queryClient}><ServerDetailBody server={{ ...server, id: SID2, name: 'node-8', displayName: 'Bright Lynx' }} computers={[]} subs={[]} /></QueryClientProvider>);
    await act(flush);
    expect(isOff(await screen.findByRole('button', { name: restartBtn }))).toBe(false);
    expect(held()).toBeNull();
  });
});

// One Section "Server control", one row per command, words by the command's identity (slug),
// never by its risk word; rate words only from the answer's own fields; a server that is not ready says so once and
// every Run says why it waits; a result shows directly under the row it belongs to.
describe('server control layout and words', () => {
  const rowOf = (name: string) => {
    const r = screen.getAllByRole('listitem').find((li) => within(li).queryByText(name));
    if (!r) throw new Error(`no row ${name}`);
    return r;
  };
  const before = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it('is one Section titled Server control, with the help behind its About tip, not as body text', async () => {
    await mount();
    const sec = (await screen.findByRole('heading', { name: detail['sd.control'] })).closest('section');
    expect(sec).not.toBeNull();
    expect(sec).toHaveAttribute('data-hub-section', '');
    expect(screen.queryByText(detail['sd.cmd.help'])).toBeNull();
    expect(within(sec as HTMLElement).getByRole('button', { name: new RegExp(detail['sd.control']) })).toBeInTheDocument();
  });

  it('two reboot rows: each says what it does under the API name, the forced one in the danger tone, and never "Critical"', async () => {
    await mount();
    await screen.findByText(/Get system uptime/);
    const g = rowOf(graceful.name);
    expect(within(g).getByText(detail['sd.cmd.reboot.graceful.meta'], { exact: false })).toBeInTheDocument();
    const gb = within(g).getByRole('button', { name: gracefulBtn });
    expect(gb.textContent).toContain('Reboot');
    expect(gb.className).not.toMatch(/danger/i);
    const f = rowOf(forced.name);
    expect(within(f).getByText(detail['sd.cmd.reboot.forced.meta'], { exact: false })).toBeInTheDocument();
    const fb = within(f).getByRole('button', { name: forcedBtn });
    expect(fb.textContent).toContain('Force reboot');
    expect(fb.className).toMatch(/danger/i);
    expect(screen.queryByText(/critical/i)).toBeNull();
    expect(within(f).queryByRole('button', { name: runBtn(forced.name) })).toBeNull();
    // What happens after a reboot is the section's note, once; no shared or daily limit is named.
    expect(screen.getByText(detail['sd.cmd.reboot.after'])).toBeInTheDocument();
    expect(screen.queryByText(/share their limits|reboots a day/)).toBeNull();
  });

  it('a command other than the restart keeps its API name and description and a plain Run', async () => {
    await mount();
    const r = rowOf('Uptime');
    expect(within(r).getByText('Get system uptime')).toBeInTheDocument();
    expect(within(r).getByRole('button', { name: runBtn('Uptime') }).textContent).toBe(detail['sd.cmd.run']);
  });

  it('a command that confirms first says "Asks before running"; a harmless reading does not', async () => {
    world.commands = [uptime, graceful, forced, { ...uptime, id: '6'.repeat(24), slug: 'odd', name: 'Odd', description: 'An odd one', risk_level: 'high', requires_confirmation: false }];
    await mount();
    await screen.findByText('Get system uptime');
    expect(within(rowOf(graceful.name)).getByText(detail['sd.cmd.asks'])).toBeInTheDocument();
    expect(within(rowOf(forced.name)).getByText(detail['sd.cmd.asks'])).toBeInTheDocument();
    expect(within(rowOf('Odd')).getByText(detail['sd.cmd.asks'])).toBeInTheDocument();
    expect(within(rowOf('Odd')).queryByText(/high risk/i)).toBeNull();
    expect(within(rowOf('Uptime')).queryByText(detail['sd.cmd.asks'])).toBeNull();
  });

  it('"Asks before running" carries its tip: the forced-reboot caution, the graceful advice, and what any other confirm covers', async () => {
    world.commands = [uptime, graceful, forced, { ...uptime, id: '6'.repeat(24), slug: 'odd', name: 'Odd', description: 'An odd one', risk_level: 'high', requires_confirmation: false }];
    await mount();
    await screen.findByText('Get system uptime');
    const tipOf = async (row: string, words: string) => {
      await userEvent.click(within(rowOf(row)).getByText(detail['sd.cmd.asks']));
      expect(await screen.findByText(words)).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
    };
    await tipOf(forced.name, detail['sd.cmd.reboot.forced.tip']);
    await tipOf(graceful.name, detail['sd.cmd.reboot.graceful.tip']);
    await tipOf('Odd', interpolate(detail['sd.cmd.asksTip'], { server: 'Swift Otter' }));
  });

  it('rate words come from the answer: each reboot question its own wait, its row none and no daily limit; a reading keeps the generic words', async () => {
    world.commands = [{ ...uptime, cooldown_seconds: 300, rate_limit_per_day: 3 }, graceful, forced];
    await mount();
    await screen.findByText(/Get system uptime/);
    const u = rowOf('Uptime');
    expect(within(u).getByText(/Minimum time between runs: 5 minutes\./)).toBeInTheDocument();
    expect(within(u).getByText(/At most 3 runs a day\./)).toBeInTheDocument();
    // The wait a reboot puts on the next one is said where the reboot is decided, not in its row.
    for (const [kind, wait] of [['graceful', '25 minutes'], ['forced', '10 minutes']] as const) {
      const row = rowOf(nameOf(kind));
      expect(within(row).queryByText(/the next reboot of either kind/)).toBeNull();
      expect(within(row).queryByText(/reboots? a day|Minimum time between runs/)).toBeNull();
      await press(btnOf(kind));
      const dialog = await screen.findByRole('alertdialog');
      expect(within(dialog).getByText(new RegExp(`the next reboot of either kind can be sent ${wait} later\\.`))).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: (n, el) => /^(Cancel|Close)$/.test(n) && !el.hasAttribute('data-dialog-close') }));
      await act(flush);
    }
    expect(posts()).toHaveLength(0);
    cleanup();
    queryClient.clear();
    world.commands = [uptime];
    await mount();
    expect(within(rowOf('Uptime')).queryByText(/Minimum time between runs|run a day|runs a day/)).toBeNull();
    // No reboot listed: no reboot note.
    expect(screen.queryByText(detail['sd.cmd.reboot.after'])).toBeNull();
  });

  it('a reboot is confirmed first even when the API stores it as low risk asking for no confirmation', async () => {
    world.commands = [uptime, { ...reboot, risk_level: 'low', requires_confirmation: false }];
    await mount();
    expect(within(rowOf(reboot.name)).getByText(detail['sd.cmd.asks'])).toBeInTheDocument();
    await press(restartBtn);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('a cooldown is said exactly as sent: no rounding to the minute, no upper limit', async () => {
    world.commands = [
      { ...uptime, id: '9'.repeat(24), slug: 'short', name: 'Short', description: 'A short one', cooldown_seconds: 61, rate_limit_per_day: null },
      { ...uptime, id: '7'.repeat(24), slug: 'long', name: 'Long', description: 'A long one', cooldown_seconds: 90_000 },
      { ...reboot, cooldown_seconds: 61 },
    ];
    await mount();
    expect(within(rowOf('Short')).getByText(/Minimum time between runs: 1 minute 1 second\./)).toBeInTheDocument();
    expect(within(rowOf('Long')).getByText(/Minimum time between runs: 25 hours\./)).toBeInTheDocument();
    await press(restartBtn);
    expect(within(await screen.findByRole('alertdialog')).getByText(/can be sent 1 minute 1 second later\./)).toBeInTheDocument();
  });

  it('only a daily limit: one sentence for a command; a reboot row shows no rate words (no daily-limit text)', async () => {
    world.commands = [{ ...uptime, cooldown_seconds: null, rate_limit_per_day: 3 }, { ...reboot, cooldown_seconds: null, rate_limit_per_day: 1 }];
    await mount();
    const r = rowOf('Uptime');
    expect(within(r).getByText(/At most 3 runs a day\./)).toBeInTheDocument();
    expect(within(r).queryByText(/Minimum time between runs/)).toBeNull();
    const f = rowOf(reboot.name);
    expect(within(f).queryByText(/reboots? a day/)).toBeNull();
    expect(within(f).queryByText(/can be sent/)).toBeNull();
  });

  it('a server that is not ready says so once, in a warn band, and every Run says why it waits', async () => {
    world.info = { ...info, is_ready: false };
    await mount();
    await screen.findByText(/Get system uptime/);
    const sec = screen.getByRole('heading', { name: detail['sd.control'] }).closest('section') as HTMLElement;
    const shownBands = within(sec).getAllByText(detail['sd.cmd.notReady']).filter((el) => el.closest('[data-hub-band], [role="status"], [role="alert"]') || !el.id);
    expect(shownBands.length).toBeGreaterThan(0);
    for (const b of [screen.getByRole('button', { name: runBtn('Uptime') }), screen.getByRole('button', { name: restartBtn })]) {
      expect(isOff(b)).toBe(true);
      expect(b).toHaveAccessibleDescription(detail['sd.cmd.notReady']);
    }
    await userEvent.click(screen.getByRole('button', { name: restartBtn }));
    await act(flush);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(posts()).toHaveLength(0);
  });

  it('a held run makes every Run say why it waits', async () => {
    world.exec = () => ({ status: 500, body: { message: 'x' } });
    await mount();
    await press(runBtn('Uptime'));
    expect(await screen.findByText(interpolate(detail['sd.cmd.held'], { command: 'Uptime', server: 'Swift Otter' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: restartBtn })).toHaveAccessibleDescription(detail['sd.cmd.why.held']);
  });

  it('a result shows in the Server control section above the command rows', async () => {
    await mount();
    await press(runBtn('Uptime'));
    const output = await screen.findByText('{"uptime_seconds": 90000}');
    const sec = screen.getByRole('heading', { name: detail['sd.control'] }).closest('section') as HTMLElement;
    expect(sec.contains(output)).toBe(true);
    expect(before(output, rowOf('Uptime'))).toBe(true);
  });

  it('a held run shows in the Server control section above the command rows', async () => {
    world.exec = () => ({ status: 500, body: { message: 'x' } });
    world.commands = [graceful, forced, uptime];
    await mount();
    await press(runBtn('Uptime'));
    const band = await screen.findByText(interpolate(detail['sd.cmd.held'], { command: 'Uptime', server: 'Swift Otter' }));
    const sec = screen.getByRole('heading', { name: detail['sd.control'] }).closest('section') as HTMLElement;
    expect(sec.contains(band)).toBe(true);
    expect(before(band, rowOf('Uptime'))).toBe(true);
  });

  it('a held run stays shown when the list can no longer be read', async () => {
    world.exec = () => ({ status: 500, body: { message: 'x' } });
    await mount();
    await press(runBtn('Uptime'));
    await screen.findByText(interpolate(detail['sd.cmd.held'], { command: 'Uptime', server: 'Swift Otter' }));
    cleanup();
    queryClient.removeQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('serverCommands') });
    onFetch((c) => (c.url.includes('/available-commands') ? { status: 500, body: { message: 'down' } } : c.url.includes('/runtime') ? { status: 409, body: {} } : { status: 200, body: { data: world.rows } }));
    await mount();
    expect(await screen.findByText(kitStrings['state.errorTitle'])).toBeInTheDocument();
    expect(screen.getByText(interpolate(detail['sd.cmd.held'], { command: 'Uptime', server: 'Swift Otter' }))).toBeInTheDocument();
  });
});
