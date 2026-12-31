// Vitest: the Logs row list renders title + non-OK status, body-font meta (request lead, source only on Everything,
// visitor IP only on visitor sources, duration formatted as ms/s), right-aligned time, and windowing for 2,000 rows.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW, type DataItem } from './logic';
import { LogList } from './parts/LogList';
import type { Source } from './rules';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;

const visit = (n: number, ip?: string, durationMs = 12): DataItem => ({
  kind: 'kit',
  k: `k${n}`,
  t: 1_700_000_000_000 - n * 1000,
  id: n,
  row: { id: n, serviceName: 'files', method: 'GET', url: '/files/a.txt?token_ref=secret', status: n % 7 === 0 ? 429 : 200, durationMs, ...(ip ? { clientIp: ip } : {}) },
});

const snap = (items: DataItem[], source: Source): Snapshot => ({
  v: { ...DEFAULT_VIEW, source },
  items,
  loading: false,
  newCount: 0,
  moreOlder: false,
  moreNewer: false,
  liveOn: false,
  olderBusy: false,
  jump: 0,
} as unknown as Snapshot);

const props = { t, selected: undefined, onSelect: () => {}, onOlder: () => {}, onNewer: () => {}, onJump: () => {}, onReading: () => {}, active: undefined, onActive: () => {} };

describe('LogList rows', () => {
  afterEach(cleanup);

  it('shows title, non-OK status, request lead, visitor IP and duration without a mono table header or redundant From', () => {
    const { container } = render(<LogList {...props} snap={snap([visit(7, '203.0.113.7', 4200)], 'visits')} />);
    expect(container.querySelector('[class*="columns"]')).toBeNull();
    const row = container.querySelector('button[data-key="k7"]') as HTMLElement;
    // One verb for every request, however it went.
    expect(row.textContent).toContain(`Files${table['row.received']}GET /files/a.txt`);
    expect(row.textContent).toContain('Too many requests');
    expect(row.textContent).toContain('429');
    expect(row.textContent).toContain('203.0.113.7');
    expect(row.textContent).toContain('4.2 s');
    expect(row.textContent).not.toContain('Visits');
  });

  it('shows source only on Everything, hides OK status, strips query strings, and formats short durations in ms', () => {
    const bot: DataItem = { kind: 'kit', k: 'kb', t: 1, row: { id: 9, serviceName: 'bots', method: 'POST', url: '/bots/support', status: 200, data: { bot_label: 'support' } } };
    const { container } = render(<LogList {...props} snap={snap([visit(1), bot], 'everything')} />);
    const k1 = container.querySelector('button[data-key="k1"]') as HTMLElement;
    const kb = container.querySelector('button[data-key="kb"]') as HTMLElement;
    expect(k1.textContent).toContain(`Files${table['row.received']}GET /files/a.txt`);
    expect(k1.textContent).toContain('200');
    // A request says by itself that it is a visit; only a line without one names its source.
    expect(k1.textContent).not.toContain('Visits');
    expect(k1.textContent).toContain('12 ms');
    expect(k1.textContent).not.toContain('OK');
    expect(container.textContent).not.toContain('token_ref');
    expect(kb.textContent).toContain('Bot callsupport');
    expect(kb.textContent).not.toContain('/bots/support');
  });

  it('a source without addresses omits Visitor data completely', () => {
    const { container } = render(<LogList {...props} snap={snap([visit(1, '203.0.113.7')], 'helper')} />);
    const row = container.querySelector('button[data-key="k1"]') as HTMLElement;
    expect(row.textContent).not.toContain('203.0.113.7');
  });

  it('draws only the window of a 2,000-row list and reaches the last row by scrolling', () => {
    const items = Array.from({ length: 2000 }, (_, i) => visit(i, '203.0.113.7'));
    const { container } = render(<LogList {...props} snap={snap(items, 'visits')} />);
    expect(container.querySelectorAll('button[data-key]').length).toBeLessThan(80);
    expect(container.querySelector('button[data-key="k1999"]')).toBeNull();
    const list = container.querySelector('[role="region"]') as HTMLElement;
    fireEvent.scroll(list, { target: { scrollTop: 52 * 2000 } });
    expect(container.querySelector('button[data-key="k1999"]')).not.toBeNull();
    expect(container.querySelector('button[data-key="k0"]')).toBeNull();
    expect(container.querySelectorAll('button[data-key]').length).toBeLessThan(80);
  });
});
