// Vitest: the Logs list is its own bounded scroller and draws only a window of its rows. jsdom has no layout, so the
// window is checked against the list's fallback height, and the scroller against the CSS contract that gives it one:
// the stream is one minmax(0, 1fr) track that flexes into the pane, the list is size-contained and scrolls, and a
// phone-sized page gives the stream a viewport-sized box. Scrolling away marks the person as reading (Live rows wait
// behind the pill); Jump to newest goes back to the top.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@app/testing';
import type { Snapshot } from './controller';
import { DEFAULT_VIEW, type DataItem } from './logic';
import { LogList } from './parts/LogList';
import strings from './strings.en.json';
import type { T } from './parts/words';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never as T;

const item = (n: number): DataItem => ({ kind: 'kit', k: `k${n}`, t: 1_700_000_000_000 - n * 1000, id: n, row: { id: n, serviceName: 'files', method: 'GET', url: '/a', status: 200, durationMs: 1 } });
const ROWS = Array.from({ length: 206 }, (_, i) => item(i));
const snap = (jump = 0): Snapshot =>
  ({ v: { ...DEFAULT_VIEW, source: 'everything' }, items: ROWS, loading: false, newCount: 0, moreOlder: false, moreNewer: false, liveOn: false, olderBusy: false, jump }) as unknown as Snapshot;

/** The declarations of one rule (`sel` as written, inside `at` when given), comments dropped. */
function decls(css: string, sel: string, at?: string): Map<string, string> {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const scope = at ? src.slice(src.indexOf(at)) : src.replace(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const m = new RegExp(`(^|[{}])\\s*${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`).exec(scope);
  const out = new Map<string, string>();
  for (const d of (m?.[2] ?? '').split(';')) {
    const i = d.indexOf(':');
    if (i > 0) out.set(d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/\s+/g, ' '));
  }
  return out;
}

describe('Logs list: a bounded scroller that draws a window of rows', () => {
  afterEach(cleanup);

  it('draws only a window of 206 rows, and a scroll moves the window', () => {
    const reading: boolean[] = [];
    const { container } = render(<LogList t={t} snap={snap()} selected={undefined} onSelect={() => {}} onOlder={() => {}} onNewer={() => {}} onJump={() => {}} onReading={(r) => reading.push(r)} active={undefined} onActive={() => {}} />);
    const list = container.querySelector<HTMLElement>('[role="region"]')!;
    expect(list.dataset.rows).toBe('206');
    const drawn = () => Array.from(list.querySelectorAll<HTMLElement>('button[data-key]')).map((b) => b.dataset.key);
    expect(drawn().length).toBeGreaterThan(5);
    expect(drawn().length).toBeLessThan(40);
    expect(drawn()[0]).toBe('k0');
    // The list itself scrolls: its scrollTop moves the window and marks the person as reading.
    list.scrollTop = 100 * 40;
    fireEvent.scroll(list);
    expect(drawn()).not.toContain('k0');
    expect(drawn()).toContain('k100');
    expect(drawn().length).toBeLessThan(40);
    expect(reading.at(-1)).toBe(true);
  });

  it('Jump to newest scrolls the list back to the top and ends reading', () => {
    const reading: boolean[] = [];
    const props = { t, selected: undefined, onSelect: () => {}, onOlder: () => {}, onNewer: () => {}, onJump: () => {}, onReading: (r: boolean) => reading.push(r), active: undefined, onActive: () => {} };
    const { container, rerender } = render(<LogList {...props} snap={snap()} />);
    const list = container.querySelector<HTMLElement>('[role="region"]')!;
    list.scrollTop = 80 * 52;
    fireEvent.scroll(list);
    expect(reading.at(-1)).toBe(true);
    rerender(<LogList {...props} snap={snap(1)} />);
    expect(list.scrollTop).toBe(0);
    expect(reading.at(-1)).toBe(false);
    expect(list.querySelector('button[data-key="k0"]')).not.toBeNull();
  });

  it('the CSS gives the list a bounded box of its own (the stream is one minmax track, the list is size-contained and scrolls)', () => {
    const css = fs.readFileSync(path.join(__dirname, 'parts/Logs.module.css'), 'utf8');
    const stream = decls(css, '.stream');
    expect(stream.get('display')).toBe('grid');
    // The names of the columns, then the one track of the list.
    expect(stream.get('grid-template-rows')).toBe('32px minmax(0, 1fr)');
    expect(stream.get('flex')).toBe('1 1 auto');
    const list = decls(css, '.list');
    expect(list.get('contain')).toBe('size');
    expect(list.get('overflow-y')).toBe('auto');
    expect(list.get('min-block-size')).toBe('0');
    expect(list.has('max-block-size')).toBe(false);
    // Its rows are as wide with the scrollbar as without it, and LogList alone keeps the reading place.
    expect(list.get('scrollbar-gutter')).toBe('stable');
    expect(list.get('overflow-anchor')).toBe('none');
    // A phone-sized page has document height: the stream gets its own viewport-sized box there.
    const phone = decls(css, '.stream', '@container content (width < 600px)');
    expect(phone.get('block-size')).toMatch(/^clamp\(/);
  });
});
