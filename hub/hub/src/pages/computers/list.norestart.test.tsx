// A failed computer whose sign-in may not restart it: its row offers Restart switched off, with the reason, never a bare
// cell. With the right, the same row offers Restart as a working button.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, computerLifecycleRoute, computerStatsRoute, knownVersion, projectStatsRoute, reply, resetRestarts, RESTART_ASK_MS, RESTART_ENDS_MS, restartView, versionRoute } from '@core';
import { computers } from './fixtures';
import { links } from './links';
import { selOf } from './logic';
import page from './page';
import { closeToast, toastQueue } from '@kit/states/Toast.store';
import overview from './parts/inside/overview/strings.en.json';
import strings from './strings.en.json';

afterEach(() => { for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); resetRestarts(); vi.useRealTimers(); });

// The row (a table or list row, or a card) that names the computer.
const rowOf = async (name: string) => (await screen.findAllByText(name, {}, { timeout: 20000 })).map((e) => e.closest('[data-row-id], article')).find(Boolean) as HTMLElement;

/** The versions come after the list: what is ready is said at the page's edge (kit/states/restartNotice.ts). */
const notice = (title: string) => waitFor(() => {
  const said = toastQueue().visibleToasts.find((x) => x.content.title === title);
  expect(said).toBeDefined();
  return said!.content;
}, { timeout: 20000 });
/** The list is opened again: what is known by then stands over it. */
async function openAgain({ history, load }: { history: { push: (to: string) => void }; load: () => Promise<unknown> }) {
  await act(async () => { history.push('/computers?sel=' + selOf(computers[0]!)); await load(); });
  await act(async () => { history.push('/computers'); await load(); });
}

describe('computers list: a failed computer without restart rights', () => {
  it('shows Restart off, saying why, and pressing it sends nothing', async () => {
    await renderPage(page, { path: '/computers', state: 'noRestart' });
    const row = await rowOf('ember');
    const restart = within(row).getByRole('button', { name: strings['menu.restart'] });
    expect(restart).toHaveAttribute('aria-disabled', 'true');
    expect(restart).toHaveAccessibleDescription(strings['row.restart.noRight']);
    await userEvent.click(restart);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 40000);

  it('the List offers the same Restart, off with the same reason', async () => {
    await renderPage(page, { path: '/computers', state: 'noRestart' });
    await rowOf('ember');
    await userEvent.click(screen.getByRole('radio', { name: /^List$/i }));
    await screen.findByRole('table');
    const restart = within(await rowOf('ember')).getByRole('button', { name: strings['menu.restart'] });
    expect(restart).toHaveAttribute('aria-disabled', 'true');
    expect(restart).toHaveAccessibleDescription(strings['row.restart.noRight']);
  }, 40000);

  it('a new version that is known later than the list is said over it, in words alone', async () => {
    await renderPage(page, { path: '/computers', state: 'noRestart' });
    await rowOf('ember');
    expect(await screen.findByText(strings['version.one'].replace('{{name}}', 'atlas'), {}, { timeout: 20000 })).toBeVisible();
    expect(screen.queryByRole('button', { name: strings['version.ask'] })).toBeNull();
    expect(screen.queryByText('Restart atlas to update it')).toBeNull();
    expect(toastQueue().visibleToasts).toEqual([]);
  }, 40000);

  it('with the right, the failed row offers a working Restart', async () => {
    await renderPage(page, { path: '/computers', state: 'limited' });
    const row = await rowOf('ember');
    const restart = within(row).getByRole('button', { name: `${strings['menu.restart']} ember` });
    expect(restart).not.toHaveAttribute('aria-disabled', 'true');
  }, 40000);
});

it('labels atlas and sends just one group restart even after 31 minutes', async () => {
  const sent: string[] = [];
  let checks = 0;
  await renderPage(page, { path: '/computers', rules: [
    reply(computerStatsRoute, () => { checks++; return answers.refused(500, 'SERVER_ERROR'); }),
    reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.refused(403, 'FORBIDDEN'); }),
  ] });
  // One computer: its own card says it, and pressing the word asks. The notice at the edge says it too, and no row comes over the list.
  const word = async () => within(await rowOf('atlas')).findByRole('button', { name: 'New version' }, { timeout: 20000 });
  expect(await word()).toBeVisible();
  const said = await notice('Restart atlas to update it');
  expect(said.body).toMatch(/Some features may not work until you do\./);
  expect(said.action?.label).toBe('Restart');
  expect(screen.queryByText('Restart atlas to update it')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Restart…' })).toBeNull();
  expect(within(await rowOf('borealis')).queryByText('New version')).toBeNull();
  await userEvent.click(screen.getByRole('radio', { name: /^List$/i }));
  await screen.findByRole('table');
  await userEvent.click(await word());
  // One computer: the window names it and says what for; there is nothing to tick.
  const question = await screen.findByRole('alertdialog', { name: 'Restart atlas for the new version?' });
  expect(within(question).queryByRole('checkbox')).toBeNull();
  expect(within(question).getByRole('button', { name: 'Restart atlas' })).toBeVisible();
  expect(question).toHaveTextContent('Saved files stay.');
  await userEvent.keyboard('{Escape}');
  expect(sent).toEqual([]);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + 31 * 60_000);
  await userEvent.click(await word());
  const again = await screen.findByRole('alertdialog', { name: 'Restart atlas for the new version?' });
  await waitFor(() => expect(checks).toBe(1));
  expect(sent).toEqual([]);
  await userEvent.click(within(again).getByRole('button', { name: 'Restart atlas' }));
  expect(await within(again).findByText('Restart refused')).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain('/' + computers[0]!.id + '/restart');
  // Nothing waits any more: closing the window stops nothing.
  expect(again).not.toHaveTextContent(strings['version.closeWarning']);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('alertdialog', { name: /Restart atlas for/ })).toBeNull());
  // Refused, so it still waits: the notice is back.
  await notice('Restart atlas to update it');
  expect(sent).toHaveLength(1);
}, 40000);

