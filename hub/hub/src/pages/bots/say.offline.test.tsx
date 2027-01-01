// Vitest: the Bot chat while the browser is offline. The person can still write; Send waits and says why, nothing is sent
// from a press or Enter, the activity line says the page is offline, and the Bot's own card's choices wait too.
// And that chat with 500 rows: as a row comes in at its end, only the end of the thread is worked out again. No old row is drawn, and not
// even its element is made anew. Nor is a question or a side panel of the page that is closed.
import type * as JsxDev from 'react/jsx-dev-runtime';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { bump } from '@core/ctx';
import { Dialog, Drawer } from '@kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, type BotView, type LogPage, type LogRow } from './data';
import page from './page';
import { LogItem } from './parts/ActivityTab';
import S from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = `/bots?sel=${encodeURIComponent(CHIEF)}`;

// `rows`: how many the long thread has; 0 leaves the sample account as it is (the offline cases).
const W = vi.hoisted(() => ({ rows: 0, name: '', made: [] as { kind: unknown; id: string | undefined }[] }));

// Counts the elements made of each kind while the long thread stands.
vi.mock('react/jsx-dev-runtime', async (orig) => {
  const m = await orig<typeof JsxDev>();
  return { ...m, jsxDEV: (...a: Parameters<typeof m.jsxDEV>) => { if (W.rows > 0) W.made.push({ kind: a[0], id: (a[1] as { overlayId?: string }).overlayId }); return m.jsxDEV(...a); } };
});

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  const { useQuery } = await import('@tanstack/react-query');
  const T0 = Date.parse('2026-12-01T10:00:00Z');
  const rowOf = (seq: number): LogRow => ({ seq, kind: seq % 2 ? 'user' : 'bot', text: `Message **${seq}** of a long thread, with \`code\` in it.`, at: new Date(T0 + seq * 1000).toISOString(), raw: null, delegateTitle: null, sender: null });
  const patch: Record<string, (b: never) => unknown> = {
    view: (b: Record<string, BotView>) => ({ ...b, [CHIEF]: { ...b[CHIEF], ...(W.name ? { name: W.name } : {}), sessionId: 's1', turnRunning: false, turnId: null, queued: 0, tasksOpen: 0, tasksBusy: 0, gate: null } }),
    log: (b: Record<string, LogPage>) => ({ ...b, [CHIEF]: { ...b[CHIEF]!, rows: Array.from({ length: W.rows }, (_, i) => rowOf(i + 1)) } }),
  };
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const base = real.useQuery<T>(key);
          const on = W.rows > 0 && pageId === 'bots' && key in patch;
          const q = useQuery({ queryKey: ['t', pageId, key], enabled: on && base.data !== undefined, staleTime: Infinity, retry: false, queryFn: () => patch[key]!(base.data as never) });
          return (on ? q : base) as typeof base;
        },
      };
    },
  };
});

const setOnline = (on: boolean) => {
  Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
  window.dispatchEvent(new Event(on ? 'online' : 'offline'));
};
const lineWords = () => (document.querySelector('[data-activity] [data-activity-line] [role="status"]')?.textContent ?? '').trim();

afterEach(() => setOnline(true));

describe('the Bot chat offline', () => {
  it('Send waits and says why while the words stay; back online Send is open again', async () => {
    // quietNoTasks: no task at work, so the line says plainly "You're offline." (with one it says work may go on).
    await renderPage(page, { state: 'quietNoTasks', path: at });
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    act(() => setOnline(false));
    await userEvent.type(box, 'deploy staging');
    const send = screen.getByRole('button', { name: S['say.send'] });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(send).toHaveAccessibleDescription(S['say.whyOffline']);
    await userEvent.click(send);
    await userEvent.keyboard('{Enter}');
    expect(box).toHaveValue('deploy staging');
    // Nothing was taken by the Bot: the line does not say that it works.
    expect(screen.queryByText(S['line.working'])).toBeNull();
    await screen.findByText(S['line.offline']);
    expect(lineWords()).toBe(S['line.offline']);
    act(() => setOnline(true));
    expect(screen.getByRole('button', { name: S['say.send'] })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it("the Bot's own card says its choices wait", async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    await screen.findByRole('textbox', { name: S['say.label'] });
    act(() => setOnline(false));
    expect(await screen.findByText(S['gate.offline'])).toBeInTheDocument();
  });
});

describe('a chat with 500 rows', () => {
  const ROWS = 500;
  const items = () => [...document.querySelectorAll<HTMLElement>('[data-activity] ol[data-reading] > li[data-seq]')];
  const open = async () => {
    // The pane loads these four panels late and draws them once, closed: here already, so that never falls into a count.
    await import('./parts/LinkDrawers');
    const r =await renderPage(page, { state: 'quietNoTasks', path: at });
    await screen.findByRole('textbox', { name: S['say.label'] });
    await waitFor(() => expect(items()).toHaveLength(ROWS), { timeout: 60_000 });
    // The sample reads of closed panels answer too: they are in before anything is counted.
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), { timeout: 20_000 });
    return r;
  };
  /** Reads the page's `key` again until `there`: how many row elements were made for it, and which questions and side panels were drawn. */
  const readAgain = async (r: Awaited<ReturnType<typeof open>>, key: 'log' | 'view', there: () => void) => {
    W.made = [];
    await act(async () => { await r.queryClient.refetchQueries({ queryKey: ['t', 'bots', key] }); });
    await waitFor(there, { timeout: 20_000 });
    // What the drawing itself set off is drawn too.
    await act(async () => { await new Promise((ok) => setTimeout(ok, 0)); });
    return { rows: W.made.filter((m) => m.kind === LogItem).length, panels: W.made.filter((m) => m.kind === Dialog || m.kind === Drawer).map((m) => m.id) };
  };

  beforeEach(() => {
    act(() => bump('account'));
    Object.assign(W, { rows: ROWS, name: '', made: [] });
    registerTargets([{ id: 'c-atlas', project_id: 'p1', server_name: 'sg-1' }]);
  });
  afterEach(() => {
    Object.assign(W, { rows: 0, name: '', made: [] });
    registerTargets([]);
  });

  it('a row that comes in is worked out at the end alone, and no closed question or panel is drawn', async () => {
    const r = await open();
    const before = items(), panels: (string | undefined)[][] = [];
    for (const more of [1, 2, 3]) {
      W.rows = ROWS + more;
      const made = await readAgain(r, 'log', () => expect(items()).toHaveLength(ROWS + more));
      expect(items().slice(0, ROWS).every((li, i) => li === before[i])).toBe(true);
      expect(made.rows).toBeGreaterThan(0);
      expect(made.rows).toBeLessThan(60);
      panels.push(made.panels);
    }
    // The page's other panels load late too and are drawn once then, closed, at whichever row that falls: only one drawn at every row
    // is drawn because of the rows.
    expect(panels[0]!.filter((id) => panels.every((at) => at.includes(id)))).toEqual([]);
  }, 180_000);

  it('a question opens with what the page knows then, not with what it knew when it was last drawn', async () => {
    const r = await open();
    W.name = 'Renamed since';
    await readAgain(r, 'view', () => expect(screen.getAllByText('Renamed since').length).toBeGreaterThan(0));
    await act(async () => { await r.router.navigate({ to: `${at}&do=reset` } as never); });
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Renamed since');
  }, 180_000);
});
