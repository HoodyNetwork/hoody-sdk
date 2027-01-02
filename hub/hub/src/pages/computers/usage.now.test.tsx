// The CPU figure of Show usage is the use at the moment of the read. The API's older `usage_percent` is the average
// since the computer started and is never shown in its place. Its upgrade link waits for a CPU that stayed high: the
// Overview reads a high one again by itself, twice at most.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, computerLifecycleRoute, containersRoute, queryClient, reply, resetRestarts, restartView, versionRoute } from '@core';
import { interpolate } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { forgetCpuReads } from './data';
import { computers, desktopReads } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import { CPU_READ_GAP_MS, CPU_READ_MAX_GAP_MS, CPU_REREAD_MS, CPU_UPGRADE_READS, cpuHighReads, upgradeReadings } from './parts/upgrade';
import { routes } from './routes';
import strings from './strings.en.json';
import type { Usage } from './types';
import { findWhere, openUsage, whereFact, whereWords } from './usage.testing';

const T = 8000;
const GB = 1024 ** 3;
let cpu: Record<string, unknown> | null = null;
let reads = 0;
/** What the reads answer in turn (the last one from then on): a CPU figure, or 'fails'. Over `cpu` when set. */
let plan: Array<number | 'fails'> | null = null;
/** When each read was asked, by the page's clock. */
let readAt: number[] = [];
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); cpu = null; reads = 0; plan = null; readAt = []; desktopReads.status = {}; for (const c of computers) forgetCpuReads(c.id); });

const rules = [
  reply(routes.stats, () => {
    reads += 1;
    readAt.push(Date.now());
    if (plan) {
      const now = plan[Math.min(reads, plan.length) - 1]!;
      if (now === 'fails') return answers.pending5xx();
      cpu = { usage_percent: 2, current_usage_percent: now };
    }
    return answers.ok({ data: { started_at: '2026-10-01T00:00:00Z', processes: 12, cpu, memory: { usage: GB, total: 8 * GB }, disk: { root: { usage: GB, total: 40 * GB } } } });
  }),
];

async function open(sel = 'atlas.00a1') {
  await renderPage(page, { path: `/computers?sel=${sel}`, rules });
  return openUsage();
}
const cpuMeter = (section: HTMLElement, pct: string) => within(section).queryByRole('meter', { name: interpolate(strings['usage.cpu'], { pct }) });
/** Press Reload `after` ms later with the CPU at `now` and wait until the tile shows it. The page's date stands still in
 *  between (stillClock), so a read the Overview adds by itself on a slow machine is never counted. */
async function again(section: HTMLElement, now: number, after = CPU_READ_GAP_MS) {
  vi.setSystemTime(Date.now() + after);
  cpu = { usage_percent: 2, current_usage_percent: now };
  const before = reads;
  await userEvent.click(within(section).getByRole('button', { name: whereWords['where.again'] }));
  await waitFor(() => { expect(reads).toBeGreaterThan(before); expect(cpuMeter(section, String(now))).toBeInTheDocument(); }, { timeout: T });
}
const stillClock = () => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
const runningClock = () => vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
// A running computer on a shared server (a whole machine never offers a bigger one).
const shared = computers.find((c) => c.status === 'running' && c.server_name === 'fra-7')!;
const near = (section: HTMLElement) => within(section).queryAllByRole('link', { name: new RegExp(strings['ov.upgrade']) }).filter((a) => a.getAttribute('data-upgrade') !== 'quiet');

