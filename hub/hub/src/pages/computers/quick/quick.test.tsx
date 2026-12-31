// The one menu of a computer (quick/): what stands first, that nothing is lost behind More, and that every press reaches the computer
// it was made on, never the one in use. In the sample world atlas is in use; borealis runs too.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, capture, chooseComputer, computerLifecycle, computerLifecycleRoute, computerSel, containersRoute, fixtureSession, fixtureWorld, followRestart, heldChanges, LIFECYCLE, refreshComputerLists, reply, resetRestarts, resetSettling, restartView, settleGone, settlingOf, versionRoute, type FixtureRequest, type FixtureRule } from '@core';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { bump } from '@core/ctx';
import type { MenuEntry } from '@kit';
import { quick } from '@kit/quick/ask';
import { clearToasts, expectNoWayBack, standing, switchAway } from '@app/testing.left';
import { Toaster } from '@kit';
import { toastQueue } from '@kit/states/Toast.store';
import { picked } from '../../../shell/rowActions/picked';
import { PickedBar } from '../../../shell/rowActions/Picked';
import bars from '../../../shell/rowActions/strings.en.json';
import { menuOf, pressIn } from '../cards.testing';
import page from '../page';
import { routes } from '../routes';
import strings from '../strings.en.json';
import { snapshotRoutes } from '../snapshots/routes';
import { arrange } from './entries';
import own from './strings.en.json';

const LONG = { timeout: 20_000 };
const LIMIT = 60_000;
const idOf = (name: string) => fixtureWorld.computers.find((c) => c.name === name)!.id;
const inUse = () => capture().target?.container.id;
/** The answer for these computers was taken: one that comes after the test would leave them "Stopping" in the next one. */
const answered = (...names: string[]) => waitFor(() => { for (const name of names) expect(settlingOf({ id: idOf(name), status: 'stopped' }, LIFECYCLE)).toBeNull(); }, LONG);

/** Snapshots as a server keeps them, by computer, and every request that changes something. */
function world(o: { unread?: boolean; max?: number } = {}) {
  const sent: string[] = [];
  const kept = new Map<string, string[]>();
  const idIn = (r: FixtureRequest) => /\/computers\/([^/]+)/.exec(r.path)?.[1] ?? '';
  const rules: FixtureRule[] = [
    reply(snapshotRoutes.list, (r) => {
      if (o.unread) return answers.refused(500, 'INTERNAL_ERROR');
      const names = kept.get(idIn(r)) ?? [];
      return answers.ok({ data: { computer_id: idIn(r), snapshot_count: names.length, max_snapshots: o.max ?? 10, snapshots: names.map((name) => ({ name, alias: name, created_at: '2026-10-20T09:12:00.000Z', last_used_at: null, expires_at: null, stateful: false, size: 1 })) } });
    }),
    reply(snapshotRoutes.create, (r) => {
      const name = String((r.body as { alias?: string }).alias);
      sent.push(`take ${idIn(r)} ${name}`);
      kept.set(idIn(r), [...(kept.get(idIn(r)) ?? []), name]);
      return answers.ok({ data: { snapshot: { name, alias: name } } });
    }),
    reply(snapshotRoutes.remove, (r) => {
      const name = decodeURIComponent(/\/snapshots\/([^/?]+)/.exec(r.path)?.[1] ?? '');
      sent.push(`drop ${idIn(r)} ${name}`);
      kept.set(idIn(r), (kept.get(idIn(r)) ?? []).filter((x) => x !== name));
      return answers.ok({ data: {} });
    }),
    reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').slice(-2).join(' ')); return answers.ok({ data: {} }); }),
  ];
  return { sent, rules };
}

/** The agents of the computers: they answer, and `restart` lets them go down and come back, as a real restart does. */
function agents() {
  let down = false;
  const rule = reply(versionRoute, () => (down ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] })));
  const restart = async (...names: string[]) => {
    down = true;
    await waitFor(() => { for (const name of names) expect(restartView(idOf(name))).toMatchObject({ at: 'working', doing: 'starting' }); }, LONG);
    down = false;
  };
  return { rule, restart };
}
/** An older restart of this computer, sent elsewhere, that this page still follows. */
const followed = (name: string) => {
  const row = fixtureWorld.computers.find((c) => c.name === name)! as unknown as { id: string; project_id: string; server_name: string };
  act(() => followRestart({ project: { id: row.project_id }, container: { id: row.id, server_name: row.server_name } }, 'restart', null));
  expect(restartView(row.id).at).toBe('working');
};

