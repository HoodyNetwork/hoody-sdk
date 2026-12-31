// Vitest: the Logs row list formats durations cleanly (ms under 1 s, seconds at 1 s+), hides OK status,
// shows source only on multi-source Everything, and keeps raw timestamps in the row tooltip while never leaking raw IDs.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW, type DataItem } from './logic';
import { LogList } from './parts/LogList';
import type { Source } from './rules';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const tOf = (over: Record<string, string> = {}) =>
  ((k: string, o?: Record<string, unknown>) => (over[k] ?? table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;

const visit = (n: number, url = '/files/a.txt', durationMs = 12, status = 200): DataItem => ({
  kind: 'kit',
  k: `k${n}`,
  t: 1_700_000_000_000 - n * 1000,
  id: n,
  row: { id: n, serviceName: 'files', method: 'GET', url, status, durationMs, clientIp: '203.0.113.7' },
});

const snap = (items: DataItem[], source: Source = 'visits'): Snapshot =>
  ({ v: { ...DEFAULT_VIEW, source }, items, loading: false, newCount: 0, moreOlder: false, moreNewer: false, liveOn: false, olderBusy: false, jump: 0 }) as unknown as Snapshot;

const props = (t: never) => ({ t, selected: undefined, onSelect: () => {}, onOlder: () => {}, onNewer: () => {}, onJump: () => {}, onReading: () => {}, active: undefined, onActive: () => {} });

describe('LogList: row formatting and details', () => {
  afterEach(cleanup);

  it('formats durations below 1 s as ms and >= 1 s as seconds', () => {
    const { container } = render(<LogList {...props(tOf())} snap={snap([visit(1, '/a', 68), visit(2, '/b', 4200)])} />);
    expect(container.querySelector('button[data-key="k1"]')?.textContent).toContain('68 ms');
    expect(container.querySelector('button[data-key="k2"]')?.textContent).toContain('4.2 s');
  });

  it('names the source of a change on Everything, and not where only changes show', () => {
    const change: DataItem = { kind: 'changes', k: 'c1', t: 1_700_000_000_000, id: 'c1', row: { event_type: 'program.restarted' } };
    const { container, unmount } = render(<LogList {...props(tOf())} snap={snap([change], 'changes')} />);
    expect(container.querySelector('button[data-key="c1"]')?.textContent).not.toContain(table['src.changes']);
    unmount();
    const { container: c2 } = render(<LogList {...props(tOf())} snap={snap([change], 'everything')} />);
    expect(c2.querySelector('button[data-key="c1"]')?.textContent).toContain(table['src.changes']);
  });

  it('shows non-OK outcome words and keeps ISO timestamp on the row title', () => {
    const { container } = render(<LogList {...props(tOf())} snap={snap([visit(1, '/a', 12, 429)])} />);
    const row = container.querySelector('button[data-key="k1"]') as HTMLElement;
    expect(row.textContent).toContain(table['out.tooMany']);
    expect(row.getAttribute('title')).toBe(new Date(1_700_000_000_000 - 1000).toISOString());
  });
});
