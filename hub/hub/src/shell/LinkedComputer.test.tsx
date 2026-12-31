// Logs, Scripts and the SSH key tab show the computer their link names before they draw anything (Schedules: its own link.computer.test.tsx, with a
// press on Delete). One match becomes the top bar's computer and the parameter leaves the address; two are both shown and nothing
// of the page is drawn; a match on a list that goes on waits for the rest of it.
import { answers, chooseComputer, computerHandle, computerSel, containersRoute, CoreQueryProvider, fixtureWorld, queryClient, reply, useCurrentComputer, type FixtureRule } from '@core';
import { onlineManager } from '@tanstack/react-query';
import { act, renderHook, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import keys from '../pages/keys/page';
import logs from '../pages/logs/page';
import programs from '../pages/programs/page';
import scripts from '../pages/scripts/page';
import tunnels from '../pages/tunnels/page';
import vms from '../pages/vms/page';
import strings from './strings.en.json';

const [A, B] = fixtureWorld.computers as unknown as [typeof fixtureWorld.current, typeof fixtureWorld.current];
const TWIN = { ...B, id: `${'d'.repeat(20)}${B.id.slice(-4)}` };
const OTHER = { ...B, id: 'f'.repeat(24), name: 'other' };
const old = `${B.name}.${B.id.slice(-4)}`;
const list = (first: readonly unknown[], second?: readonly unknown[], fail = false): FixtureRule =>
  reply(containersRoute, (r) => {
    const n = Number(r.query.page ?? 1);
    if (n === 2 && fail) return answers.refused(500, 'SERVER_ERROR');
    return answers.ok({ data: { computers: n === 2 ? second ?? [] : first, pagination: { totalPages: second ? 2 : 1 } } });
  }, { when: (r) => r.query.include_expired !== 'true' });
const shown = () => renderHook(() => useCurrentComputer()?.container.id, { wrapper: CoreQueryProvider }).result.current;
afterEach(() => { act(() => void chooseComputer(A)); });

it.each([['Programs', programs, '/programs'], ['Tunnels', tunnels, '/tunnels'], ['Virtual machines', vms, '/vms']] as const)('%s: a link that names B while the top bar shows A shows B', async (_name, page, path) => {
  const r = await renderPage(page, { realm: 'all', rules: [list([A, B])], path: `${path}?computer=${encodeURIComponent(computerSel(B))}` });
  await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('computer'), { timeout: 12_000 });
  expect(shown()).toBe(B.id);
}, 40_000);

