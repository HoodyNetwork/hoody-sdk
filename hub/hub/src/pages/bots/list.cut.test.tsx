// All Bots with more computers than the Hub's first page of them: it says that only the Bots on those are listed, and a list without a
// Bot is never "no Bots" then.
// drawn: the line depends on the shell's answer, the page's own reads and which view is open, all together
import { renderPage, screen, waitFor } from '@app/testing';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Fixtures from '@app/fixtures';
import type { BotRow, Computer } from './data';
import page from './page';
import S from './strings.en.json';

const W = vi.hoisted(() => ({ none: false }));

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
          if (pageId !== 'bots' || q.data === undefined || !W.none) return q;
          if (key === 'bots') return { ...q, data: (q.data as unknown as BotRow[]).slice(0, 0) } as unknown as typeof q;
          // Every computer answered and runs, so nothing but the rest of the list is open.
          if (key === 'computers') return { ...q, data: (q.data as unknown as Computer[]).filter((c) => c.state === 'running').map((c) => ({ ...c, listState: 'ok', hasMore: false, suspended: 0 })) } as unknown as typeof q;
          return q;
        },
      };
    },
  };
});

beforeAll(async () => { await import('./view'); }, 180_000);
beforeEach(() => { W.none = false; });

const open = (computersMore: boolean) => renderPage(page, { state: 'idle', path: '/bots?view=all', shell: { realms: [], realmId: 'all', computers: [], computersMore } });

describe('All Bots and the computers after the first page', () => {
  it('says that only the Bots on the first ones are listed', async () => {
    await open(true);
    expect(await screen.findByText(S['notice.cut'])).toBeInTheDocument();
  });

  it('says nothing of it when every computer was read', async () => {
    await open(false);
    expect((await screen.findAllByText('Chief')).length).toBeGreaterThan(0);
    expect(screen.queryByText(S['notice.cut'])).toBeNull();
  });

  it('is never "no Bots" while computers are left', async () => {
    W.none = true;
    await open(true);
    expect(await screen.findByText(S['list.incomplete'])).toBeInTheDocument();
    expect(screen.queryByText(S['empty.title'])).toBeNull();
    expect(screen.getByText(S['notice.cut'])).toBeInTheDocument();
  });

  it('control: without a Bot on any computer it is', async () => {
    W.none = true;
    await open(false);
    await waitFor(() => expect(screen.getByText(S['empty.title'])).toBeInTheDocument());
  });
});