describe('the CPU of Show usage', () => {
  it('is the current figure, not the average since start', async () => {
    cpu = { usage_percent: 3, current_usage_percent: 64 };
    const section = await open();
    expect(cpuMeter(section, '64')).toBeInTheDocument();
    expect(cpuMeter(section, '3')).toBeNull();
  }, 40000);

  for (const [why, answer] of [
    ['the API says null (just started, or an older host)', { usage_percent: 42, current_usage_percent: null }],
    ['the answer has no such field', { usage_percent: 42 }],
  ] as const) {
    it(`${why}: the dash of an unknown value, never the average`, async () => {
      cpu = answer;
      const section = await open();
      expect(whereFact(section, 'where.cpu').textContent).toBe('—');
      expect(within(section).queryByRole('meter', { name: /^CPU/ })).toBeNull();
      expect(section.textContent).not.toContain('42%');
      // Memory and disk are read as before.
      expect(within(section).getAllByRole('meter')).toHaveLength(2);
    }, 40000);
  }

  it('the upgrade link comes only with the third high read in a row; one read below the limit starts again', async () => {
    stillClock();
    cpu = { usage_percent: 2, current_usage_percent: 91 };
    const section = await open(handleOf(shared));
    expect(near(section)).toHaveLength(0);
    await again(section, 92);
    expect(near(section)).toHaveLength(0);
    await again(section, 93);
    expect(near(section)).toHaveLength(1);
    await again(section, 74);
    expect(near(section)).toHaveLength(0);
    await again(section, 94);
    await again(section, 95);
    expect(near(section)).toHaveLength(0);
    await again(section, 75);
    expect(near(section)).toHaveLength(1);
  }, 60000);

  it('Reload pressed several times in a few seconds is one high read', async () => {
    stillClock();
    cpu = { usage_percent: 2, current_usage_percent: 91 };
    const section = await open(handleOf(shared));
    for (const pct of [92, 93, 94]) await again(section, pct, 1000);
    expect(near(section)).toHaveLength(0);
  }, 60000);

  it('a CPU high now and on average since the start offers the upgrade at the first read, and is not read again', async () => {
    runningClock();
    cpu = { usage_percent: 80, current_usage_percent: 90 };
    const section = await open(handleOf(shared));
    expect(near(section)).toHaveLength(1);
    await pass(60_000);
    expect(reads).toBe(1);
  }, 60000);

  it('a computer seen not running starts its count again', async () => {
    stillClock();
    cpu = { usage_percent: 2, current_usage_percent: 91 };
    // The list, with what `desktopReads.status` says of a computer.
    const rows = () => computers.map((c) => ({ ...c, ...(desktopReads.status[c.id] ? { status: desktopReads.status[c.id] } : {}) }));
    const list = reply(containersRoute, () => answers.ok({ data: { computers: rows(), pagination: { page: 1, limit: 100, total: computers.length, totalPages: 1 } } }));
    await renderPage(page, { path: `/computers?sel=${handleOf(shared)}`, rules: [...rules, list] });
    let section = await openUsage();
    await again(section, 92);
    const listed = async (status: string | undefined) => {
      if (status) desktopReads.status[shared.id] = status; else delete desktopReads.status[shared.id];
      await act(async () => { await queryClient.invalidateQueries(); });
    };
    await listed('stopped');
    await waitFor(async () => expect(within(await findWhere()).queryByRole('meter')).toBeNull(), { timeout: T });
    vi.setSystemTime(Date.now() + CPU_READ_GAP_MS);
    await listed(undefined);
    section = await findWhere();
    await waitFor(() => expect(within(section).getAllByRole('meter').length).toBeGreaterThan(0), { timeout: T });
    // The third high read in all, the first since the start (and, pressed at the same moment, still the first).
    await again(section, 93, 0);
    expect(near(section)).toHaveLength(0);
  }, 60000);
});

