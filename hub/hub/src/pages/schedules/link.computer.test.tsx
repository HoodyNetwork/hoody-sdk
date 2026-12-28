// A Schedules link names its computer (Scripts writes it, people copy it). Run, Pause and Delete act on the computer the page
// shows, so the page shows the link's computer before anything can be pressed. Before, the parameter was not read at all: the
// link opened the top bar's computer, and a Delete pressed there went to it.
//
// | # | Case | Must |
// |---|---|---|
// | 1 | the link names B, the top bar shows A | Delete goes to B, never to A; the parameter leaves the address |
// | 2 | two computers fit an older link | both shown, nothing to press; the one picked is the one shown |
// | 3 | the link's computer is not in the list | said; the schedules of A come only after the person asks for them |
import { answers, chooseComputer, computerSel, containersRoute, CoreQueryProvider, fixtureWorld, reply, useCurrentComputer } from '@core';
import { act, renderHook, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- the shell's own words, to find its state, not page code
import shellStrings from '@shell/strings.en.json';
import type * as Data from './data';
import defaultFixtures from './fixtures';
import { links } from './links';
import type { RawSchedules } from './logic';
import { opsStore } from './parts/ops';
import page from './page';
import strings from './strings.en.json';

const raw = (defaultFixtures.states.many.schedules as { data: RawSchedules }).data;
const w = vi.hoisted(() => ({ sent: [] as { act: string; to: string }[] }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    // Every computer has the same rows: only where a press goes tells them apart.
    useSchedules: () => ({ data: raw, isPending: false, error: null, refetch: async () => ({ data: raw }) }),
    useAct: () => {
      const to = real.useComputerKey();
      return async (a: { act: string }) => { w.sent.push({ act: a.act, to }); return { outcome: 'done' }; };
    },
  };
});

const [A, B] = fixtureWorld.computers as unknown as [typeof fixtureWorld.current, typeof fixtureWorld.current];
const TWIN = { ...A, id: 'd0a7150000000000000100a1' };
const old = (c: { id: string; name: string }) => `${c.name}.${c.id.slice(-4)}`;
const rows = (list: readonly unknown[]) => [reply(containersRoute, answers.ok({ data: { computers: [...list], pagination: { totalPages: 1 } } }))];
const shown = () => renderHook(() => useCurrentComputer()?.container.id, { wrapper: CoreQueryProvider }).result;
const ROW = 'sel=cron%3Auser%2Fa3';

async function open(computer: string, list: readonly unknown[]) {
  const r = await renderPage(page, { realm: 'all', rules: rows(list), path: `/schedules?computer=${encodeURIComponent(computer)}&${ROW}` });
  return r;
}
async function pressDelete() {
  await userEvent.click((await screen.findAllByRole('button', { name: /More actions/ }))[0] as HTMLElement);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['action.delete']) }));
  await screen.findByText('Delete sync-photos?');
  await userEvent.click(screen.getAllByRole('button', { name: strings['action.delete'] }).at(-1) as HTMLElement);
  await waitFor(() => expect(w.sent).toHaveLength(1));
}

beforeEach(() => { w.sent.length = 0; opsStore.reset(); act(() => void chooseComputer(A)); });
afterEach(() => { act(() => void chooseComputer(A)); });

describe('schedules: a link that names its computer', () => {
  it.each([['an older link', old(B)], ['a link of now', computerSel(B)]])('%s to B while the top bar shows A: Delete goes to B', async (_what, computer) => {
    const r = await open(computer, [A, B]);
    await pressDelete();
    expect(w.sent.map((x) => x.to)).toEqual([B.id]);
    expect(r.router.state.location.search).not.toHaveProperty('computer');
  }, 30000);

  it('New schedule for B while the top bar shows A (AI, "Do it every day"): the form opens, and on B', async () => {
    const at = shown();
    const r = await renderPage(page, { realm: 'all', rules: rows([A, B]), path: links.createOn(computerSel(B)) });
    expect(await screen.findByText(strings['nw.ai.what'])).toBeInTheDocument();
    await waitFor(() => expect(at.current).toBe(B.id));
    expect(r.router.state.location.search).toEqual({ edit: 'new' });
  }, 30000);

  it('two computers fit an older link: both are shown, nothing can be pressed, and the picked one is shown', async () => {
    const r = await open(old(A), [A, TWIN]);
    expect(await screen.findByRole('heading', { name: shellStrings['lc.pick.title'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More actions/ })).toBeNull();
    const links = screen.getAllByRole('link', { name: A.name });
    expect(links).toHaveLength(2);
    // Two of one name are told apart by the end of the id, never the whole one.
    expect(screen.getByText(new RegExp(TWIN.id.slice(-12)))).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(TWIN.id);
    await userEvent.click(links.find((l) => decodeURIComponent(l.getAttribute('href') ?? '').includes(TWIN.id.slice(-12)))!);
    // Drawn once, before waitFor: a hook drawn inside it changes the document and makes waitFor look again at once, without end.
    const now = shown();
    await waitFor(() => expect(now.current).toBe(TWIN.id));
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('computer'));
    expect(r.router.state.location.search).toMatchObject({ sel: 'cron:user/a3' });
  }, 30000);

  it('the computer is not in the list: said, and the shown computer\'s schedules only once asked for', async () => {
    await open('ghost.0123456789ab', [A, B]);
    expect(await screen.findByText(shellStrings['lc.none.title'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More actions/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: shellStrings['lc.none.go'] }));
    expect((await screen.findAllByRole('button', { name: /More actions/ })).length).toBeGreaterThan(0);
    expect(shown().current).toBe(A.id);
  }, 30000);
});