describe.each([['Logs', logs, '/logs'], ['Scripts', scripts, '/scripts'], ['SSH key', keys, '/keys/ssh']] as const)('%s: a link that names its computer', (_name, page, path) => {
  const open = (computer: string, rule: FixtureRule) => renderPage(page, { realm: 'all', rules: [rule], path: `${path}?computer=${encodeURIComponent(computer)}` });
  // Scripts lists every computer: the link's one stays in the address as the list's own filter.
  const took = (r: Awaited<ReturnType<typeof open>>, c: { id: string; name: string }) =>
    waitFor(() => expect((r.router.state.location.search as { computer?: string }).computer).toBe(path === '/scripts' ? computerHandle(c) : undefined), { timeout: 12_000 });

  it('a link of now to B while the top bar shows A: B is shown', async () => {
    const r = await open(computerSel(B), list([A, B]));
    await took(r, B);
    expect(shown()).toBe(B.id);
  }, 40_000);

  it('an old address with a whole computer id opens exactly that computer, also beside another one of the same name and last four', async () => {
    const r = await open(B.id, list([A, TWIN, B]));
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('computer'), { timeout: 12_000 });
    expect(shown()).toBe(B.id);
  }, 40_000);

  it('a whole computer id that no computer has: said, and the top bar keeps its computer', async () => {
    const r = await open('c0ffee00000000000000beef', list([A, B]));
    expect(await screen.findByText(strings['lc.none.title'], undefined, { timeout: 12_000 })).toBeInTheDocument();
    expect(r.router.state.location.search).toHaveProperty('computer');
    expect(shown()).toBe(A.id);
    // A quiet way on, not the page's main action.
    expect(document.querySelector('[data-action-id="linked-computer-stay"]')).toHaveAttribute('data-variant', 'secondary');
  }, 40_000);

  it('the link\'s computer is in another realm than the one shown: said, and the top bar keeps its computer', async () => {
    const here = 'a'.repeat(24);
    const rule = list([{ ...A, realm_ids: [here] }, { ...B, realm_ids: ['b'.repeat(24)] }]);
    await renderPage(page, { realm: here, rules: [rule], path: `${path}?computer=${encodeURIComponent(computerSel(B))}` });
    expect(await screen.findByText(strings['lc.none.title'], undefined, { timeout: 12_000 })).toBeInTheDocument();
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('a link of now to a computer deleted since the list was read: said, never opened from the old list', async () => {
    let rows: readonly unknown[] = [A, B];
    const rule = reply(containersRoute, () => answers.ok({ data: { computers: [...rows], pagination: { totalPages: 1 } } }), { when: (q) => q.query.include_expired !== 'true' });
    const r = await open('ghost.0123456789ab', rule);
    await userEvent.click(await screen.findByRole('button', { name: strings['lc.none.go'] }, { timeout: 12_000 }));
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('computer'));
    // B goes, elsewhere. This tab still has the list with B, no longer fresh.
    rows = [A];
    await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
    await act(async () => { await r.router.navigate({ href: `${path}?computer=${encodeURIComponent(computerSel(B))}` } as never); });
    expect(await screen.findByText(strings['lc.none.title'], undefined, { timeout: 12_000 })).toBeInTheDocument();
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('a link of now to a computer deleted since, while a later page is still being read: never taken from the rows shown before', async () => {
    let grown = false, release = () => {};
    const gate = new Promise<void>((done) => { release = done; });
    const rule = reply(containersRoute, async (q) => {
      const second = Number(q.query.page ?? 1) === 2;
      if (second) await gate;
      return answers.ok({ data: { computers: second ? [] : grown ? [A, OTHER] : [A, B], pagination: { totalPages: grown ? 2 : 1 } } });
    }, { when: (q) => q.query.include_expired !== 'true' });
    const r = await open('ghost.0123456789ab', rule);
    await userEvent.click(await screen.findByRole('button', { name: strings['lc.none.go'] }, { timeout: 12_000 }));
    grown = true;
    await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
    await act(async () => { await r.router.navigate({ href: `${path}?computer=${encodeURIComponent(computerSel(B))}` } as never); });
    await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
    expect(shown()).toBe(A.id);
    await act(async () => { release(); await gate; });
    expect(await screen.findByText(strings['lc.none.title'], undefined, { timeout: 12_000 })).toBeInTheDocument();
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('a link of now while the list cannot be read again: the page says so, and takes no computer from the old list', async () => {
    let down = false;
    const rule = reply(containersRoute, () => (down ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: { computers: [A, B], pagination: { totalPages: 1 } } })), { when: (q) => q.query.include_expired !== 'true' });
    const r = await open('ghost.0123456789ab', rule);
    await userEvent.click(await screen.findByRole('button', { name: strings['lc.none.go'] }, { timeout: 12_000 }));
    down = true;
    await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
    await act(async () => { await r.router.navigate({ href: `${path}?computer=${encodeURIComponent(computerSel(B))}` } as never); });
    expect(await screen.findByText(strings['top.computerNotLoaded'], undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('a link to the computer already shown, deleted since the list was read: said, never a third computer without a word', async () => {
    let rows: readonly unknown[] = [A, B, OTHER];
    const rule = reply(containersRoute, () => answers.ok({ data: { computers: [...rows], pagination: { totalPages: 1 } } }), { when: (q) => q.query.include_expired !== 'true' });
    const r = await open(computerSel(B), rule);
    await took(r, B);
    expect(shown()).toBe(B.id);
    rows = [A, OTHER];
    await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
    await act(async () => { await r.router.navigate({ href: `${path}?computer=${encodeURIComponent(computerSel(B))}` } as never); });
    expect(await screen.findByText(strings['lc.none.title'], undefined, { timeout: 12_000 })).toBeInTheDocument();
  }, 40_000);

  it('a link to the computer already shown: the page opens and the link is taken', async () => {
    const r = await open(computerSel(A), list([A, B]));
    await took(r, A);
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('offline with a list from before: no computer is taken from it', async () => {
    const r = await open('ghost.0123456789ab', list([A, B]));
    await screen.findByRole('button', { name: strings['lc.none.go'] }, { timeout: 12_000 });
    await act(async () => { await queryClient.invalidateQueries({ refetchType: 'none' }); });
    onlineManager.setOnline(false);
    try {
      await act(async () => { await r.router.navigate({ href: `${path}?computer=${encodeURIComponent(computerSel(B))}` } as never); });
      await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
      expect(r.router.state.location.search).toHaveProperty('computer');
      expect(shown()).toBe(A.id);
    } finally {
      act(() => { onlineManager.setOnline(true); });
    }
  }, 40_000);
});

// Not Scripts: a handle in its address is its own Computer filter (pages/scripts/filter.computer.test.tsx), and no link to it was written with one.
describe.each([['Logs', logs, '/logs'], ['SSH key', keys, '/keys/ssh']] as const)('%s: an older link that names its computer', (_name, page, path) => {
  const open = (computer: string, rule: FixtureRule) => renderPage(page, { realm: 'all', rules: [rule], path: `${path}?computer=${encodeURIComponent(computer)}` });

  it('to B while the top bar shows A: B is shown', async () => {
    const r = await open(old, list([A, B]));
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('computer'), { timeout: 12_000 });
    expect(shown()).toBe(B.id);
  }, 40_000);

  it('two computers fit it: both are shown and the top bar keeps its computer', async () => {
    await open(old, list([A, B, TWIN]));
    expect(await screen.findByRole('heading', { name: strings['lc.pick.title'] }, { timeout: 12_000 })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: B.name })).toHaveLength(2);
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('the second match is on a later page: both are shown', async () => {
    await open(old, list([A, B], [TWIN]));
    expect(await screen.findByRole('heading', { name: strings['lc.pick.title'] }, { timeout: 12_000 })).toBeInTheDocument();
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('a computer picked in the top bar while the link is still being read stays, and the link no longer counts', async () => {
    let release = () => {};
    const gate = new Promise<void>((done) => { release = done; });
    const rule = reply(containersRoute, async (q) => {
      const second = Number(q.query.page ?? 1) === 2;
      if (second) await gate;
      return answers.ok({ data: { computers: second ? [] : [A, B, OTHER], pagination: { totalPages: 2 } } });
    }, { when: (q) => q.query.include_expired !== 'true' });
    const r = await open(old, rule);
    expect(r.router.state.location.search).toHaveProperty('computer');
    act(() => void chooseComputer(OTHER));
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('computer'), { timeout: 12_000 });
    await act(async () => { release(); await gate; });
    expect(shown()).toBe(OTHER.id);
  }, 40_000);

  it('a later page cannot be read: the one match is offered, never taken', async () => {
    await open(old, list([A, B], [OTHER], true));
    expect(await screen.findByText(strings['lc.pick.partial'], undefined, { timeout: 12_000 })).toBeInTheDocument();
    expect(shown()).toBe(A.id);
  }, 40_000);
});
