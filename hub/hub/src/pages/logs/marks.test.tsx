// Vitest: marking lines of the Logs list for an agent: which lines a press, Shift and the arrow keys mark, what fits into a
// message, and the list itself: a press opens a line until lines are being marked, and the bar under it stands only then.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW, type DataItem } from './logic';
import { NO_MARKS, extendMark, linesThatFit, markedKeys, toggleMark, useMarks } from './marks';
import { LogList } from './parts/LogList';
import strings from './strings.en.json';
import type { T } from './parts/words';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? table[`${k}_${o?.count === 1 ? 'one' : 'other'}`] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never as T;

const KEYS = ['a', 'b', 'c', 'd', 'e'];
const of = (m: Parameters<typeof markedKeys>[0], keys = KEYS) => [...markedKeys(m, keys)].sort().join('');

describe('marks', () => {
  it('a press marks a line and a second one takes the mark off', () => {
    const one = toggleMark(NO_MARKS, 'b');
    expect(of(one)).toBe('b');
    const two = toggleMark(one, 'd');
    expect(of(two)).toBe('bd');
    expect(of(toggleMark(two, 'b'))).toBe('d');
  });

  it('Shift marks up to the line, in both directions, and gets smaller again', () => {
    const one = toggleMark(NO_MARKS, 'c');
    expect(of(extendMark(one, KEYS, 'e'))).toBe('cde');
    expect(of(extendMark(extendMark(one, KEYS, 'e'), KEYS, 'd'))).toBe('cd');
    expect(of(extendMark(extendMark(one, KEYS, 'e'), KEYS, 'a'))).toBe('abc');
    expect(of(extendMark(NO_MARKS, KEYS, 'b'))).toBe('b');
    expect(of(extendMark(NO_MARKS, KEYS, 'b', 'a'))).toBe('ab');
  });

  it('a mark stays on its line when lines come or go, and one that comes in between has none', () => {
    const m = extendMark(toggleMark(NO_MARKS, 'b'), KEYS, 'd');
    expect(of(m, ['x', 'y', ...KEYS])).toBe('bcd');
    expect(of(m, ['a', 'b', 'x', 'c', 'y', 'd'])).toBe('bcd');
    expect(of(m, ['a', 'c', 'd'])).toBe('cd');
    expect(of(m, ['a', 'b', 'c'])).toBe('bc');
    expect(of(m, [])).toBe('');
  });

  it('when the line a run began at has left the list, Shift begins at the pressed line and the run before stays', () => {
    const m = extendMark(toggleMark(NO_MARKS, 'b'), KEYS, 'c');
    const left = ['a', 'c', 'd', 'e'];
    const next = extendMark(m, left, 'e');
    expect(of(next, left)).toBe('ce');
    expect(of(extendMark(next, left, 'd'), left)).toBe('cde');
  });

  it('the newest lines go into the message, and one that is too long alone is cut', () => {
    expect(linesThatFit(['old', 'mid', 'new'], 8)).toEqual({ lines: ['mid', 'new'], left: 1 });
    expect(linesThatFit(['old', 'new'])).toEqual({ lines: ['old', 'new'], left: 0 });
    expect(linesThatFit([])).toEqual({ lines: [], left: 0 });
    const cut = linesThatFit(['old', 'x'.repeat(50)], 10);
    expect(cut.left).toBe(1);
    expect(cut.lines[0]!.length).toBeLessThanOrEqual(10);
    expect(cut.lines[0]!.endsWith('…')).toBe(true);
  });
});

const item = (n: number): DataItem => ({ kind: 'kit', k: `k${n}`, t: 1_700_000_000_000 - n * 1000, id: n, row: { id: n, serviceName: 'files', method: 'GET', url: '/a', status: 200, durationMs: 1 } });
const ROWS = Array.from({ length: 6 }, (_, i) => item(i));
const SNAP = { v: { ...DEFAULT_VIEW, source: 'everything' }, items: ROWS, loading: false, newCount: 0, moreOlder: false, moreNewer: false, liveOn: false, olderBusy: false, jump: 0 } as unknown as Snapshot;
const ALL = ROWS.map((r) => r.k);

