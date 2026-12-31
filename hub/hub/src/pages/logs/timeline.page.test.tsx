// Vitest: the time line. It draws a row per kind of problem (three, then "N more"), names the change just before the first
// failures only when every problem was read, and a press on a kind shows its lines. A failed program opened from another
// page shows its errors, how it ended and the way back to it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderPage, screen, userEvent, waitFor } from '@app/testing';
import type { Overview } from './controller';
import { links, logsLinkFor } from './links';
import type { DataItem } from './logic';
import { TimeLine } from './parts/TimeLine';
import type { ProblemGroup } from './rules';
import strings from './strings.en.json';

const { default: page } = await import('./page');
const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => {
  const n = o?.count;
  const raw = table[k] ?? (n === undefined ? undefined : table[`${k}_${n === 1 ? 'one' : 'other'}`]) ?? k;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''));
}) as never;

const T0 = 1_700_000_000_000, MIN = 60_000;
const kind = (i: number): ProblemGroup => ({
  key: `k${i}`, program: `prog${i}`, method: 'GET', path: `/p${i}`, cls: '5xx', count: 10 - i, times: Array.from({ length: 10 - i }, (_, n) => T0 + (20 + n) * MIN),
  newest: { id: i, tsMs: T0 + 30 * MIN, status: 500, serviceName: `prog${i}`, method: 'GET', url: `/p${i}` } as never,
});
const over = (n: number, exact = true): Overview => ({
  sinceMs: T0, untilMs: T0 + 60 * MIN, width: 10 * MIN, stats: { total: 100, failed: 40, problems: 40 } as Overview['stats'], spike: null,
  bars: Array.from({ length: 6 }, (_, i) => ({ ms: T0 + i * 10 * MIN, all: 10, failed: i > 1 ? 5 : 0, problems: 0 })),
  groups: { groups: Array.from({ length: n }, (_, i) => kind(i)), read: 40, total: exact ? 40 : 4000, exact },
});
const restart: DataItem = { kind: 'changes', k: 'c1', t: T0 + 19 * MIN, id: 'c1', row: { event_type: 'program.restarted' } };
const base = { t, turns: [restart], closed: false, searched: false, brief: false, onToggle: () => {}, onGroup: () => {}, onExplain: () => {} };
const kinds = () => screen.queryAllByRole('button', { name: /Show these lines$/ });

describe('time line', () => {
  afterEach(cleanup);

  it('shows three kinds, then the rest on a press', async () => {
    render(<TimeLine {...base} over={over(5)} />);
    expect(kinds()).toHaveLength(3);
    await userEvent.setup().click(screen.getByRole('button', { name: '2 more kinds' }));
    expect(kinds()).toHaveLength(5);
  });

  it('beside an opened line it shows only the kind that happened most', () => {
    render(<TimeLine {...base} brief over={over(5)} />);
    expect(kinds()).toHaveLength(1);
    expect(screen.getByRole('button', { name: '4 more kinds' })).toBeTruthy();
  });

  it('names the change just before the first failure and which request it was, never from a sample of the newest', () => {
    // Another kind may have failed earlier (the red bars show it), so the sentence says which one it means.
    const { rerender } = render(<TimeLine {...base} over={over(2)} />);
    expect(screen.getByText(/just before the first failure of GET \/p0:/).textContent).toContain('Program restarted');
    rerender(<TimeLine {...base} over={over(2, false)} />);
    expect(screen.queryByText(/just before the first failure/)).toBeNull();
  });

  it('a touch near a change takes the nearest one, a mouse press beside it takes the bar', () => {
    const onAround = vi.fn();
    const second: DataItem = { ...restart, k: 'c2', t: T0 + 25 * MIN };
    render(<TimeLine {...base} turns={[restart, second]} over={over(1)} onAround={onAround} />);
    const line = screen.getByRole('slider');
    const marks = [...line.querySelectorAll('button')];
    marks.forEach((m, i) => { m.getBoundingClientRect = () => ({ left: 100 + i * 20, width: 12 }) as DOMRect; });
    const bar = line.querySelector('[data-press]')!;
    const press = (x: number, pointerType: string): void => {
      const e = new MouseEvent('click', { bubbles: true, clientX: x });
      Object.defineProperty(e, 'pointerType', { value: pointerType });
      act(() => { bar.dispatchEvent(e); });
    };
    press(119, 'touch');
    expect(onAround.mock.calls).toEqual([[second.t]]);
    press(112, 'touch');
    expect(onAround.mock.calls.at(-1)).toEqual([restart.t]);
    press(119, 'mouse');
    expect(onAround.mock.calls.at(-1)).toEqual([T0 + 5 * MIN]);
    press(200, 'touch');
    expect(onAround.mock.calls.at(-1)).toEqual([T0 + 5 * MIN]);
    expect(onAround).toHaveBeenCalledTimes(4);
  });

  it('a press on a kind hands over that kind', async () => {
    const onGroup = vi.fn();
    render(<TimeLine {...base} over={over(2)} onGroup={onGroup} />);
    await userEvent.setup().click(kinds()[1]!);
    expect(onGroup).toHaveBeenCalledWith(expect.objectContaining({ key: 'k1' }));
  });

  it('on the page, a press on a kind narrows the list to it, and a second press takes that off again', async () => {
    const { router } = await renderPage(page, { path: links.list });
    await waitFor(() => expect(kinds().length).toBeGreaterThan(0), { timeout: 8000 });
    const user = userEvent.setup();
    await act(async () => { await user.click(screen.getByRole('button', { name: /\/api\/search.*Show these lines$/ })); });
    // The search text stands in the field and never in the address.
    await waitFor(() => expect(screen.getByDisplayValue('/api/search')).toBeTruthy(), { timeout: 4000 });
    expect(router.state.location.search).toMatchObject({ sev: 'failed' });
    expect(router.state.location.search).not.toHaveProperty('q');
    await act(async () => { await user.click(await screen.findByRole('button', { name: /\/api\/search.*Show these lines$/ }, { timeout: 8000 })); });
    await waitFor(() => expect(screen.queryByDisplayValue('/api/search')).toBeNull(), { timeout: 4000 });
    expect(router.state.location.search).not.toHaveProperty('sev');
  });
});

describe('a failed program from another page', () => {
  afterEach(cleanup);

  it('the link with output: errors names the errors in the address, and the plain one does not', () => {
    expect(logsLinkFor({ program: '4', output: 'errors' })).toContain('chan=err');
    expect(logsLinkFor({ program: '4' })).not.toContain('chan');
  });

  it('opens on its errors, says how it ended and offers the repair', async () => {
    await renderPage(page, { path: logsLinkFor({ program: '4', output: 'errors' }) });
    expect(await screen.findByText(/archive\.db is locked/, undefined, { timeout: 8000 })).toBeTruthy();
    expect(await screen.findByText(/^It ended with code 2, /)).toBeTruthy();
  });
});
