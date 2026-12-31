// The Tunnels page in every fixture state: the program gate, the grouped live rows, and
// the read failures that never read as "nothing connected".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { interpolate } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
// eslint-disable-next-line hub/page-boundaries -- only the words of the one entry "Logs" (logs/links.ts), not page code
import logs from '../logs/thing.strings.en.json';
import readStrings from '@kit/data/GroupNotes.strings.en.json';
import page from './page';
import { routes } from './routes';
import { linkWhoStrings as whoWords } from '../computers/fixtures.links';
import strings from './strings.en.json';

const tunnelReads = new Set([routes.tunnels.id, routes.sessions.id, routes.bindings.id, routes.health.id]);
/** Tunnel-program reads that went out (fetched, failed or in flight). */
function kitReads(qc: Awaited<ReturnType<typeof renderPage>>['queryClient']): string[] {
  return qc
    .getQueryCache()
    .findAll()
    .filter((q) => q.queryKey.some((k) => typeof k === 'string' && tunnelReads.has(k)))
    .filter((q) => q.state.dataUpdatedAt > 0 || q.state.errorUpdatedAt > 0 || q.state.fetchStatus !== 'idle')
    .map((q) => JSON.stringify(q.queryKey));
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 60)); });
const table = () => screen.findByRole('group', { name: strings.title });

describe('tunnels: the live view', () => {
  it('groups the rows by session, with the masked connection address and no raw id or stream cap', async () => {
    await renderPage(page);
    const tb = await table();
    expect(await within(tb).findByText('From 203.0.113.x')).toBeInTheDocument();
    expect(within(tb).getByText('From 192.0.2.x')).toBeInTheDocument();
    expect(within(tb).getAllByText(strings['reach.expose']).length).toBeGreaterThanOrEqual(2);
    // The full connection address never shows in the list.
    expect(tb.textContent).not.toContain('203.0.113.42');
    expect(tb.textContent).not.toMatch(/of 1024/);
  });

  it('keeps two PULL listeners on one port apart (session + bind id, never the port alone)', async () => {
    await renderPage(page);
    const tb = await table();
    expect(await within(tb).findByText('127.0.0.1:5432')).toBeInTheDocument();
    expect(within(tb).getByText('127.0.0.2:5432')).toBeInTheDocument();
    expect(within(tb).getByText('127.0.0.1:6379')).toBeInTheDocument();
  });

  it('puts a listener of no live session under Reconnecting or closing, and says nothing more about the orphan', async () => {
    await renderPage(page);
    const tb = await table();
    expect(await within(tb).findByText(strings['group.reconnecting'])).toBeInTheDocument();
    expect(screen.queryByText(/reconnecting and shares nothing/)).toBeNull();
  });

  it('opens a web address in the detail with its access line and links', async () => {
    const { router } = await renderPage(page);
    const tb = await table();
    await within(tb).findByText('127.0.0.1:5432');
    const row = within(tb).getAllByRole('listitem').find((r) => /\b3000\b/.test(r.textContent ?? '') && r.textContent?.includes(strings['reach.expose']));
    if (!row) throw new Error('no :3000 row');
    await userEvent.click(within(row).getByRole('button', { name: /^Port \d+/ }));
    await waitFor(() => expect(String((router.state.location.search as Record<string, unknown>).sel ?? '')).toContain('~1'));
    expect((await screen.findAllByText(whoWords.anyone)).length).toBeGreaterThan(0);
    // The web address comes first, then the session's facts; Copy address, Put on Board,
    // Logs, Make an alias, Copy session ID and Disconnect (danger) last live in the header's menu.
    // The open address is named as its row in the list is.
    const head = (await screen.findByRole('heading', { name: 'Port 3000' })).closest('header') as HTMLElement;
    const webHead = screen.getByRole('region', { name: strings['kind.expose'] });
    const sessionHead = screen.getByRole('heading', { name: strings['open.device'] });
    expect(webHead.compareDocumentPosition(sessionHead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['access.settings'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['note.title'] })).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(within(head).getByRole('button', { name: /more/i }));
    const items = (await screen.findAllByRole('menuitem')).map((m) => m.textContent ?? '');
    expect(items[0]).toMatch(new RegExp(`^${strings['action.board']}`));
    expect(items[1]).toBe(logs.logs);
    expect(items[2]).toMatch(new RegExp(`^${strings['action.copy']}`));
    expect(items[3]).toMatch(new RegExp(`^${strings['action.alias']}`));
    expect(items[items.length - 1]).toMatch(new RegExp(`^${strings['disc.menu']}`));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menuitem')).toBeNull());
    // The connection address: masked, Show reveals it (an account session).
    expect(screen.getByText('203.0.113.x')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['from.show']) }));
    expect(await screen.findByText('203.0.113.42')).toBeInTheDocument();
  });

  it('a session that shares nothing says so', async () => {
    await renderPage(page, { state: 'nothing-shared' });
    expect(await screen.findByText(strings['kind.idle'])).toBeInTheDocument();
  });

  it('the orphan count shows when nothing else accounts for it', async () => {
    await renderPage(page, { state: 'orphans' });
    expect(await screen.findByText('2 sessions are reconnecting and share nothing right now.')).toBeInTheDocument();
  });
});