describe('two updates on one server', () => {
  const first = computers[0]!;
  const second = computers.find((c) => c.id !== first.id && c.status === 'running' && c.server_name === first.server_name)!;
  async function confirm(result: 'current' | 'old' | 'refused' | 'retry' | 'silent' | 'locked', next?: { up: boolean; current: boolean; reads: number; fail?: boolean; delay?: number }) {
    const sent: string[] = [];
    const newest = '20261228-124500';
    await renderPage(page, { path: '/computers', rules: [
      reply(projectStatsRoute, (r) => answers.ok({ data: { stats: [first, second].filter((c) => r.path.includes(c.project_id)).map(({ id }) => {
        const ready = id === first.id ? !sent.length || result !== 'current' : !next?.current;
        return { id, hoody_programs: { running_version: ready ? '20261224-101112' : newest, available_version: newest, update_ready: ready } };
      }) } })),
      reply(computerLifecycleRoute, (r) => {
        sent.push(r.path);
        return result === 'refused' || result === 'retry' ? answers.refused(403, 'FORBIDDEN') : answers.ok({ data: {} });
      }),
      reply(versionRoute, (r) => {
        const up = result !== 'silent' && (!sent.length || (r.target?.container.id === second.id ? next?.up ?? result === 'retry' : !!next));
        return up ? answers.ok({ capabilities: [] }) : answers.pending5xx();
      }),
      reply(computerStatsRoute, () => {
        if (next) next.reads++;
        if (next?.fail) return answers.refused(500, 'SERVER_ERROR');
        const ready = next && !next.current;
        return answers.ok({ data: {
          id: second.id, hoody_programs: { running_version: ready ? '20261224-101112' : newest, available_version: newest, update_ready: !!ready },
        } }, next?.delay ?? 0);
      }, { when: (r) => r.path.includes(second.id) }),
    ] });
    const said = await notice('Restart 2 computers to update them');
    act(() => { said.action!.onAction(); });
    const dialog = await screen.findByRole('alertdialog');
    if (result !== 'refused' && result !== 'retry') vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Restart 2 computers' }));
    if (result === 'silent' || result === 'locked') return { dialog, sent };
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toContain('/' + first.id + '/restart');
    return { dialog, sent };
  }

  it('a silent first computer leaves the second skipped with its name', async () => {
    const { dialog, sent } = await confirm('silent');
    expect(await within(dialog).findByText(/The restart goes out/)).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000); });
    expect(await within(dialog).findByText('Nothing was sent')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(dialog).toHaveTextContent(`Skipped, because the restart of ${first.name} on the same server was not sent.`);
    expect(dialog).not.toHaveTextContent("Didn't come back");
    expect(sent).toEqual([]);
  }, 40000);

  it('says that nothing was sent, and offers it again, when another tab held the lock for two minutes', async () => {
    const real = (navigator.locks as unknown as { request: (...a: unknown[]) => Promise<unknown> }).request;
    let free!: () => void;
    const gate = new Promise<void>((r) => { free = r; });
    Object.defineProperty(navigator, 'locks', { configurable: true, writable: true, value: { request: (...a: unknown[]) => gate.then(() => real(...a)) } });
    const { dialog, sent } = await confirm('locked');
    for (let i = 0; i < 25 && restartView(first.id).at !== 'notSent'; i++) await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(await within(dialog).findByText('Nothing was sent')).toBeVisible();
    expect(dialog).toHaveTextContent(`Skipped, because the restart of ${first.name} on the same server was not sent.`);
    expect(sent).toEqual([]);
    await act(async () => { free(); });
    vi.useRealTimers();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toContain('/' + first.id + '/restart');
  }, 40000);

  it.each(['old', 'current', 'silent', 'failed read', 'closed', 'closed during read'])('the second computer is down at its turn, then %s', async (result) => {
    const next = { up: false, current: false, reads: 0, fail: result === 'failed read', delay: result === 'closed during read' ? 2_000 : 0 };
    const { dialog, sent } = await confirm('old', next);
    const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    for (let i = 0; i < 25 && restartView(second.id).at === 'idle'; i++) await advance(RESTART_ASK_MS);
    expect(await within(dialog).findByText('Back online')).toBeVisible();
    expect(await within(dialog).findByText(/The restart goes out/)).toBeVisible();
    expect(dialog).toHaveTextContent("Waiting · The computer isn't answering right now. The restart goes out as soon as it answers.");
    expect(dialog).toHaveTextContent(strings['version.closeWarning']);
    expect(dialog).not.toHaveTextContent('Restarting');
    expect(sent).toHaveLength(1);
    expect(next.reads).toBe(0);
    if (result === 'closed') await userEvent.keyboard('{Escape}');
    next.up = result !== 'silent';
    next.current = result === 'current';
    await advance(next.up ? RESTART_ASK_MS + 100 : 120_000);
    expect(next.reads).toBe(result === 'closed' || !next.up ? 0 : 1);
    if (result.startsWith('closed')) {
      if (next.delay) await userEvent.keyboard('{Escape}');
      await advance(120_000);
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(sent).toHaveLength(1);
      return;
    }
    if (next.current) {
      expect(await within(dialog).findByText('Up to date')).toBeVisible();
      expect(sent).toHaveLength(1);
      return;
    }
    if (!next.up || next.fail) {
      expect(await within(dialog).findByText('Nothing was sent')).toBeVisible();
      expect(dialog).not.toHaveTextContent("Didn't come back");
      expect(sent).toHaveLength(1);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    }
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toContain('/' + second.id + '/restart');
    expect(within(dialog).getByText('Restarting')).toBeVisible();
    await advance(RESTART_ASK_MS * 2);
    expect(sent).toHaveLength(2);
  }, 40000);

  for (const result of ['current', 'old'] as const) {
    it(`keeps the slow step and names the blocker when the version is ${result}`, async () => {
      const { dialog, sent } = await confirm(result);
      expect(dialog).toHaveTextContent(strings['version.closeWarning']);
      await act(async () => {
        const ends = Date.now() + RESTART_ENDS_MS;
        while (Date.now() < ends && restartView(first.id).at === 'working') {
          await vi.advanceTimersByTimeAsync(RESTART_ASK_MS);
        }
      });
      const current = result === 'current';
      expect(await within(dialog).findByText(current ? "The new version is there, but the computer isn't answering yet." : "Didn't come back")).toBeVisible();
      expect(dialog).toHaveTextContent(`Skipped, because ${first.name} on the same server ${current ? "isn't answering yet" : "didn't come back"}.`);
      expect(dialog).not.toHaveTextContent(strings['version.closeWarning']);
      const link = within(dialog).getByRole('link', { name: `Look at ${first.name}` });
      expect(link.getAttribute('href')).toContain(links.item(selOf(first)));
      await userEvent.click(link);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(await screen.findByRole('heading', { level: 1, name: first.name })).toBeVisible();
      expect(sent).toHaveLength(1);
    }, 40000);
  }

  it('withdraws the retry without sending when the skipped computer no longer needs it', async () => {
    const { dialog, sent } = await confirm('refused');
    const retry = await within(dialog).findByRole('button', { name: 'Restart anyway' });
    await act(async () => {
      await api(computerStatsRoute, { params: { id: second.id } });
      retry.click();
    });
    expect(within(dialog).queryByRole('button', { name: 'Restart anyway' })).toBeNull();
    expect(restartView(second.id).at).toBe('idle');
    expect(sent).toHaveLength(1);
  }, 40000);

  for (const presses of [1, 2]) {
    it(`names a refused restart and sends only the skipped computer once after ${presses} press(es)`, async () => {
      const { dialog, sent } = await confirm('retry');
      const retry = await within(dialog).findByRole('button', { name: 'Restart anyway' });
      expect(dialog).toHaveTextContent(`Skipped, because the restart of ${first.name} on the same server was refused.`);
      act(() => { for (let i = 0; i < presses; i++) retry.click(); });
      await waitFor(() => expect(within(dialog).getAllByText('Restart refused')).toHaveLength(2));
      expect(sent).toHaveLength(2);
      expect(sent[1]).toContain('/' + second.id + '/restart');
      expect(within(dialog).queryByRole('button', { name: 'Restart anyway' })).toBeNull();
    }, 40000);
  }
});