describe('a high CPU is read again by the Overview itself', () => {
  it('reads the version on restart without waiting for the scheduled high CPU sample', async () => {
    runningClock();
    const newest = '20261228-124500';
    let sentAt: number | undefined;
    let readBefore: number | undefined;
    let checkedAt: number | undefined;
    let id = '';
    const notSeenDown = (): boolean => { const v = restartView(id); return v.at === 'working' && v.doing === 'restarting'; };
    let downThen: boolean | undefined;
    try {
      const r = await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [
        reply(routes.stats, () => {
          if (sentAt === undefined) readBefore = Date.now();
          else if (checkedAt === undefined) { checkedAt = Date.now(); downThen = notSeenDown(); }
          return answers.ok({ data: {
            cpu: { usage_percent: 2, current_usage_percent: 91 },
            started_at: '2024-12-24T22:20:00Z', started_at_exact: true,
            hoody_programs: { running_version: sentAt === undefined ? '20261224-101112' : newest, available_version: newest, update_ready: sentAt === undefined },
          } });
        }),
        reply(computerLifecycleRoute, (sent) => { sentAt = Date.now(); id = sent.path.split('/').at(-2)!; return answers.ok({ data: {} }); }),
        // Its agent is down until the restart has seen that itself (two asks of its own): only then is it proven, and the page says
        // since when it is up to date. Never a count of asks: other parts of the page ask for the version too.
        reply(versionRoute, () => (notSeenDown() ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] })), { when: () => sentAt !== undefined }),
      ] });
      const section = await openUsage();
      await waitFor(() => expect(cpuMeter(section, '91')).toBeInTheDocument());
      await userEvent.click(screen.getByRole('button', { name: interpolate(strings['menu.actions'], { name: 'atlas' }) }));
      await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['menu.restart']}`) }));
      const dialog = await screen.findByRole('alertdialog');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Restart' }));
      await waitFor(() => expect(checkedAt).toBeDefined(), { timeout: 25_000 });
      // Since when it is up to date stands in Settings.
      await act(async () => { await r.router.navigate({ to: page.path as never, search: { sel: 'atlas.00a1', tab: 'settings' } as never }); });
      expect(await screen.findByText(/^Up to date since /, undefined, { timeout: 25_000 })).toBeVisible();
      // Neither the scheduled sample (10 s after the last read before the press) nor the read once the agent is back (it was not even seen down).
      expect(checkedAt! - readBefore!).toBeLessThan(CPU_REREAD_MS);
      expect(downThen).toBe(true);
    } finally {
      act(() => resetRestarts());
    }
  }, 60000);

  it('twice, each at least 10 s after the last; the link comes with the third high read and the reads end', async () => {
    runningClock();
    plan = [90, 91, 92];
    const section = await open(handleOf(shared));
    await pass(CPU_REREAD_MS + 1000);
    await pass(CPU_REREAD_MS + 1000);
    await waitFor(() => expect(near(section)).toHaveLength(1), { timeout: T });
    await pass(60_000);
    expect(reads).toBe(3);
    for (const i of [1, 2]) expect(readAt[i]! - readAt[i - 1]!).toBeGreaterThanOrEqual(CPU_REREAD_MS);
  }, 60000);

  it('a normal figure ends it, and one opened view never adds a third read of its own', async () => {
    runningClock();
    plan = [90, 50, 90];
    const section = await open(handleOf(shared));
    await pass(60_000);
    expect(reads).toBe(2);
    // Pressed: high again, and one read is left to the view; two high reads in a row are not enough for the link.
    await userEvent.click(within(section).getByRole('button', { name: whereWords['where.again'] }));
    await waitFor(() => expect(reads).toBe(3), { timeout: T });
    await pass(60_000);
    await pass(60_000);
    expect(reads).toBe(4);
    expect(near(section)).toHaveLength(0);
  }, 60000);

  it('a failed read ends it', async () => {
    runningClock();
    plan = [90, 'fails', 90];
    await open(handleOf(shared));
    await pass(60_000);
    await pass(60_000);
    expect(reads).toBe(2);
  }, 60000);

  it('not after the view is closed', async () => {
    runningClock();
    plan = [90];
    const section = await open(handleOf(shared));
    await userEvent.click(within(section).getByRole('button', { name: whereWords['where.usage.hide'] }));
    const before = reads;
    await pass(60_000);
    expect(reads).toBe(before);
  }, 60000);

  it('not while the Hub is out of sight; it goes on when it is back', async () => {
    runningClock();
    plan = [90];
    const sight = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await open(handleOf(shared));
    await pass(60_000);
    expect(reads).toBe(1);
    sight.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(CPU_REREAD_MS + 1000);
    expect(reads).toBe(2);
  }, 60000);
});

describe('the rule', () => {
  it('counts reads at or above the limit; a lower one and an unknown one start again', () => {
    expect(CPU_UPGRADE_READS).toBe(3);
    const at = 1_000_000;
    expect(cpuHighReads(undefined, 75, 2, at)).toEqual({ n: 1, at });
    expect(cpuHighReads({ n: 2, at }, 100, null, at + CPU_READ_GAP_MS)).toEqual({ n: 3, at: at + CPU_READ_GAP_MS });
    expect(cpuHighReads({ n: 5, at }, 74.9, 90, at + 1).n).toBe(0);
    expect(cpuHighReads({ n: 5, at }, null, 90, at + 1).n).toBe(0);
  });

  it('counts no high read within 8 s of the last counted one, and takes a high average at once', () => {
    const at = 1_000_000;
    expect(cpuHighReads({ n: 1, at }, 90, 2, at + CPU_READ_GAP_MS - 1)).toEqual({ n: 1, at });
    expect(cpuHighReads(undefined, 75, 75, at).n).toBe(CPU_UPGRADE_READS);
    expect(cpuHighReads(undefined, 75, 74.9, at).n).toBe(1);
    expect(CPU_REREAD_MS).toBeGreaterThan(CPU_READ_GAP_MS);
  });

  it('an old peak does not add up with one of now; a count that reached the limit stays', () => {
    const at = 1_000_000;
    expect(cpuHighReads({ n: 2, at }, 90, 2, at + CPU_READ_MAX_GAP_MS).n).toBe(3);
    expect(cpuHighReads({ n: 2, at }, 90, 2, at + CPU_READ_MAX_GAP_MS + 1)).toEqual({ n: 1, at: at + CPU_READ_MAX_GAP_MS + 1 });
    expect(cpuHighReads({ n: CPU_UPGRADE_READS, at }, 90, 2, at + 3_600_000).n).toBeGreaterThanOrEqual(CPU_UPGRADE_READS);
  });

  it('holds back only the CPU, and only from the upgrade', () => {
    const u = (cpuHigh: number | undefined): Usage => ({ cpu: 90, ...(cpuHigh === undefined ? {} : { cpuHighReads: cpuHigh }), mem: { used: 8, total: 10 }, disk: { used: 9, total: 10 }, at: '' });
    expect(upgradeReadings(u(undefined)).map((r) => r.v)).toEqual([null, 80, 90]);
    expect(upgradeReadings(u(2)).map((r) => r.v)).toEqual([null, 80, 90]);
    expect(upgradeReadings(u(3)).map((r) => r.v)).toEqual([90, 80, 90]);
  });
});