describe('tunnels: the program gate', () => {
  it('a stopped program sends no read to the tunnel program', async () => {
    const { queryClient } = await renderPage(page, { state: 'program-stopped' });
    expect(await screen.findByText(strings['ways.title'])).toBeInTheDocument();
    await settle();
    expect(kitReads(queryClient)).toEqual([]);
  });

  it('a computer without the program says so, and reads nothing from it', async () => {
    const { queryClient } = await renderPage(page, { state: 'not-installed' });
    expect(await screen.findByText(interpolate(strings['st.none'], { name: 'atlas' }), { exact: false })).toBeInTheDocument();
    await settle();
    expect(kitReads(queryClient)).toEqual([]);
  });

  it('a running program with nothing connected says so', async () => {
    await renderPage(page, { state: 'idle' });
    expect(await screen.findByText(strings['ways.title'])).toBeInTheDocument();
  });

  it('an overview that did not answer: cannot tell, never "not installed"', async () => {
    await renderPage(page, { state: 'daemon-error' });
    expect(await screen.findByText(strings['st.title.daemon'])).toBeInTheDocument();
    expect(screen.queryByText(interpolate(strings['st.none'], { name: 'atlas' }), { exact: false })).toBeNull();
    expect(screen.queryByText(strings['ways.title'])).toBeNull();
  });

  it('no computer shown: the shared none state, nothing read', async () => {
    const { queryClient } = await renderPage(page, { computer: false });
    expect(await screen.findByText(strings['st.title.noComputer'])).toBeInTheDocument();
    await settle();
    expect(kitReads(queryClient)).toEqual([]);
  });
});

