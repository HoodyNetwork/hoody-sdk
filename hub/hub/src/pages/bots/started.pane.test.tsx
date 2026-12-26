// Vitest: the open page of a Bot that has no row in the list. A computer that has just started answers for the Bot before its list
// of Bots is read, and a list can fail for as long as it likes while the Bot itself answers: the Bot's page is then shown without its
// row. "This Bot isn't here any more" is said only when the list was read and has no such Bot. The fixture source is wrapped so a
// test takes the row away and sets what is known of the computer and of the Bot.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import type { BotRow, Computer } from './data';
import page from './page';
import S from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
/** `view`: the Bot's own read answers, failed after an answer (`held`), or never answered (`none`). */
const W = vi.hoisted(() => ({ row: true, atlas: {} as Partial<Computer>, view: 'ok' as 'ok' | 'held' | 'none' }));

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const q = real.useQuery<T>(key);
          if (pageId !== 'bots' || q.data === undefined) return q;
          if (key === 'bots' && !W.row) return { ...q, data: (q.data as unknown as BotRow[]).filter((r) => r.key !== CHIEF) } as unknown as typeof q;
          if (key === 'computers') return { ...q, data: (q.data as unknown as Computer[]).map((c) => (c.id === 'c-atlas' ? { ...c, ...W.atlas } : c)) } as unknown as typeof q;
          if (key === 'view' && W.view !== 'ok') return { ...q, ...(W.view === 'none' ? { data: undefined } : {}), isError: true, error: new fx.FixtureError('server'), status: 'error' } as typeof q;
          return q;
        },
      };
    },
  };
});

beforeAll(async () => {
  await import('./view');
}, 30000);

beforeEach(() => {
  W.row = true;
  W.atlas = {};
  W.view = 'ok';
});

const open = () => renderPage(page, { state: 'idle', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
const gone = () => screen.queryByText(S['bot.gone']);
const messages = () => screen.queryByRole('tab', { name: new RegExp(`^${S['tab.activity']}`) });
const box = () => screen.getByRole('textbox', { name: S['say.label'] });

describe('a Bot with no row that answers itself', () => {
  it.each([
    ['its computer is still said to start', { state: 'starting' }],
    ['its computer is still said to be stopped', { state: 'stopped' }],
    ['the list of its computer cannot be read', { listState: 'failed' }],
    ['the list of its computer is being read for the first time', { reading: true }],
  ] as [string, Partial<Computer>][])('%s: its page is shown, and stays through every further read', async (_, atlas) => {
    W.row = false;
    W.atlas = atlas;
    const r = await open();
    await waitFor(() => expect(messages()).toBeInTheDocument());
    await userEvent.type(box(), 'Hello');
    // The very same box to the end: a page drawn anew would keep the words, but lose an attached file and an open form.
    const written = box();
    // The same again and again, then as after a start: the list is read, and that read fails.
    for (const next of [atlas, atlas, { reading: true }, { listState: 'failed' }] as Partial<Computer>[]) {
      W.atlas = next;
      await act(async () => { await r.queryClient.invalidateQueries(); });
      expect(messages()).toBeInTheDocument();
      expect(gone()).toBeNull();
    }
    // The row comes: the same page, with what was being written.
    W.row = true;
    W.atlas = {};
    await act(async () => { await r.queryClient.invalidateQueries(); });
    expect(box()).toBe(written);
    expect(box()).toHaveValue('Hello');
  });

  it('the list was read and does not have it: gone', async () => {
    W.row = false;
    await open();
    await waitFor(() => expect(gone()).toBeInTheDocument());
  });
});

describe('a Bot with no row whose own read fails too', () => {
  it.each([
    ['it never answered: the reason, with Try again', 'none', 'bot.loadError'],
    ['it answered before: the page as last read, which says so', 'held', 'bot.stale'],
  ] as const)('%s', async (_, view, says) => {
    W.row = false;
    W.atlas = { listState: 'failed' };
    W.view = view;
    await open();
    // Drawn once and said once to a screen reader, where the page has a notice for it.
    await waitFor(() => expect(screen.getAllByText(S[says]).length).toBeGreaterThan(0));
    expect(gone()).toBeNull();
  });
});