describe('the menu of a computer', () => {
  afterEach(() => act(() => { quick.clear(); resetSettling(); resetRestarts(); })); // a computer still restarting from the test before takes no change

  it('few entries first, every other one behind More, Delete last', () => {
    const ids = ['settings', 'delete', 'terminal', 'stop', 'realms', 'snapshotNow', 'files', 'desktop', 'restart', 'agent', 'browser', 'copy-values', 'something-new'];
    const all = ids.map((id) => ({ id, label: id, onAction: () => undefined }));
    const { first, rest } = arrange(all, true, [{ id: 'pin', label: 'pin', onAction: () => undefined }]);
    const flat = (x: readonly MenuEntry[]) => x.flatMap((e) => (e === '-' ? [] : [e.id]));
    expect(first.map((e) => (e === '-' ? '-' : e.id))).toEqual(['agent', 'terminal', 'desktop', 'files', '-', 'snapshotNow', 'realms', 'copy-values', 'restart', 'stop']);
    expect(flat(arrange(all, false).first)).toContain('copy-values');
    expect([...flat(first), ...flat(rest)].sort()).toEqual([...ids, 'pin'].sort());
    expect(flat(rest).at(-1)).toBe('delete');
  });

  it('a snapshot is taken of the computer it was asked for, and Undo deletes that one', async () => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    const before = inUse();
    expect(before).not.toBe(idOf('borealis'));
    await pressIn('borealis', `^${own.snapshot}$`);
    await waitFor(() => expect(sent).toHaveLength(1), LONG);
    const [, id, name] = sent[0]!.split(' ');
    expect(id).toBe(idOf('borealis'));
    expect(name).toMatch(/^snap-\d{8}-\d{4}$/);
    expect(inUse()).toBe(before);
    const undo = await waitFor(() => {
      const said = toastQueue().visibleToasts.map((x) => x.content).find((x) => x.action?.label === own.undo);
      if (!said) throw new Error('no Undo');
      return said;
    }, LONG);
    expect(undo.title).toBe(own.taken.replace('{{name}}', 'borealis'));
    await act(async () => { await undo.action!.onAction(); });
    expect(sent.at(-1)).toBe(`drop ${id} ${name}`);
  }, LIMIT);

  it('a switch of realm before the snapshot is answered: what became of it is told by name, without a way to the computer left', async () => {
    const { sent, rules } = world();
    const late = reply(snapshotRoutes.create, () => { sent.push('take'); return { ...answers.ok({ data: { snapshot: { name: 'x', alias: 'x' } } }), delayMs: 1500 }; });
    await renderPage(page, { path: '/computers', rules: [late, ...rules] });
    render(<Toaster />);
    await pressIn('borealis', `^${own.snapshot}$`);
    await waitFor(() => expect(sent).toEqual(['take']), LONG);
    switchAway();
    await expectNoWayBack(await standing(own.open.replace('{{name}}', 'borealis')), own.look);
    expect(toastQueue().visibleToasts.some((x) => x.content.action?.label === own.undo)).toBe(false);
    clearToasts();
  }, LIMIT);

  it('asked before a switch of realm and begun after it: told by name, without a way to a list of the realm shown now', async () => {
    const { rules } = world();
    await renderPage(page, { path: '/computers', rules });
    render(<Toaster />);
    const nobody = 'ffffffffffffffffffffffff';
    for (const [act_, title] of [['snapshot', own.gone], ['start', own.gone], ['stop', own['all.gone']]] as const) {
      // One turn: the ask waits in the queue while the realm changes.
      act(() => { quick.ask(act_, [nobody]); bump('switch'); });
      await expectNoWayBack(await standing(title), own['all.look']);
      clearToasts();
    }
  }, LIMIT);

  it('two snapshots within one minute get two names', async () => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    act(() => quick.ask('snapshot', [idOf('borealis')]));
    await waitFor(() => expect(sent).toHaveLength(1), LONG);
    act(() => quick.ask('snapshot', [idOf('borealis')]));
    await waitFor(() => expect(sent).toHaveLength(2), LONG);
    expect(new Set(sent).size).toBe(2);
  }, LIMIT);

  it.each([['the list cannot be read', { unread: true }], ['there is no room', { max: 0 }]])('takes none when %s', async (_, o) => {
    const { sent, rules } = world(o);
    await renderPage(page, { path: '/computers', rules });
    act(() => quick.ask('snapshot', [idOf('borealis')]));
    await waitFor(() => expect(quick.todo()).toEqual([]), LONG);
    expect(sent).toEqual([]);
  }, LIMIT);

  it.each([['browsers', undefined], ['browser', 'start']] as const)('%s of a computer opens the page about that computer alone', async (entry, win) => {
    const { router } = await renderPage(page, { path: '/computers', rules: world().rules });
    await pressIn('borealis', `^${own[entry]}$`);
    await waitFor(() => expect(router.state.location.pathname).toBe('/browsers'), LONG);
    const search = router.state.location.search as { computer?: string; win?: string };
    expect([search.computer, search.win]).toEqual([idOf('borealis'), win]);
  }, LIMIT);

  it.each(['restart', 'stop'] as const)('%s asks first, with the name, and goes to that computer', async (op) => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    await pressIn('borealis', `^${strings[`menu.${op}`]}`);
    const asks = await screen.findByRole('alertdialog', undefined, LONG).catch(() => screen.findByRole('dialog', undefined, LONG));
    expect(asks).toHaveTextContent('borealis');
    expect(sent).toEqual([]);
    await userEvent.click(within(asks).getByRole('button', { name: strings[`menu.${op}`] }));
    await waitFor(() => expect(sent).toEqual([`${idOf('borealis')} ${op}`]), LONG);
    await answered('borealis');
  }, LIMIT);

  it.each(['stop', 'restart'] as const)('%s of several by their address names them all and goes to each once', async (op) => {
    const { sent, rules } = world();
    const both = ['atlas', 'borealis'].map((name) => computerSel(fixtureWorld.computers.find((c) => c.name === name)!));
    await renderPage(page, { path: `/computers?bulk=${[op, ...both].map(encodeURIComponent).join(',')}`, rules });
    const asks = await screen.findByRole('alertdialog', undefined, LONG).catch(() => screen.findByRole('dialog', undefined, LONG));
    for (const name of ['atlas', 'borealis']) expect(asks).toHaveTextContent(name);
    expect(sent).toEqual([]);
    await userEvent.click(within(asks).getByRole('button', { name: strings[`menu.${op}`] }));
    await waitFor(() => expect([...sent].sort()).toEqual(['atlas', 'borealis'].map((name) => `${idOf(name)} ${op}`).sort()), LONG);
    await answered('atlas', 'borealis');
  }, LIMIT);

  it('Start that this sign-in may not do stays in the menu, off, with the reason', async () => {
    await renderPage(page, { path: '/computers', rules: [fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read', 'computers.actions.stop'] }), ...world().rules] });
    const menu = await menuOf('cedar');
    const start = within(menu).getByRole('menuitem', { name: new RegExp(`^${strings['menu.start']}`) });
    expect(start).toHaveAttribute('aria-disabled', 'true');
    expect(start).toHaveAccessibleDescription(strings['run.stoppedNoStart']);
  }, LIMIT);

  it('Add to realm puts that computer in at once, from the set as it is now, and says so', async () => {
    const sent: unknown[] = [];
    const [first, second] = fixtureWorld.realms;
    const row = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
    const has = [first!.id].filter((id) => row.realm_ids.includes(id)).concat(row.realm_ids).filter((x, i, a) => a.indexOf(x) === i);
    const into = [first!, second!, ...fixtureWorld.realms].find((r) => !has.includes(r.id))!;
    await renderPage(page, { path: '/computers', rules: [
      reply(routes.setRealms, (r) => { sent.push(r.body); return answers.ok({ data: {} }); }),
      reply(routes.read, () => answers.ok({ data: { ...row, realm_ids: has } })),
      // The list says the same as the read of the one computer.
      reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map((c) => (c.id === row.id ? { ...row, realm_ids: has } : c)) } })),
      ...world().rules,
    ] });
    await pressIn('borealis', `^${own.realm}$`);
    const list = await screen.findByRole('dialog', { name: own['realm.of'].replace('{{name}}', 'borealis') }, LONG);
    await userEvent.click(within(list).getByRole('checkbox', { name: new RegExp(into.name) }));
    await waitFor(() => expect(sent).toHaveLength(1), LONG);
    expect(sent[0]).toMatchObject({ realm_ids: [...has, into.id] });
    await waitFor(() => expect(within(list).getByRole('status')).toHaveTextContent(`borealis is in ${into.name}`), LONG);
  }, LIMIT);

  it('several restarted at once: the question names them, and one that was refused is told by its name, the others are not held up', async () => {
    const { sent, rules } = world();
    const refuses = reply(computerLifecycleRoute, () => answers.refused(409, 'CONFLICT'), { when: (r) => r.path.includes(idOf('granite')) });
    const agent = agents();
    await renderPage(page, { path: '/computers', rules: [refuses, agent.rule, ...rules] });
    let through = 0;
    act(() => quick.ask('restart', [idOf('borealis'), idOf('granite')], () => { through++; }));
    const asks = await screen.findByRole('alertdialog', undefined, LONG).catch(() => screen.findByRole('dialog', undefined, LONG));
    expect(asks).toHaveTextContent('borealis');
    expect(asks).toHaveTextContent('granite');
    expect([sent, through]).toEqual([[], 0]);
    await userEvent.click(within(asks).getByRole('button', { name: strings['menu.restart'] }));
    const line = (name: string) => screen.getAllByRole('listitem').find((x) => x.querySelector('bdi')?.textContent === name && x.dataset.step !== undefined)?.dataset.step;
    await waitFor(() => expect([line('borealis'), line('granite')]).toEqual(['now', 'failed']), LONG);
    await waitFor(() => expect(restartView(idOf('borealis')).at).toBe('working'), LONG);
    // The list says "running" all along: it is through only once its agent answers again.
    expect(line('borealis')).toBe('now');
    await agent.restart('borealis');
    await waitFor(() => expect([line('borealis'), line('granite')]).toEqual(['done', 'failed']), LONG);
    expect(screen.getByRole('dialog')).toHaveTextContent('1 of 2 are back.');
    expect([sent, through]).toEqual([[`${idOf('borealis')} restart`], 1]);
  }, LIMIT);

  const says = (title: string) => toastQueue().visibleToasts.some((x) => x.content.title === title);
  const ask = () => screen.findByRole('alertdialog', undefined, LONG).catch(() => screen.findByRole('dialog', undefined, LONG));

  it('the end of a restart is told by name, and a later refusal of the same computer is told once, as what it was', async () => {
    const { rules } = world();
    let refuse = false;
    const answer = reply(computerLifecycleRoute, () => (refuse ? answers.refused(409, 'CONFLICT') : answers.ok({ data: {} })));
    const agent = agents();
    await renderPage(page, { path: '/computers', rules: [answer, agent.rule, ...rules] });
    await pressIn('borealis', `^${strings['menu.restart']}`);
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.restart'] }));
    await agent.restart('borealis');
    await waitFor(() => expect(says(own['done.restart'].replace('{{name}}', 'borealis'))).toBe(true), LONG);
    refuse = true;
    act(() => quick.ask('stop', [idOf('borealis'), idOf('granite')]));
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.stop'] }));
    await waitFor(() => expect(screen.getAllByRole('listitem').filter((x) => x.dataset.step === 'failed')).toHaveLength(2), LONG);
    expect(says(own['not.restart'].replace('{{name}}', 'borealis'))).toBe(false);
  }, LIMIT);

  it.each(['one', 'several'] as const)('the question about %s closes and sends nothing when a computer changed meanwhile', async (which) => {
    const { sent, rules } = world();
    let stopped = false;
    const list = reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map((c) => (stopped && c.name === 'borealis' ? { ...c, status: 'stopped' } : c)) } }));
    await renderPage(page, { path: '/computers', rules: [list, ...rules] });
    if (which === 'one') await pressIn('borealis', `^${strings['menu.stop']}$`);
    else act(() => quick.ask('stop', [idOf('borealis'), idOf('granite')]));
    expect(await ask()).toHaveTextContent('borealis');
    stopped = true;
    await act(async () => { await refreshComputerLists(capture().account ?? null, Date.now() + 1); });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull(), LONG);
    expect(toastQueue().visibleToasts.some((x) => x.content.body === own['all.moved'])).toBe(true);
    expect([sent, quick.todo()]).toEqual([[], []]);
  }, LIMIT);

  const less = () => fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read', 'computers.actions.stop'] });

  it('a sign-in that may only stop: the bar for several offers no snapshot, no restart, no start and no realms', async () => {
    const rows = fixtureWorld.computers.filter((c) => ['borealis', 'cedar'].includes(c.name));
    const listed = rows.map((c) => ({ ...c, state: c.name === 'borealis' ? 'running' : 'stopped' }));
    const Bar = () => <PickedBar computers={listed as never} />;
    await renderPage({ ...page, load: async () => ({ default: Bar }) } as typeof page, { path: '/computers', rules: [less(), ...world().rules] });
    act(() => { for (const c of rows) picked.press(c.id, rows.map((x) => x.id), false); });
    const bar = await screen.findByRole('toolbar', undefined, LONG);
    expect(within(bar).queryByRole('button', { name: bars.snapshot })).toBeNull();
    expect(within(bar).queryByRole('button', { name: /Restart/ })).toBeNull();
    await userEvent.click(within(bar).getByRole('button', { name: bars.more }));
    expect((await screen.findAllByRole('menuitem', undefined, LONG)).map((x) => x.textContent)).toEqual([expect.stringContaining('Stop 1')]);
  }, LIMIT);

  it.each(['snapshot', 'realms'])('an address that asks for %s of several opens nothing for a sign-in without the right', async (kind) => {
    const both = ['atlas', 'borealis'].map((name) => computerSel(fixtureWorld.computers.find((c) => c.name === name)!));
    await renderPage(page, { path: `/computers?bulk=${[kind, ...both].map(encodeURIComponent).join(',')}`, rules: [less(), ...world().rules] });
    await screen.findAllByText('borealis', undefined, LONG);
    await new Promise((done) => { setTimeout(done, 500); });
    expect(screen.queryByRole('dialog')).toBeNull();
  }, LIMIT);

  it('a stop pressed at the computer itself asks for it alone, and a refusal is said there and not in a message as well', async () => {
    const { sent, rules } = world();
    let refuse = false;
    const answer = reply(computerLifecycleRoute, () => answers.refused(409, 'CONFLICT'), { when: () => refuse });
    await renderPage(page, { path: '/computers', rules: [answer, ...rules] });
    await screen.findAllByText('borealis', undefined, LONG);
    const id = idOf('borealis');
    act(() => clearToasts()); // what the tests before were told
    refuse = true;
    const gone = quick.watch(id);
    act(() => quick.one('stop', id));
    expect(await ask()).toHaveTextContent(strings['confirm.stop.title'].replace('{{name}}', 'borealis'));
    expect(sent).toEqual([]);
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.stop'] }));
    await waitFor(() => expect(quick.failed(id)).toBeTruthy(), LONG);
    expect(says(own['not.stop'].replace('{{name}}', 'borealis'))).toBe(false);
    // The list with its buttons is closed: the same refusal needs a message.
    gone();
    act(() => quick.one('stop', id));
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.stop'] }));
    await waitFor(() => expect(says(own['not.stop'].replace('{{name}}', 'borealis'))).toBe(true), LONG);
    expect(quick.failed(id)).toBeUndefined();
    refuse = false;
    act(() => quick.one('stop', id));
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.stop'] }));
    await waitFor(() => expect(sent).toEqual([`${id} stop`]), LONG);
    await answered('borealis');
    expect(quick.todo()).toEqual([]);
  }, LIMIT);

  it('a deleted computer that a late list still has gets no question', async () => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    await screen.findAllByText('borealis', undefined, LONG);
    act(() => { settleGone(idOf('borealis')); quick.ask('stop', [idOf('borealis')]); });
    await waitFor(() => expect(says(own['all.gone'])).toBe(true), LONG);
    expect(sent).toEqual([]);
  }, LIMIT);

  it('several restarted, and nobody sees them back: it is said that this is not known, also once the watch ends, and nothing is claimed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      act(() => { while (toastQueue().visibleToasts.length) toastQueue().close(toastQueue().visibleToasts[0]!.key); });
      await renderPage(page, { path: '/computers', rules: [reply(versionRoute, () => answers.lost()), ...world().rules] });
      const ids = [idOf('borealis'), idOf('granite')];
      act(() => quick.ask('restart', ids));
      await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.restart'] }));
      await waitFor(() => expect(ids.map((id) => restartView(id).at)).toEqual(['working', 'working']), LONG);
      await act(async () => { await vi.advanceTimersByTimeAsync(310_000); });
      expect(ids.map((id) => restartView(id).at)).toEqual(['slow', 'slow']);
      expect(screen.getByRole('dialog')).toHaveTextContent('0 of 2 are back.');
      // The window closed now: they are told as not known, and watched on.
      await userEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: own['all.close'] }).at(-1)!);
      const unknown = () => toastQueue().visibleToasts.some((x) => String(x.content.title).includes('borealis') && x.content.tone === 'unknown');
      await waitFor(() => expect(unknown()).toBe(true), LONG);
      act(() => resetRestarts()); // the watch ends, unseen
      await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
      expect(unknown()).toBe(true);
      expect(toastQueue().visibleToasts.map((x) => x.content.title).join()).not.toMatch(/Restarted/);
    } finally { vi.useRealTimers(); }
  }, LIMIT);

  it('restarted together while an older restart of one is still followed: when that watch ends without seeing it back, only the other one counts', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await renderPage(page, { path: '/computers', rules: [agents().rule, ...world().rules] });
      await screen.findAllByText('borealis', undefined, LONG);
      followed('borealis');
      act(() => quick.ask('restart', [idOf('borealis'), idOf('granite')]));
      await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.restart'] }));
      await waitFor(() => expect(restartView(idOf('granite')).at).toBe('working'), LONG);
      // Both agents answer all along. For granite that is enough after a minute; the older watch of borealis gives up without a proof.
      await act(async () => { await vi.advanceTimersByTimeAsync(75_000); });
      expect([idOf('borealis'), idOf('granite')].map((id) => restartView(id).at)).not.toContain('working');
      expect(screen.getByRole('dialog')).toHaveTextContent('1 of 2 are back.');
    } finally { vi.useRealTimers(); }
  }, LIMIT);

  it('one restarted while an older restart of it is still followed: when that watch ends without seeing it back, it is said that this is not known', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      act(() => { while (toastQueue().visibleToasts.length) toastQueue().close(toastQueue().visibleToasts[0]!.key); });
      await renderPage(page, { path: '/computers', rules: [agents().rule, ...world().rules] });
      await screen.findAllByText('borealis', undefined, LONG);
      followed('borealis');
      await pressIn('borealis', `^${strings['menu.restart']}`);
      await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.restart'] }));
      await act(async () => { await vi.advanceTimersByTimeAsync(75_000); });
      expect(restartView(idOf('borealis')).at).not.toBe('working');
      expect(says(own['done.restart'].replace('{{name}}', 'borealis'))).toBe(false);
      expect(says(own.maybe.replace('{{name}}', 'borealis'))).toBe(true);
    } finally { vi.useRealTimers(); }
  }, LIMIT);

  it('a question for other computers is asked at once while the first ones, their window closed, still go on', async () => {
    const { rules } = world();
    const slow = reply(computerLifecycleRoute, () => ({ ...answers.ok({ data: {} }), delayMs: 3000 }));
    const agent = agents();
    await renderPage(page, { path: '/computers', rules: [slow, agent.rule, ...rules] });
    act(() => quick.ask('restart', [idOf('borealis'), idOf('granite')]));
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.restart'] }));
    await userEvent.click(within(await screen.findByRole('dialog', undefined, LONG)).getAllByRole('button', { name: own['all.close'] }).at(-1)!);
    act(() => quick.ask('stop', [idOf('atlas'), idOf('harbor')]));
    const next = await ask();
    expect(next).toHaveTextContent('harbor');
    expect(says(own['all.did.restart'].replace('{{names}}', 'borealis, granite'))).toBe(false);
    await userEvent.click(within(next).getByRole('button', { name: 'Cancel' }));
    await agent.restart('borealis', 'granite');
    await waitFor(() => expect(toastQueue().visibleToasts.map((x) => x.content.title).join()).toMatch(/^.*Restarted: .*borealis.*granite|Restarted: .*granite.*borealis/), LONG);
  }, LIMIT);

  it('two realms pressed, and the list closed before the answers: both are saved, and each is told by name', async () => {
    const [first, ...others] = fixtureWorld.realms;
    const row = { ...fixtureWorld.computers.find((c) => c.name === 'borealis')!, realm_ids: [first!.id] };
    let has = row.realm_ids;
    await renderPage(page, { path: '/computers', rules: [
      reply(routes.setRealms, (r) => { has = (r.body as { realm_ids: string[] }).realm_ids; return { ...answers.ok({ data: {} }), delayMs: 800 }; }),
      reply(routes.read, () => answers.ok({ data: { ...row, realm_ids: has } })),
      reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map((c) => (c.id === row.id ? row : c)) } })),
      ...world().rules,
    ] });
    await pressIn('borealis', `^${own.realm}$`);
    const list = await screen.findByRole('dialog', { name: own['realm.of'].replace('{{name}}', 'borealis') }, LONG);
    for (const into of others.slice(0, 2)) await userEvent.click(within(list).getByRole('checkbox', { name: new RegExp(into.name) }));
    await userEvent.keyboard('{Escape}');
    for (const into of others.slice(0, 2)) await waitFor(() => expect(says(own['realm.added'].replace('{{name}}', 'borealis').replace('{{realm}}', into.name))).toBe(true), LONG);
    expect(has).toEqual([first, ...others.slice(0, 2)].map((r) => r!.id));
  }, LIMIT);

  it('a second realm pressed behind an answer that was lost is told as not sent, though the whole Realms window takes the list\'s place', async () => {
    const [first, ...others] = fixtureWorld.realms;
    const row = { ...fixtureWorld.computers.find((c) => c.name === 'borealis')!, realm_ids: [first!.id] };
    let puts = 0;
    await renderPage(page, { path: '/computers', rules: [
      reply(routes.setRealms, () => { puts++; return answers.lost(400); }),
      reply(routes.read, () => answers.ok({ data: row })),
      reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map((c) => (c.id === row.id ? row : c)) } })),
      ...world().rules,
    ] });
    await pressIn('borealis', `^${own.realm}$`);
    const list = await screen.findByRole('dialog', { name: own['realm.of'].replace('{{name}}', 'borealis') }, LONG);
    for (const into of others.slice(0, 2)) await userEvent.click(within(list).getByRole('checkbox', { name: new RegExp(into.name) }));
    await waitFor(() => expect(toastQueue().visibleToasts.some((x) => x.content.title === own['realm.not'].replace('{{name}}', 'borealis') && x.content.body === own['realm.behind'])).toBe(true), LONG);
    expect(puts).toBe(1);
  }, LIMIT);

  it('one picked that is not in the list now is said in the question for the others', async () => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    act(() => quick.ask('stop', [idOf('borealis'), 'ffffffffffffffffffffffff']));
    const asks = await ask();
    expect(asks).toHaveTextContent('borealis');
    expect(asks).toHaveTextContent(own['all.lack_one'].replace('{{count}}', '1'));
    expect(sent).toEqual([]);
  }, LIMIT);

  it('No to the question for several sends nothing and keeps the choice', async () => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    let through = 0;
    act(() => quick.ask('stop', [idOf('borealis'), idOf('granite')], () => { through++; }));
    const asks = await screen.findByRole('alertdialog', undefined, LONG).catch(() => screen.findByRole('dialog', undefined, LONG));
    await userEvent.click(within(asks).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(quick.todo()).toEqual([]), LONG);
    expect([sent, through]).toEqual([[], 0]);
  }, LIMIT);

  it('Start goes to the computer whose menu it is', async () => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    await pressIn('cedar', `^${strings['menu.start']}$`);
    await waitFor(() => expect(sent).toEqual([`${idOf('cedar')} start`]), LONG);
  }, LIMIT);

  it('the message about a stop nobody knows the end of goes when that computer is deleted', async () => {
    // Only so many messages show at once: those of the tests before leave.
    act(() => { while (toastQueue().visibleToasts.length) toastQueue().close(toastQueue().visibleToasts[0]!.key); });
    await renderPage(page, { path: '/computers', rules: [reply(computerLifecycleRoute, () => answers.lost()), ...world().rules] });
    await pressIn('harbor', `^${strings['menu.stop']}$`);
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.stop'] }));
    const open = () => toastQueue().visibleToasts.some((x) => x.content.title === own.maybe.replace('{{name}}', 'harbor'));
    await waitFor(() => expect(open()).toBe(true), LONG);
    act(() => settleGone(idOf('harbor')));
    await waitFor(() => expect(open()).toBe(false), LONG);
  }, LIMIT);

  it('the message about a restart nobody knows the end of goes when its held change is let go, and nothing is claimed', async () => {
    act(() => { while (toastQueue().visibleToasts.length) toastQueue().close(toastQueue().visibleToasts[0]!.key); });
    await renderPage(page, { path: '/computers', rules: [reply(computerLifecycleRoute, () => answers.lost()), ...world().rules] });
    await pressIn('borealis', `^${strings['menu.restart']}`);
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.restart'] }));
    const maybe = own.maybe.replace('{{name}}', 'borealis');
    await waitFor(() => expect(says(maybe)).toBe(true), LONG);
    const held = () => heldChanges('computer.lifecycle').find((h) => (h.identity as { computer?: unknown } | null)?.computer === idOf('borealis'));
    expect(held()).toBeDefined();
    await act(async () => { await computerLifecycle.forPage('computers').dismiss({ id: idOf('borealis'), op: 'restart' }, held()!.hold!); });
    expect(held()).toBeUndefined();
    await waitFor(() => expect(says(maybe)).toBe(false), LONG);
    expect(says(own['done.restart'].replace('{{name}}', 'borealis'))).toBe(false);
  }, LIMIT);

  it('several stopped, and the list shown lacks them for a while: their message goes once they are seen stopped', async () => {
    act(() => { while (toastQueue().visibleToasts.length) toastQueue().close(toastQueue().visibleToasts[0]!.key); });
    const two = ['harbor', 'borealis'];
    let shows: 'as they were' | 'without them' | 'stopped' = 'as they were';
    const list = reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.flatMap((c) => (!two.includes(c.name) || shows === 'as they were' ? [c] : shows === 'stopped' ? [{ ...c, status: 'stopped' }] : [])) } }));
    const slow = reply(computerLifecycleRoute, () => ({ ...answers.ok({ data: {} }), delayMs: 1500 }));
    await renderPage(page, { path: '/computers', rules: [list, slow, ...world().rules] });
    act(() => quick.ask('stop', two.map(idOf)));
    await userEvent.click(within(await ask()).getByRole('button', { name: strings['menu.stop'] }));
    shows = 'without them';
    await userEvent.click(within(await screen.findByRole('dialog', undefined, LONG)).getAllByRole('button', { name: own['all.close'] }).at(-1)!);
    const open = () => toastQueue().visibleToasts.some((x) => x.content.title === own.maybe.replace('{{name}}', 'harbor, borealis'));
    await waitFor(() => expect(open()).toBe(true), LONG);
    shows = 'stopped';
    await act(async () => { await refreshComputerLists(capture().account ?? null, Date.now() + 1); });
    await waitFor(() => expect(open()).toBe(false), LONG);
    expect(says(own['all.did.stop'].replace('{{names}}', 'harbor, borealis'))).toBe(true);
  }, LIMIT);

  it('Settings and All snapshots open that computer; the one in use stays', async () => {
    const { router } = await renderPage(page, { path: '/computers', rules: world().rules });
    const before = inUse();
    for (const [label, tab] of [[own.settings, /^settings$/], [own['snapshot.all'],/^(backups|storage)$/]] as const) {
      await pressIn('borealis', `^${label}$`);
      await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: expect.stringContaining('borealis'), tab: expect.stringMatching(tab) }), LONG);
      await act(async () => { await router.navigate({ to: '/computers' } as never); });
    }
    expect(inUse()).toBe(before);
  }, LIMIT);

  it('a menu opened for one computer keeps to it when another is chosen meanwhile', async () => {
    const { sent, rules } = world();
    await renderPage(page, { path: '/computers', rules });
    const menu = await menuOf('borealis');
    act(() => { chooseComputer(fixtureWorld.computers.find((c) => c.name === 'granite')!); });
    await userEvent.click(within(menu).getByRole('menuitem', { name: new RegExp(`^${own.snapshot}$`) }));
    await waitFor(() => expect(sent[0]).toContain(idOf('borealis')), LONG);
  }, LIMIT);
});
