// Vitest: the list measures its scroller when it mounts after the loading skeleton, so a tall pane is filled.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW, type DataItem } from './logic';
import { LogList } from './parts/LogList';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;
const visit = (n: number): DataItem => ({ kind: 'kit', k: `k${n}`, t: 1_700_000_000_000 - n * 1000, id: n, row: { id: n, serviceName: 'files', method: 'GET', url: '/a', status: 200, durationMs: 12 } });
const snap = (items: DataItem[], loading: boolean): Snapshot =>
  ({ v: { ...DEFAULT_VIEW, source: 'visits' }, items, loading, newCount: 0, moreOlder: false, moreNewer: false, liveOn: false, olderBusy: false, jump: 0 }) as unknown as Snapshot;
const props = { t, selected: undefined, onSelect: () => {}, onOlder: () => {}, onNewer: () => {}, onJump: () => {}, onReading: () => {}, active: undefined, onActive: () => {} };

const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return this.getAttribute('role') === 'region' ? 2400 : 0; } });
});
afterEach(() => {
  cleanup();
  if (real) Object.defineProperty(HTMLElement.prototype, 'clientHeight', real);
});

describe('the Logs list after its loading skeleton', () => {
  it('reads the pane height once the scroller mounts and draws rows down to its end', () => {
    const r = render(<LogList {...props} snap={snap([], true)} />);
    const rows = Array.from({ length: 400 }, (_, i) => visit(400 - i));
    r.rerender(<LogList {...props} snap={snap(rows, false)} />);
    // 2,400 px of 32 px rows plus overscan: about 83 rows; a list stuck at the 640 px guess draws about 28.
    expect(r.container.querySelectorAll('button[data-key]').length).toBeGreaterThan(75);
  });
});
