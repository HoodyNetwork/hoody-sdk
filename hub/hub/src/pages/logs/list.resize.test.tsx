// Vitest: the Logs row list observes pane and row resizes cleanly and disconnects all observers on unmount.
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW, type DataItem } from './logic';
import { LogList } from './parts/LogList';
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
const snap = (items: DataItem[]): Snapshot =>
  ({ v: { ...DEFAULT_VIEW, source: 'visits' }, items, loading: false, newCount: 0, moreOlder: false, moreNewer: false, liveOn: false, olderBusy: false, jump: 0 }) as unknown as Snapshot;
const props = (t: never) => ({ t, selected: undefined, onSelect: () => {}, onOlder: () => {}, onNewer: () => {}, onJump: () => {}, onReading: () => {}, active: undefined, onActive: () => {} });

type Cb = (entries?: ResizeObserverEntry[]) => void;
const observers: Cb[] = [];
const made: { observing: boolean }[] = [];
let listWidth = 0;
const realClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
beforeEach(() => {
  observers.length = 0;
  made.length = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private rec = { observing: false };
    constructor(cb: Cb) {
      observers.push(cb);
      made.push(this.rec);
    }
    observe() {
      this.rec.observing = true;
    }
    unobserve() {}
    disconnect() {
      this.rec.observing = false;
    }
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute('role') === 'region' ? listWidth : 0;
    },
  });
});
afterEach(() => {
  cleanup();
  listWidth = 0;
  if (realClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', realClientWidth);
});
const resize = () => act(() => { for (const cb of [...observers]) cb([]); });

describe('LogList: resize lifecycle', () => {
  it('observes the list container and rows, handles resizes, and disconnects cleanly on unmount', () => {
    listWidth = 1000;
    const { container, unmount } = render(<LogList {...props(tOf())} snap={snap([visit(1), visit(2)])} />);
    expect(made.length).toBeGreaterThan(0);
    expect(made.some((r) => r.observing)).toBe(true);
    listWidth = 500;
    resize();
    expect(container.querySelectorAll('button[data-key]')).toHaveLength(2);
    unmount();
    expect(made.every((r) => !r.observing)).toBe(true);
  });
});
