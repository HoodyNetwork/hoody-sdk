// Vitest: the On column never leaves a cell empty without a reason. A script schedule has no switch here (it is turned
// on and off in Scripts), so its cell carries a mark that says so. And a signed-out agent hides only its loops: the
// sentence above the list names loops, while the agent timers it still lists stay shown beneath it.
// "Logs" stands in every row's menu: a script's opens its runs, one whose output is not kept is off and says why.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import calling from '@kit/webcalls/strings.en.json';
// eslint-disable-next-line hub/page-boundaries -- only the words of the one entry "Logs" (logs/links.ts), not page code
import words from '../logs/thing.strings.en.json';
import defaultFixtures from './fixtures';
import { model, type RawSchedules } from './logic';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';

const raw = (defaultFixtures.states.many.schedules as { data: RawSchedules }).data;
const rows = model(raw).rows;
const scriptRow = rows.find((r) => r.ref.script === 'default/1/queue-drain.ts')!;
const commandRow = rows.find((r) => r.src === 'cron' && r.can.pause)!;
const callRow = rows.find((r) => r.src === 'curl')!;
const rowEl = (key: string) => document.querySelector<HTMLElement>(`tbody tr[data-row-id="${key}"]`);

describe('schedules: the On column', () => {
  it('a script row shows a mark saying it is turned on and off in Scripts, and no switch', async () => {
    expect(typeof strings['on.inScripts']).toBe('string');
    await renderPage(page, { path: '/schedules?view=all' });
    await waitFor(() => expect(rowEl(scriptRow.key)).not.toBeNull());
    const r = rowEl(scriptRow.key)!;
    expect(within(r).getByRole('img', { name: strings['on.inScripts'] })).toBeTruthy();
    expect(within(r).queryByRole('switch')).toBeNull();
  });

  it('a command row keeps its switch and has no such mark', async () => {
    await renderPage(page, { path: '/schedules?view=all' });
    await waitFor(() => expect(rowEl(commandRow.key)).not.toBeNull());
    const r = rowEl(commandRow.key)!;
    expect(within(r).getByRole('switch')).toBeTruthy();
    expect(within(r).queryByRole('img', { name: strings['on.inScripts'] })).toBeNull();
  });
});

