// "Open chat" on a loop opens the chat that loop runs in: its own session, in its own realm, on the computer whose schedules are
// shown. Where the loop does not name its chat for certain (an older agent's row has no realm), or this load has no AI page, the
// action says what it really opens: the Bots of this computer. With neither there is no action.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import page from './page';
import { rowEntries, type Handlers } from './parts/RowActions';
import { chatIn, type SchedRow } from './logic';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;

/** The menu of the loop "Watch the build", opened in the list or in the open schedule. */
async function menuOf(state: string) {
  const { router } = await renderPage(page, { path: '/schedules', state });
  await userEvent.click((await screen.findAllByText('Watch the build'))[0]!);
  await waitFor(() => expect((router.state.location.search as Record<string, unknown>).sel).toBeDefined());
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