function List({ onSelect, onAgent, onReading }: { onSelect: (it: DataItem) => void; onAgent: (keys: string[]) => void; onReading: (r: boolean) => void }) {
  const marks = useMarks(ALL);
  return (
    <>
      <button type="button" onClick={marks.start}>start</button>
      <LogList t={t} snap={SNAP} selected={undefined} onSelect={onSelect} onOlder={() => {}} onNewer={() => {}} onJump={() => {}} onReading={onReading} active={undefined} onActive={() => {}}
        marks={marks} markedText={() => 'text'} onMarkedToAgent={() => onAgent([...marks.keys])} />
    </>
  );
}

describe('Logs list: marking lines', () => {
  afterEach(cleanup);
  const setUp = () => {
    const onSelect = vi.fn(), onAgent = vi.fn(), onReading = vi.fn();
    const { container } = render(<List onSelect={onSelect} onAgent={onAgent} onReading={onReading} />);
    const row = (n: number) => container.querySelector<HTMLElement>(`[data-key="k${n}"]`)!;
    const marked = () => Array.from(container.querySelectorAll<HTMLElement>('[data-marked]')).map((el) => el.dataset.key);
    const says = () => container.querySelector('[role="group"] > [role="status"]')?.textContent;
    return { onSelect, onAgent, onReading, row, marked, says };
  };

  it('a press opens the line, and marks it once lines are being marked', () => {
    const p = setUp();
    fireEvent.click(p.row(1));
    expect(p.onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group', { name: table['mark.start'] })).toBeNull();
    fireEvent.click(screen.getByText('start'));
    expect(p.onReading).toHaveBeenLastCalledWith(true);
    // Nothing is marked yet: the bar says what to do and offers nothing that would hand over nothing.
    expect(p.says()).toContain(table['mark.hint']);
    expect(screen.queryByText(table['agent.look']!)).toBeNull();
    fireEvent.click(p.row(1));
    fireEvent.click(p.row(3), { shiftKey: true });
    expect(p.onSelect).toHaveBeenCalledTimes(1);
    expect(p.marked()).toEqual(['k1', 'k2', 'k3']);
    expect(p.row(2).getAttribute('aria-pressed')).toBe('true');
    expect(p.row(4).getAttribute('aria-pressed')).toBe('false');
    expect(p.says()).toBe('3 lines marked');
    fireEvent.click(screen.getByText(table['agent.look']!));
    expect(p.onAgent).toHaveBeenCalledWith(['k1', 'k2', 'k3']);
  });

  it('Shift with a press or an arrow key starts marking, Stop marking ends it', () => {
    const p = setUp();
    fireEvent.click(p.row(2), { shiftKey: true });
    expect(p.onSelect).not.toHaveBeenCalled();
    expect(p.marked()).toEqual(['k2']);
    fireEvent.click(screen.getByRole('button', { name: table['mark.stop'] }));
    expect(p.marked()).toEqual([]);
    expect(p.row(2).hasAttribute('aria-pressed')).toBe(false);
    // The bar's own button is gone with it: the focus is back on a line.
    fireEvent.click(screen.getByText('start'));
    const stop = screen.getByRole('button', { name: table['mark.stop'] });
    stop.focus();
    fireEvent.click(stop);
    expect(document.activeElement?.hasAttribute('data-key')).toBe(true);
    expect(p.marked()).toEqual([]);
    fireEvent.keyDown(p.row(4), { key: 'ArrowUp', shiftKey: true });
    fireEvent.keyDown(p.row(3), { key: 'ArrowUp', shiftKey: true });
    expect(p.marked()).toEqual(['k2', 'k3', 'k4']);
    fireEvent.keyDown(p.row(2), { key: 'ArrowDown', shiftKey: true });
    expect(p.marked()).toEqual(['k3', 'k4']);
  });
});