it('closes the group question without sending when the last update is no longer ready', async () => {
  const sent: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  // The server says the same whether one computer or its project is asked: from the jump on, atlas needs nothing any more.
  let done = false;
  const atlas = async () => {
    if (done) await gate;
    const newest = '20261228-124500';
    return { id: computers[0]!.id, hoody_programs: { running_version: done ? newest : '20261224-101112', available_version: newest, update_ready: !done } };
  };
  await renderPage(page, { path: '/computers', rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ data: {} }); }),
    reply(computerStatsRoute, async () => answers.ok({ data: await atlas() })),
    reply(projectStatsRoute, async () => answers.ok({ data: { stats: [await atlas()] } })),
  ] });
  const word = await screen.findByRole('button', { name: 'New version' }, { timeout: 20000 });
  done = true;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() + 31 * 60_000);
  await userEvent.click(word);
  expect(await screen.findByRole('alertdialog', { name: 'Restart atlas for the new version?' })).toBeVisible();
  release();
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(screen.queryByText('New version')).toBeNull();
  expect(screen.queryByText('Restart atlas to update it')).toBeNull();
  expect(sent).toEqual([]);
}, 40000);

it('shows only the words of the update without restart rights', async () => {
  const { router } = await renderPage(page, { path: '/computers', state: 'noRestart' });
  await waitFor(() => expect(knownVersion(computers[0]!.id)?.programs?.ready).toBe(true), { timeout: 20000 });
  expect(toastQueue().visibleToasts).toHaveLength(0);
  await openAgain({ history: router.history, load: () => router.load() });
  expect(await screen.findByText('atlas can take a new version.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Restart…' })).toBeNull();
  // Who can only read it can put it away too.
  await userEvent.click(screen.getByRole('button', { name: 'Later' }));
  expect(screen.queryByText('atlas can take a new version.')).toBeNull();
}, 40000);