describe('tunnels: read failures never render as empty', () => {
  for (const state of ['error', 'unreadable'] as const) {
    it(`${state}: Could not read, with Try again; never "nothing connected"`, async () => {
      await renderPage(page, { state });
      expect(await screen.findByText(interpolate(strings['st.title.failed'], { name: 'atlas' }))).toBeInTheDocument();
      expect(screen.getByRole('button', { name: strings['st.retry'] })).toBeInTheDocument();
      expect(screen.queryByText(strings['ways.title'])).toBeNull();
      expect(screen.queryByText(strings['st.title.idle'])).toBeNull();
    });
  }

  it('401: Not allowed, with the way to the access settings', async () => {
    await renderPage(page, { state: 'forbidden' });
    expect(await screen.findByText(strings['st.title.forbidden'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Details' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['st.openAccess'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['ways.title'])).toBeNull();
  });

  it('a failed refresh keeps the last rows, dimmed, "as of" their read', async () => {
    await renderPage(page, { state: 'stale' });
    const tb = await table();
    expect(await within(tb).findByText('127.0.0.2:5432')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(/^Showing what was read/)).toBeInTheDocument();
    expect(within(await table()).getByText('127.0.0.2:5432')).toBeInTheDocument();
    expect(screen.queryByText(strings['ways.title'])).toBeNull();
  });
});

describe('tunnels: a refresh that fails keeps the last complete read', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('one read failing while the others answer empty keeps the rows, never "nothing connected"', async () => {
    await renderPage(page, { state: 'partial' });
    const tb = await table();
    expect(await within(tb).findByText('127.0.0.2:5432')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(/^Showing what was read/)).toBeInTheDocument();
    expect(within(await table()).getByText('127.0.0.2:5432')).toBeInTheDocument();
    expect(screen.queryByText(strings['ways.title'])).toBeNull();
  });

  it('the three reads have no timer of their own (timers drift apart; one poll refetches them together)', async () => {
    const { queryClient } = await renderPage(page);
    await within(await table()).findByText('127.0.0.2:5432');
    const kit = queryClient.getQueryCache().findAll().filter((q) => q.queryKey.some((k) => typeof k === 'string' && (k === routes.tunnels.id || k === routes.sessions.id || k === routes.bindings.id)));
    expect(kit.length).toBe(3);
    for (const q of kit) for (const o of q.observers) expect(o.options.refetchInterval ?? false).toBe(false);
  });

  it('an automatic poll where one read fails after the others answered keeps the rows', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await renderPage(page, { state: 'drift' });
    const tb = await table();
    expect(await within(tb).findByText('127.0.0.2:5432')).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    expect(await screen.findByText(/^Showing what was read/)).toBeInTheDocument();
    expect(within(await table()).getByText('127.0.0.2:5432')).toBeInTheDocument();
    expect(screen.queryByText(strings['ways.title'])).toBeNull();
  });

  it('answers that do not parse keep the rows and say they are old', async () => {
    await renderPage(page, { state: 'malformed' });
    const tb = await table();
    expect(await within(tb).findByText('127.0.0.2:5432')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(/^Showing what was read/)).toBeInTheDocument();
    expect(within(await table()).getByText('127.0.0.2:5432')).toBeInTheDocument();
  });

  it('the open inspector says it is out of date too (the list is hidden beside it on a phone)', async () => {
    const { queryClient } = await renderPage(page, { state: 'stale', path: `/tunnels?sel=${encodeURIComponent('S-9b1d7e20-41c6-4f8a-b2d3-5e6f7a8b9c02~2')}` });
    expect(await screen.findByRole('heading', { name: 'Port 6379' })).toBeInTheDocument();
    expect(screen.getByText(strings['status.connected'])).toBeInTheDocument();
    await act(async () => { await queryClient.refetchQueries(); });
    // One page-level stale warning banner (not duplicated in the inspector); inspector status drops Connected.
    await waitFor(() => expect(screen.getAllByText(/Showing what was read/).length).toBe(1));
    expect(screen.queryByText(strings['status.connected'])).toBeNull();
  });
});

describe('tunnels: the overview gate beyond running/stopped', () => {
  it('an unknown program state: cannot tell, nothing read from the program, never "nothing connected"', async () => {
    const { queryClient } = await renderPage(page, { state: 'program-unknown' });
    expect(await screen.findByText(interpolate(strings['st.unknown'], { name: 'atlas' }))).toBeInTheDocument();
    expect(screen.queryByText(strings['ways.title'])).toBeNull();
    await settle();
    expect(kitReads(queryClient)).toEqual([]);
  });

  it('an overview refused by the access settings: Not allowed, with the way to them', async () => {
    const { queryClient } = await renderPage(page, { state: 'daemon-forbidden' });
    expect(await screen.findByText(interpolate(strings['st.forbiddenDaemon'], { name: 'atlas' }))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Details' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['st.openAccess'] })).toBeInTheDocument();
    expect(screen.queryByText(interpolate(strings['st.daemon'], { name: 'atlas' }))).toBeNull();
    await settle();
    expect(kitReads(queryClient)).toEqual([]);
  });

  it.each([['daemon-refuses', strings['st.title.daemon']], ['program-refuses', interpolate(strings['st.title.failed'], { name: 'atlas' })]])('a 403 of the program itself (%s): its own no, never the access settings', async (state, title) => {
    await renderPage(page, { state });
    expect(await screen.findByText(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(document.body.textContent).toContain(readStrings['read.refused']);
    expect(screen.queryByRole('button', { name: strings['st.openAccess'] })).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('tunnels: shared access', () => {
  it('a token session never sees the connection address', async () => {
    await renderPage(page, { state: 'token' });
    const tb = await table();
    expect((await within(tb).findAllByText(strings['open.device.yours'])).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/203\.0\.113|192\.0\.2\.44/);
    const row = (await within(tb).findAllByRole('listitem')).find((r) => /\b3000\b/.test(r.textContent ?? ''));
    if (!row) throw new Error('no :3000 row');
    await userEvent.click(within(row).getByRole('button', { name: /^Port \d+/ }));
    // Such a session can't read the access rules: the page says so and promises nothing.
    expect((await screen.findAllByText(whoWords.unknown)).length).toBeGreaterThan(0);
    expect(screen.queryByText(whoWords.anyone)).toBeNull();
    expect(screen.queryByText(strings['open.device.label'])).toBeNull();
    expect(document.body.textContent).not.toMatch(/203\.0\.113|192\.0\.2\.44/);
  });
});

describe('tunnels: a private computer', () => {
  it('never says that anyone can open an address', async () => {
    await renderPage(page, { state: 'computer-private' });
    const tb = await table();
    const row = (await within(tb).findAllByRole('listitem')).find((r) => /\b3000\b/.test(r.textContent ?? ''));
    if (!row) throw new Error('no :3000 row');
    await userEvent.click(within(row).getByRole('button', { name: /^Port \d+/ }));
    expect((await screen.findAllByText(whoWords.nobody)).length).toBeGreaterThan(0);
    expect(screen.queryByText(whoWords.anyone)).toBeNull();
  });
});

describe('tunnels: strings', () => {
  it('hold no address', () => {
    const all = Object.values(strings).join('\n');
    const addresses = ['10\\.', '127\\.', '192\\.168', 'localhost', 'private address', 'hoody\\.[a-z]{2,}'];
    expect(all).not.toMatch(new RegExp(`\\b(?:${addresses.join('|')})\\b`, 'i'));
  });
});
