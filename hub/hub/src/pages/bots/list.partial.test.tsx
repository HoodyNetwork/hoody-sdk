// A computer whose list leaves Bots out (more than it gives, or paused ones, which it only counts): an open Bot that is not among
// the rows but answers itself is shown, never "This Bot isn't here any more".
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import type { BotRow, Computer } from './data';
import page from './page';
import S from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const W = vi.hoisted(() => ({ atlas: {} as Partial<Computer> }));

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
          if (key === 'bots') return { ...q, data: (q.data as unknown as BotRow[]).filter((r) => r.key !== CHIEF) } as unknown as typeof q;
          if (key === 'computers') return { ...q, data: (q.data as unknown as Computer[]).map((c) => (c.id === 'c-atlas' ? { ...c, ...W.atlas } : c)) } as unknown as typeof q;
          return q;
        },
      };
    },
  };
});

beforeAll(async () => { await import('./view'); }, 180_000);
beforeEach(() => { W.atlas = {}; });

const open = () => renderPage(page, { state: 'idle', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });

describe('a Bot that answers itself and has no row', () => {
  it('control: the whole list was read without it: gone', async () => {
    await open();
    await waitFor(() => expect(screen.queryByText(S['bot.gone'])).toBeInTheDocument());
  });

  it('control: the list failed: its page', async () => {
    W.atlas = { listState: 'failed' };
    await open();
    await waitFor(() => expect(screen.queryByRole('tab', { name: new RegExp(`^${S['tab.activity']}`) })).toBeInTheDocument());
  });

  it.each([
    ['the list has more Bots than it gave', { hasMore: true }],
    ['the computer counts a paused Bot, which its list never names', { suspended: 1 }],
  ] as [string, Partial<Computer>][])('%s: its page, never gone', async (_, atlas) => {
    W.atlas = atlas;
    await open();
    await waitFor(() => expect(screen.queryByRole('tab', { name: new RegExp(`^${S['tab.activity']}`) })).toBeInTheDocument());
    expect(screen.queryByText(S['bot.gone'])).toBeNull();
  });
});
