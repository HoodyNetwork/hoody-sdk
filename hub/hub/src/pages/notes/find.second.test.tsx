// A find in a second notebook, also of a computer past the ones the page lists: its text is read in the Hub, for Notes in a browser cannot
// open it. The top search says what was not searched among its first rows, and a Bot gets the question once.
// drawn: what stands in the note's place, and where a press leads, show only in the drawn page.
import { useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';
import type { Hit } from './find';
// eslint-disable-next-line hub/page-boundaries -- a type only: the shape in which the top search takes a page's finds (found.ts gives it)
import type { PageFound } from '../../shell/bar/find/find.pure';
import type * as Links from '../bots/links';
import page from './page';
import { useFound } from './found';
import strings from './strings.en.json';
import type { Computer } from './types';

const THERE = 'eeeeeeeeeeeeeeeeeeeeeeee', TEAM = 'dddddddddddddddddddddddd', NOTE = 'cccccccccccccccccccccccc';
const st = vi.hoisted(() => ({ still: [] as boolean[], type: 'page', noList: false, read: [] as string[], lost: false, entry: false, usual: '', hits: [] as string[], asked: [] as string[], left: vi.fn((_: { botKey: string; words: string }) => Promise.resolve('sends')), bots: [] as unknown[] }));
vi.mock('./data', async (orig) => {
  const m = await orig<typeof Data>();
  return {
    ...m,
    useApi: () => {
      const api = m.useApi();
      return useMemo(() => ({
        ...api,
        find: async (c: Computer) => {
          st.asked.push(c.name);
          const hit: Hit = { id: `${c.id}~${NOTE}`, computerId: c.id, computer: c.name, nodeId: NOTE, notebookId: TEAM, userId: THERE, title: 'Team restore', place: 'Work', notebook: 'Team', line: null, comment: false, at: 1 };
          if (st.entry && st.hits.includes(c.name)) {
            const l = await api.load(c);
            const me = l?.state === 'ok' ? l.me! : { notebookId: '', userId: '' };
            st.usual = me.notebookId;
            return { state: 'ok' as const, hits: [{ ...hit, title: 'Restore the login', place: 'Work / Bugs', notebookId: me.notebookId, userId: me.userId, notebook: undefined, entry: true as const }] as unknown as Hit[], more: false, partial: false };
          }
          return { state: 'ok' as const, hits: st.hits.includes(c.name) ? [hit] : [], more: false, partial: false };
        },
        load: (c: Computer, purpose?: 'create') => (st.noList && c.name === 'atlas' ? Promise.resolve({ state: 'failed' as const, error: { kind: 'unavailable', status: 503 } } as never) : api.load(c, purpose)),
        text: async (_c: Computer, nb: string, id: string) => {
          st.read.push(`${nb} ${id}`);
          return st.lost ? { ok: false as const, err: { kind: 'unavailable', status: 503 } } : { ok: true as const, text: 'The whole text of the team note.' };
        },
        present: async (_c: Computer, nb: string) => (nb === TEAM || nb === st.usual || st.type === 'record' ? { ok: true as const, body: { id: NOTE, type: st.type } } : { ok: false as const, err: { kind: 'not_found', status: 404, code: 'not_found', data: { code: 'not_found', message: 'no' } } }),
      }), [api]);
    },
  };
});
vi.mock('./parts/answerBots', () => ({ useAnswerBots: () => st.bots }));
vi.mock('../bots/links', async (orig) => ({ ...(await orig<typeof Links>()), leaveForBot: (o: Parameters<typeof st.left>[0], still: () => boolean) => { st.still.push(still()); return (st.left as (...x: unknown[]) => unknown)(o, still); } }));
vi.mock('@kit', async (real) => ({ ...(await real<object>()), askOn: () => true }));

const WAIT = { timeout: 8000 };
// For what must not happen: the clock runs by itself, and `later` takes it past everything the page still has under way.
const clock = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
let menu: HTMLElement;
beforeEach(() => {
  // eslint-disable-next-line no-restricted-globals -- each test starts without what the one before it kept
  localStorage.clear();
  Object.assign(st, { hits: [], asked: [], bots: [], entry: false, usual: '', read: [], still: [], lost: false, noList: false, type: 'page' });
  st.left.mockClear();
  menu = document.createElement('div');
  menu.innerHTML = '<div data-menu-head="notes"></div><div data-menu-below="notes"></div>';
  document.body.append(menu);
});
afterEach(() => { cleanup(); vi.useRealTimers(); menu.remove(); });

describe('a find in a second notebook', () => {
  it('is read in the Hub, also on a computer the page does not list', async () => {
    const { fixtureWorld } = await import('@core');
    const known = new Set(fixtureWorld.computers.map((c) => c.name));
    await renderPage(page, { state: 'nine', path: '/notes?find=team' });
    await waitFor(() => expect(st.asked.some((n) => !known.has(n))).toBe(true), WAIT);
    st.hits = st.asked.filter((n) => !known.has(n));
    const input = within(menu).getByRole('searchbox', { name: strings['find.field'] });
    await userEvent.clear(input);
    await userEvent.type(input, 'restore');
    await userEvent.click(await within(menu).findByRole('button', { name: /^Team restore/ }, WAIT));
    expect(await screen.findByText('The whole text of the team note.', undefined, WAIT)).toBeInTheDocument();
    expect(st.read).toEqual([`${TEAM} ${NOTE}`]);
    // Notes in a browser would open its usual notebook's first page for any address into this one: no frame, and no way there.
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.queryByRole('button', { name: strings['action.openNoteTab'] })).toBeNull();
    expect(screen.getByText(strings['read.why'])).toBeInTheDocument();
  });

  it('is read here also while the usual notebook of its computer gives no list', async () => {
    Object.assign(st, { hits: ['atlas'], noList: true });
    await renderPage(page, { state: 'default', path: '/notes?find=restore' });
    await userEvent.click(await within(menu).findByRole('button', { name: /^Team restore/ }, WAIT));
    expect(await screen.findByText('The whole text of the team note.', undefined, WAIT)).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('a text that cannot be read says so and is read again on Try again', async () => {
    Object.assign(st, { hits: ['atlas'], lost: true });
    await renderPage(page, { state: 'default', path: '/notes?find=restore' });
    await userEvent.click(await within(menu).findByRole('button', { name: /^Team restore/ }, WAIT));
    const again = await screen.findByRole('button', { name: /try again/i }, WAIT);
    st.lost = false;
    await userEvent.click(again);
    expect(await screen.findByText('The whole text of the team note.', undefined, WAIT)).toBeInTheDocument();
  });
});

describe('an entry of a table', () => {
  it('opens under its own name, with its table beside it in the finds, and is not moved or deleted as a note', async () => {
    Object.assign(st, { hits: ['atlas'], entry: true });
    await renderPage(page, { state: 'default', path: '/notes?find=restore' });
    const row = await within(menu).findByRole('button', { name: /^Restore the login/ }, WAIT);
    expect(row).toHaveTextContent('atlas / Work / Bugs');
    await userEvent.click(row);
    expect(await screen.findByRole('heading', { name: 'Restore the login' }, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('iframe')?.getAttribute('src') ?? '').toContain(NOTE), WAIT);
    await userEvent.click(screen.getAllByRole('button', { name: /more actions/i })[0]!);
    expect(await screen.findByRole('menuitem', { name: new RegExp(strings['action.copyLink']) }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: new RegExp(`^${strings['action.delete']}`) })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: new RegExp(strings['move.action']) })).toBeNull();
  });

  it('is known as one also when only its address opens it', async () => {
    const { fixtureWorld } = await import('@core');
    st.type = 'record';
    await renderPage(page, { state: 'default', path: `/notes?sel=${fixtureWorld.computers.find((c) => c.name === 'atlas')!.id}~${NOTE}` });
    await waitFor(() => expect(document.querySelector('iframe')?.getAttribute('src') ?? '').toContain(NOTE), WAIT);
    await userEvent.click(screen.getAllByRole('button', { name: /more actions/i })[0]!);
    expect(await screen.findByRole('menuitem', { name: new RegExp(strings['action.copyLink']) }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: new RegExp(`^${strings['action.delete']}`) })).toBeNull();
  });

  it('never stands in the window that deletes a note, also when the address asks for it', async () => {
    const { fixtureWorld } = await import('@core');
    st.type = 'record';
    const { router } = await renderPage(page, { state: 'default', path: `/notes?sel=${fixtureWorld.computers.find((c) => c.name === 'atlas')!.id}~${NOTE}&win=delete-note` });
    await waitFor(() => expect(router.state.location.searchStr).not.toContain('win='), WAIT);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('open behind it, it does not close the window that deletes another note', async () => {
    const { fixtureWorld } = await import('@core');
    st.type = 'record';
    clock();
    await renderPage(page, { state: 'default', path: `/notes?sel=${fixtureWorld.computers.find((c) => c.name === 'atlas')!.id}~${NOTE}` });
    await waitFor(() => expect(document.querySelector('iframe')?.getAttribute('src') ?? '').toContain(NOTE), WAIT);
    // The menu starts with folders, folded but for the open note's: by time, every note has its row.
    await userEvent.click(await within(menu).findByRole('radio', { name: strings['list.last'] }, WAIT));
    await userEvent.click((await within(menu).findAllByRole('button', { name: strings['list.more'].replace('{{note}}', 'Weekly plan') }, WAIT))[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['action.delete']}`) }, WAIT));
    expect(await screen.findByRole('alertdialog', { name: strings['delete.title'] }, WAIT)).toBeInTheDocument();
    await later(2000);
    expect(screen.getByRole('alertdialog', { name: strings['delete.title'] })).toBeInTheDocument();
  });
});

describe('a Bot answers', () => {
  it('gets nothing when the words were taken away while its part loads', async () => {
    const { leaveForBot } = await vi.importActual<typeof Links>('../bots/links');
    const asked = { account: 'a', botKey: 'k~global~nobody', uid: 'u9', asks: false, words: 'hello' };
    expect(await leaveForBot(asked, () => false)).toBeNull();
    // Nothing was left the first time: these are taken as the first ones.
    expect(await leaveForBot(asked)).toBe('sends');
  });

  it('gets the words with the notes once, and its chat opens', async () => {
    st.hits = ['atlas'];
    st.bots = [{ key: 'k~global~mira', uid: 'u1', name: 'Mira', computer: 'x', asks: false }, { key: 'k~global~chief', uid: 'u2', name: 'Chief', computer: 'x', asks: true }];
    const { router } = await renderPage(page, { state: 'default', path: '/notes?find=restore' });
    await userEvent.click(await within(menu).findByRole('button', { name: new RegExp(strings['find.whoTitle']) }, WAIT));
    await userEvent.click(await screen.findByRole('option', { name: /Mira/ }, WAIT));
    await userEvent.click(within(menu).getByRole('button', { name: new RegExp(`^${strings['find.ask']}`) }));
    await waitFor(() => expect(st.left).toHaveBeenCalledTimes(1), WAIT);
    const sent = st.left.mock.calls[0]![0];
    expect(sent.botKey).toBe('k~global~mira');
    expect(sent.words).toContain('Team restore (on atlas, in Team / Work)');
    expect(sent.words).not.toContain('link: ');
    expect(Array.from(sent.words).length).toBeLessThanOrEqual(4000);
    // It may be left at that moment, and no longer once the page is another one.
    expect(st.still).toEqual([true]);
    await waitFor(() => expect((st.left.mock.calls[0] as unknown as [unknown, () => boolean])[1]()).toBe(false), WAIT);
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots'), WAIT);
  });
});

describe('the top search', () => {
  const found = async (q: string): Promise<() => readonly PageFound[]> => {
    let rows: readonly PageFound[] = [];
    const Reader = () => { rows = useFound(q) ?? []; return null; };
    await renderPage({ ...page, load: () => Promise.resolve({ default: Reader }) } as typeof page, { state: 'default' });
    return () => rows;
  };

  it('looks for one letter in the titles, and quotes alone find nothing', async () => {
    clock();
    const all = await found('');
    await waitFor(() => expect(all().length).toBeGreaterThan(3), WAIT);
    const many = all().length;
    cleanup();
    const one = await found('w');
    await waitFor(() => expect(one().length).toBeGreaterThan(0), WAIT);
    await later(2000);
    expect(one().length).toBeLessThan(many);
    expect(one().every((r) => r.name.toLowerCase().includes('w'))).toBe(true);
    cleanup();
    const none = await found('""');
    await later(3000);
    expect(none()).toEqual([]);
  });

  it('opens an entry of a table from the finds of the page, which know what it is', async () => {
    Object.assign(st, { hits: ['atlas'], entry: true });
    const rows = await found('restore');
    await waitFor(() => expect(rows().find((r) => r.name === 'Restore the login')?.to).toBe('/notes?find=restore'), WAIT);
  });

  it('says what was not searched among its first rows, however many notes it finds', async () => {
    st.hits = ['atlas', 'borealis', 'granite', 'harbor'];
    // The reader alone, on the page's sample data, asked as the search window asks it.
    let rows: readonly PageFound[] = [];
    const Reader = () => { rows = useFound('restore') ?? []; return null; };
    await renderPage({ ...page, load: () => Promise.resolve({ default: Reader }) } as typeof page, { state: 'default' });
    await waitFor(() => expect(rows.length).toBeGreaterThan(3), WAIT);
    const at = rows.findIndex((r) => r.id === 'find');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(3);
    expect(rows[at]!.line).toMatch(/^Not searched, or not fully: /);
    expect(rows[at]!.to).toBe('/notes?find=restore');
    // A find in a second notebook opens from the page's finds.
    expect(rows[0]!.to).toBe('/notes?find=restore');
  });
});
