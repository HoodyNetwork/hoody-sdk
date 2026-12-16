// Vitest: a note link (?sel) to a computer past the list's first page, on the Notes page. The later pages (core's
// useComputersAll, replaced here by a walk the test drives) decide: a failed walk shows the list's error with Try again,
// never "not in this list"; Refresh reads the later pages again too, so a linked computer started since is read.
import { useMemo, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

const FAR = 'fa0000000000000000000f01';
const NOTE = 'd4e5f6a7b8c9d0e1f2a3b4c5';
const walk = vi.hoisted(() => ({ status: 'stopped', server: 'n12', kept: false, lateMs: 0, onRetry: {} as { status?: string; server?: string; failed?: boolean }, failed: false, retries: 0, loads: [] as string[], sentTo: [] as string[] }));
vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useComputersAll: (o?: { enabled?: boolean }) => {
    const [, bump] = useState(0);
    const on = !!o?.enabled;
    // `kept`: core keeps the rows shown before when a page's read fails.
    const rows = on && (!walk.failed || walk.kept) ? [{ id: FAR, project_id: 'p1', name: 'far', status: walk.status, server_name: walk.server }] : on ? [] : null;
    return {
      rows, more: false, loading: false, complete: false, unproven: on && !walk.failed, capped: false, failed: on && walk.failed,
      error: on && walk.failed ? { kind: 'server', status: 503 } : null,
      // `lateMs`: the later page answers that long after the retry (after page 1's own refetch and the Notes reads it starts).
      retry: () => {
        walk.retries++;
        const first = walk.retries === 1;
        const answer = () => { if (first) Object.assign(walk, walk.onRetry); bump((n) => n + 1); };
        if (walk.lateMs) setTimeout(answer, walk.lateMs); else answer();
      },
    };
  },
}));
vi.mock('./data', async (orig) => {
  const m = await orig<typeof Data>();
  return {
    ...m,
    useApi: () => {
      const api = m.useApi();
      return useMemo(() => ({ ...api, load: (...a: Parameters<typeof api.load>) => { walk.loads.push(a[0].id); if (a[0].id === FAR) walk.sentTo.push(a[0].serverName ?? ''); return api.load(...a); } }), [api]);
    },
  };
});
beforeEach(() => { Object.assign(walk, { status: 'stopped', server: 'n12', kept: false, lateMs: 0, onRetry: { status: 'running' }, failed: false, retries: 0, loads: [], sentTo: [] }); });

describe('Notes: a linked computer past the first page', () => {
  it('a later page that failed shows the list error with Try again, never "not in this list"', async () => {
    walk.failed = true;
    await renderPage(page, { path: `/notes?sel=${FAR}~${NOTE}` });
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    const again = await screen.findAllByRole('button', { name: kitStrings['action.retry'] }, { timeout: 8000 });
    expect(screen.queryByText(strings['note.noComputerTitle'])).toBeNull();
    await userEvent.click(again[again.length - 1] as HTMLElement);
    expect(walk.retries).toBe(1);
  });

  it('stopped when first read, started since: Refresh reads its page again and then its Notes', async () => {
    await renderPage(page, { path: `/notes?sel=${FAR}~${NOTE}` });
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await waitFor(() => expect(walk.loads.length).toBeGreaterThan(0));
    expect(walk.loads).not.toContain(FAR);
    await userEvent.click(screen.getByRole('button', { name: kitStrings['action.refresh'] }));
    expect(walk.retries).toBe(1);
    await waitFor(() => expect(walk.loads).toContain(FAR), { timeout: 8000 });
  });

  it('still running after Refresh, on another server: its Notes are read again there, not only from the cached row', async () => {
    // Its own page answers after page 1's refetch and the Notes reads that starts: those can only use the cached row.
    Object.assign(walk, { status: 'running', lateMs: 400, onRetry: { server: 'n13' } });
    await renderPage(page, { path: `/notes?sel=${FAR}~${NOTE}` });
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await waitFor(() => expect(walk.sentTo).toEqual(['n12']));
    await userEvent.click(screen.getByRole('button', { name: kitStrings['action.refresh'] }));
    expect(walk.retries).toBe(1);
    // Refresh's own read went to the cached place; the page's answer then moves the read to the new one.
    await waitFor(() => expect(walk.sentTo).toEqual(['n12', 'n12']), { timeout: 8000 });
    await waitFor(() => expect(walk.sentTo).toEqual(['n12', 'n12', 'n13']), { timeout: 8000 });
  });

  it('still running, its page answers before page 1 with another server: Refresh still reads every page-1 computer again', async () => {
    // The later page answers at once (before page 1's refetch); the linked row it brings is a new set the effect reads
    // itself. Page 1's answer then belongs to that same set: the Refresh reads every running computer of it again.
    Object.assign(walk, { status: 'running', lateMs: 0, onRetry: { server: 'n13' } });
    await renderPage(page, { path: `/notes?sel=${FAR}~${NOTE}` });
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await waitFor(() => expect(walk.sentTo).toEqual(['n12']));
    const near = [...new Set(walk.loads.filter((id) => id !== FAR))];
    expect(near.length).toBeGreaterThan(0);
    const reads = (id: string) => walk.loads.filter((x) => x === id).length;
    const before = new Map(near.map((id) => [id, reads(id)]));
    await userEvent.click(screen.getByRole('button', { name: kitStrings['action.refresh'] }));
    expect(walk.retries).toBe(1);
    await waitFor(() => expect(walk.sentTo).toContain('n13'), { timeout: 8000 });
    await waitFor(() => { for (const id of near) expect(reads(id)).toBeGreaterThan(before.get(id)!); }, { timeout: 8000 });
  });

  it('stopped when first read, and the Refresh of its page fails: the list error with Try again, not only "stopped"', async () => {
    Object.assign(walk, { kept: true, onRetry: { failed: true } });
    await renderPage(page, { path: `/notes?sel=${FAR}~${NOTE}` });
    await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await waitFor(() => expect(walk.loads.length).toBeGreaterThan(0));
    const before = screen.queryAllByRole('button', { name: kitStrings['action.retry'] }).length;
    await userEvent.click(screen.getByRole('button', { name: kitStrings['action.refresh'] }));
    expect(walk.retries).toBe(1);
    await waitFor(() => expect(screen.queryAllByRole('button', { name: kitStrings['action.retry'] }).length).toBe(before + 1), { timeout: 8000 });
    const again = screen.getAllByRole('button', { name: kitStrings['action.retry'] });
    await userEvent.click(again[again.length - 1] as HTMLElement);
    expect(walk.retries).toBe(2);
  });
});