describe('schedules: what a web request got back', () => {
  it('a key inside a JSON answer is hidden, as Logs hides it', async () => {
    await renderPage(page, { path: '/schedules?view=all&sel=curl%3Ac2' });
    const run = (await screen.findAllByText('200', undefined, { timeout: 20_000 }))[0]!.closest<HTMLElement>('[data-row-id]')!;
    await userEvent.click(within(run).getAllByRole('button')[0]!);
    expect(await screen.findByText(/access_token/, undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(document.body.textContent).toContain('[REDACTED]');
    expect(document.body.textContent).not.toContain('made-up-1234');
  }, 60_000);

  it('a run that ends while it is shown says so with the next read of the list, without Refresh', async () => {
    // The time of the last run is when it started: it stays the same when the run ends.
    const listWith = (last_status: string): RawSchedules => ({ ...raw, curl: { ...raw.curl, items: raw.curl.items.map((c) => (c.id === 'c2' ? { ...c, last_status } : c)) } });
    const calls = (defaultFixtures.states.many.calls as { data: { lists: Record<string, { items: { status: string }[] }> } }).data;
    const newest = calls.lists.c2!.items[0]!, ended = newest.status;
    try {
      newest.status = 'running';
      const { queryClient } = await renderPage(page, { path: '/schedules?view=all&sel=curl%3Ac2' });
      const key = queryClient.getQueryCache().getAll().map((q) => q.queryKey).find((k) => k[0] === 'fx' && k[1] === 'schedules' && k[2] === 'schedules')!;
      act(() => { queryClient.setQueryData(key, listWith('running')); });
      const runs = await screen.findByRole('table', { name: calling.runs }, { timeout: 20_000 }).catch(() => screen.findByRole('list', { name: calling.runs }));
      expect(await within(runs).findByText(calling.running)).toBeInTheDocument();
      newest.status = ended;
      act(() => { queryClient.setQueryData(key, listWith('failed')); });
      await waitFor(() => expect(within(runs).queryByText(calling.running)).toBeNull());
      expect(await within(runs).findByText(calling.none)).toBeInTheDocument();
    } finally {
      newest.status = ended;
    }
  }, 60_000);
});

describe('schedules: Logs in the menu of a row', () => {
  const LONG = { timeout: 20_000 };
  async function logsOf(key: string) {
    const r = await renderPage(page, { path: '/schedules?view=all' });
    await waitFor(() => expect(rowEl(key)).not.toBeNull(), LONG);
    await userEvent.click(within(rowEl(key)!).getAllByRole('button', { name: /actions|more/i }).at(-1)!);
    const menu = await screen.findByRole('menu', undefined, LONG);
    return { r, entry: within(menu).getByRole('menuitem', { name: new RegExp(`^${words.logs}`) }) };
  }

  it.each([
    ['a command', commandRow, words['none.command']],
  ])('%s says why it has none', async (_, row, why) => {
    const { entry } = await logsOf(row.key);
    expect(entry).toHaveAttribute('aria-disabled', 'true');
    expect(entry).toHaveTextContent(why);
  }, 60_000);

  it('a script opens its own runs', async () => {
    const { r, entry } = await logsOf(scriptRow.key);
    await userEvent.click(entry);
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/logs'), LONG);
    expect(new URLSearchParams(r.router.state.location.searchStr).get('script')).toBe('queue-drain.ts');
  }, 60_000);

  it('a web request opens what it got back, with the way back to its schedule', async () => {
    const { r, entry } = await logsOf(callRow.key);
    await userEvent.click(entry);
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/logs'), LONG);
    const q = new URLSearchParams(r.router.state.location.searchStr);
    expect(q.get('call')).toBe(callRow.ref.job);
    expect(q.get('from')).toMatch(/^\/schedules\?.*sel=curl/);
  }, 60_000);
});

// A run by schedule or by Run now is no call, so Logs has none to show: its history is on the script's own schedule.
describe('schedules: where the run of a script is read', () => {
  const rel = 'default/1/queue-drain.ts';
  it('the address other pages use opens that script\'s schedule, with its history', async () => {
    const sel = new URL(links.script(rel, 'atlas'), 'https://hub.test').searchParams.get('sel')!;
    expect(sel).toBe(scriptRow.key);
    await renderPage(page, { path: `/schedules?sel=${encodeURIComponent(sel)}` });
    expect(await screen.findByText(strings['detail.history'], undefined, { timeout: 20_000 })).toBeTruthy();
    expect(screen.getAllByText(/queue-drain/).length).toBeGreaterThan(0);
  }, 60_000);

  it('the sentence of its failed run leads to the script, never to Logs', async () => {
    await renderPage(page, { path: '/schedules' });
    const li = await waitFor(() => {
      const x = [...document.querySelectorAll<HTMLElement>('li')].find((e) => e.textContent!.includes('queue-drain') && e.textContent!.includes(strings['u.againShort']));
      if (!x) throw new Error('nothing told yet');
      return x;
    }, { timeout: 20_000 });
    const to = [...li.querySelectorAll('a')].map((a) => (a.getAttribute('href') ?? '').replace(/^#/, ''));
    expect(to.some((h) => h.startsWith('/scripts?'))).toBe(true);
    expect(to.filter((h) => h.startsWith('/logs'))).toEqual([]);
  }, 60_000);
});

describe('schedules: a signed-out agent', () => {
  it('the sentence names only the loops it hides, while an agent timer is still listed', async () => {
    expect(strings['n.agentSignedOut']).toMatch(/\bloops\b/);
    expect(strings['n.agentSignedOut']).not.toMatch(/\bschedules\b/);
    await renderPage(page, { state: 'signed-out', path: '/schedules?view=all' });
    expect(await screen.findByText(strings['n.agentSignedOut'])).toBeTruthy();
    await waitFor(() => expect(document.querySelector('tbody tr[data-row-id^="timer:"]')).not.toBeNull());
  });
});