it('counts only running computers with confirmed updates; Later puts the band away, never the words on the cards', async () => {
  const rows = computers.filter((c) => c.status === 'running').slice(0, 3);
  const { router } = await renderPage(page, { path: '/computers', rules: [
    reply(projectStatsRoute, (r) => answers.ok({ data: { stats: rows.filter((c) => r.path.includes(c.project_id)).map(({ id }) => ({
      id, hoody_programs: { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true },
    })) } })),
  ] });
  await notice('Restart 3 computers to update them');
  // While the question about one computer is open no notice can put others in its place. Closed without a restart, it is said again.
  await userEvent.click(within(await rowOf(rows[0]!.name)).getByRole('button', { name: 'New version' }));
  const one = await screen.findByRole('alertdialog', { name: `Restart ${rows[0]!.name} for the new version?` });
  expect(toastQueue().visibleToasts).toEqual([]);
  expect(within(one).getByRole('button', { name: `Restart ${rows[0]!.name}` })).toBeEnabled();
  await userEvent.keyboard('{Escape}');
  await notice('Restart 3 computers to update them');
  // One notice for all. Closing it is no "Later": the "!" and the words on the cards stay, and the row stands first the next time.
  expect(toastQueue().visibleToasts).toHaveLength(1);
  act(() => closeToast(toastQueue().visibleToasts[0]!.key));
  expect(rows.map((c) => knownVersion(c.id)?.later)).toEqual([false, false, false]);
  expect(screen.getAllByRole('button', { name: 'New version' })).toHaveLength(3);
  expect(screen.queryByText('Restart 3 computers to update them')).toBeNull();
  await openAgain({ history: router.history, load: () => router.load() });
  expect(await screen.findByText('Restart 3 computers to update them')).toBeVisible();
  expect(toastQueue().visibleToasts).toHaveLength(0);
  // Side by side, so not the look for the end of a sentence: under a finger its margins pull a button over its neighbours.
  for (const name of ['Restart…', 'Later']) expect(screen.getByRole('button', { name })).not.toHaveClass('sentence');
  await userEvent.click(screen.getByRole('button', { name: 'Later' }));
  expect(screen.queryByText('Restart 3 computers to update them')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Restart…' })).toBeNull();
  expect(screen.getAllByRole('button', { name: 'New version' })).toHaveLength(3);
  // The word on a card asks about that computer alone.
  await userEvent.click(within(await rowOf(rows[1]!.name)).getByRole('button', { name: 'New version' }));
  expect(await screen.findByRole('alertdialog', { name: `Restart ${rows[1]!.name} for the new version?` })).toBeVisible();
}, 40000);

it('an older API leaves the list and Overview usable without any version or start claims', async () => {
  const atlas = computers[0]!;
  const rows = computers.filter((c) => c.status === 'running');
  const { router } = await renderPage(page, { path: '/computers', rules: [
    reply(projectStatsRoute, (r) => answers.ok({ data: { stats: rows.filter((c) => r.path.includes(c.project_id)).map(({ id }) => ({ id })) } })),
    reply(computerStatsRoute, answers.ok({ data: { processes: 17, cpu: { current_usage_percent: 12 } } })),
  ] });
  await rowOf('atlas');
  await waitFor(() => {
    for (const c of rows) expect(knownVersion(c.id)).toMatchObject({ programs: null, started: null });
  });
  expect(screen.queryByText('New version')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Later' })).toBeNull();
  expect(screen.queryByText(/can take a new version|to update (it|them)/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Restart…' })).toBeNull();
  await act(async () => { router.history.push('/computers?sel=atlas.00a1'); await router.load(); });
  await userEvent.click(await screen.findByRole('button', { name: overview['where.usage'] }, { timeout: 20000 }));
  const processes = await screen.findByText(overview['where.processes'], { selector: 'dt' }, { timeout: 20000 });
  expect(processes.nextElementSibling).toHaveTextContent('17');
  expect(knownVersion(atlas.id)).toMatchObject({ programs: null, started: null });
  expect(document.body).not.toHaveTextContent(/New version|Running since|Up to date since|Up for/);
  expect(screen.queryByRole('button', { name: 'Later' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
}, 40000);
