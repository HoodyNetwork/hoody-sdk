// "Open chat" on a loop opens the chat that loop runs in: its own session, in its own realm, on the computer whose schedules are
// shown. Where the loop does not name its chat for certain (an older agent's row has no realm), or this load has no AI page, the
// action says what it really opens: the Bots of this computer. With neither there is no action.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import page from './page';
import { rowEntries, type Handlers } from './parts/RowActions';
import { chatIn, loopIn, type SchedRow } from './logic';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;

/** The menu of the open loop "Watch the build", opened by its address. */
async function menuOf(state: string) {
  const { router } = await renderPage(page, { path: '/schedules?sel=loop%3Asess_01%2Floop_1a2b3c4d', state });
  await screen.findAllByText('Watch the build');
  await userEvent.click((await screen.findAllByRole('button', { name: 'More actions' })).at(-1)!);
  return { router, menu: within(await screen.findByRole('menu')) };
}

describe('Open chat on a loop', () => {
  it('opens the chat the loop runs in', async () => {
    const { router, menu } = await menuOf('loop-chat');
    expect(menu.queryByRole('menuitem', { name: strings['action.bots'] })).toBeNull();
    await userEvent.click(menu.getByRole('menuitem', { name: strings['action.chat'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/c/sess_01'));
    expect(router.state.location.search).toMatchObject({ computer: `atlas.${atlas.id.slice(-4)}`, realm: REALM, idend: atlas.id.slice(-12) });
  }, 30000);

  it('a loop that does not say where its chat is: the action says "Open Bots", which is what it opens', async () => {
    const { router, menu } = await menuOf('many');
    expect(menu.queryByRole('menuitem', { name: strings['action.chat'] })).toBeNull();
    await userEvent.click(menu.getByRole('menuitem', { name: strings['action.bots'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots'));
    expect((router.state.location.search as Record<string, unknown>).computer).toBe(atlas.id);
  }, 30000);
});

describe('A press on a loop', () => {
  const press = async (state: string) => {
    const { router } = await renderPage(page, { path: '/schedules?view=all&kind=loops', state });
    await userEvent.click((await screen.findAllByText('Watch the build'))[0]!);
    return router;
  };
  it('opens its own page, by its realm, chat and id', async () => {
    const router = await press('loop-chat');
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/auto/loops'));
    expect((router.state.location.search as Record<string, unknown>).sel).toBe(`atlas.${atlas.id.slice(-12)}~${REALM}/sess_01/loop_1a2b3c4d`);
  }, 30000);

  it('that names no realm opens here, with what this page can do', async () => {
    const router = await press('many');
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).sel).toBe('loop:sess_01/loop_1a2b3c4d'));
    expect(router.state.location.pathname).toBe('/schedules');
  }, 30000);

  it('has an address only where its chat has one, and a name of its own', () => {
    const at = { id: atlas.id, name: 'atlas' };
    const row = (ref: SchedRow['ref'], src: SchedRow['src'] = 'loop') => ({ src, ref });
    const to = new URL(loopIn(row({ sid: 's-1', realm: 'global', loop: 'loop_1' }), at), 'http://hub');
    expect(to.pathname).toBe('/ai/auto/loops');
    expect(to.searchParams.get('sel')).toBe(`atlas.${atlas.id.slice(-12)}~global/s-1/loop_1`);
    for (const ref of [{ sid: 's-1', loop: 'loop_1' }, { sid: 's-1', realm: REALM }, { sid: 's-1', realm: REALM, loop: '' }, { sid: 's-1', realm: REALM, loop: 'loop_1', computer: 'another' }]) expect(loopIn(row(ref), at), JSON.stringify(ref)).toBe('');
    expect(loopIn(row({ sid: 's-1', realm: REALM, loop: 'loop_1' }, 'cron'), at)).toBe('');
  });
});

describe('which way a loop offers', () => {
  const at = { id: atlas.id, name: 'atlas' };
  const loop = (ref: SchedRow['ref']): Pick<SchedRow, 'src' | 'ref'> => ({ src: 'loop', ref });
  it('its chat, only for a session in a realm on this very computer', () => {
    expect(chatIn(loop({ sid: 's-1', realm: REALM, computer: atlas.id }), at)).toMatch(/^\/ai\/c\/s-1\?/);
    expect(chatIn(loop({ sid: 's-1', realm: 'global' }), at)).toMatch(/realm=global/);
    for (const ref of [{ sid: 's-1' }, { realm: REALM }, { sid: '', realm: REALM }, { sid: 's/1', realm: REALM }, { sid: 's-1', realm: 'Personal' }, { sid: 's-1', realm: REALM, computer: 'another' }]) expect(chatIn(loop(ref), at), JSON.stringify(ref)).toBe('');
    expect(chatIn(loop({ sid: 's-1', realm: REALM }), null)).toBe('');
    expect(chatIn({ src: 'cron', ref: { sid: 's-1', realm: REALM } }, at)).toBe('');
  });

  it('one action at most: the chat before the Bots, and none without either', () => {
    const t = ((k: string) => k) as unknown as Parameters<typeof rowEntries>[0];
    const row = { src: 'loop', can: { open: true }, ref: {} } as unknown as SchedRow;
    const none: Handlers = { onRun: vi.fn(), onPause: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() };
    const ids = (h: Partial<Handlers>) => rowEntries(t, row, false, { ...none, ...h }).map((e) => (typeof e === 'string' ? e : e.id));
    expect(ids({ onChat: vi.fn(), onBots: vi.fn() })).toEqual(['chat']);
    expect(ids({ onBots: vi.fn() })).toEqual(['bots']);
    expect(ids({})).toEqual([]);
  });
});
