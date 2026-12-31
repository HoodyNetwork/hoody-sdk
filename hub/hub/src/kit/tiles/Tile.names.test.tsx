// Vitest: what a tile says beyond its value, so that nobody has to look elsewhere: which programs failed, and which row of a
// plan is today's.
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { Tile, type TileProps, type TileSources } from './Tile';
import type { HubFigure, Reading } from './tile.read';

beforeEach(() => {
  boot();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 25, 9, 30) }); // a Friday
});
afterEach(() => { vi.useRealTimers(); });

const none: Reading<never> = { s: 'no', why: { w: 'unreachable' } };
const failed = (...names: string[]): Reading<HubFigure> => ({ s: 'ok', v: { v: names.length, form: { as: 'number', unit: '' }, names } });
const sources = (more: Partial<TileSources>): TileSources => ({
  own: () => none, page: () => none, number: () => none, list: () => none, state: () => none, computerNumber: () => none, computerList: () => none, computerState: () => none, button: () => none, open: () => null, ...more,
});
const draw = (tile: TileDoc, more: Partial<TileSources>, shape?: TileProps['shape']) => render(<Tile tile={tile} sources={sources(more)} shape={shape} onAct={() => undefined} />);

describe('a count the API stops at', () => {
  const unread: TileDoc = { id: 'tile-1', title: 'Unread', number: { reads: { hub: 'notifications.unread' }, as: 'default', unit: '', before: 'none', better: 'none', line: 'none' } } as TileDoc;
  const at = (more: Partial<HubFigure>): Partial<TileSources> => ({ number: () => ({ s: 'ok', v: { v: 99, form: { as: 'number', unit: '' }, ...more } }) });
  it.each([undefined, 'strip', 'compact'] as const)('is drawn as 99+, and an exact 99 as 99 (%s)', (shape) => {
    const { unmount } = draw(unread, at({ atLeast: true }), shape);
    expect(screen.getAllByText('99+').length).toBeGreaterThan(0);
    expect(screen.queryByText('99')).toBeNull();
    unmount();
    draw(unread, at({}), shape);
    expect(screen.queryByText('99+')).toBeNull();
  });
  it('has its plus at the number, not behind the unit, also over a meter; the full length has none', () => {
    const { container, unmount } = draw({ ...unread, number: { ...(unread as unknown as { number: object }).number, unit: 'unread' } } as TileDoc, at({ atLeast: true }));
    expect(container.textContent).toContain('99+\u00a0unread');
    unmount();
    const meter = draw({ id: 'tile-1', title: 'Unread', meter: { reads: { hub: 'notifications.unread' }, as: 'default', unit: '', most: 200, warn: 'none', danger: 'none' } } as TileDoc, at({ atLeast: true }));
    expect(screen.getByRole('meter').getAttribute('aria-label') ?? '').toMatch(/99\+.*200(?!\+)/);
    expect(meter.container.textContent).toContain('99+');
  });
});

describe('the programs that failed', () => {
  const plain = { as: 'default', unit: '' } as const;
  const number: TileDoc = { id: 'tile-1', title: 'What failed', number: { reads: { computer: 'own-1', reads: 'programs.failed' }, ...plain, before: 'none', better: 'down', line: 'none' } };
  const rows: TileDoc = { id: 'tile-1', title: 'Computers', computers: { rows: [{ name: 'Live', computer: 'own-1' }], reads: ['programs.failed', 'cpu'] } };
  it.each([undefined, 'strip', 'compact'] as const)('stand by name under their number (%s)', (shape) => {
    draw(number, { computerNumber: () => failed('worker', 'mailer') }, shape);
    expect(screen.getByText('worker, mailer')).toBeInTheDocument();
  });
  it('more than there is room for are counted', () => {
    draw(number, { computerNumber: () => failed('a', 'b', 'c', 'd', 'e', 'f') });
    expect(screen.getByText('a, b, c, d, And 2 more')).toBeInTheDocument();
  });
  it('stand in the row of their computer', () => {
    draw(rows, { computerNumber: (_, what) => (what === 'programs.failed' ? failed('worker') : { s: 'ok', v: { v: 12, form: { as: 'percent', unit: '' }, most: 100 } }) });
    const row = screen.getByRole('row', { name: /Live/ });
    expect(within(row).getByText('worker')).toBeInTheDocument();
    // "1 worker" read as a count of workers: where every name is there, the count is not.
    expect(within(row).queryByText('1')).toBeNull();
    expect(row).toHaveTextContent(/Needs a look/);
  });
  it('in a row with too little room for all of them the count stands before the first names', () => {
    draw(rows, { computerNumber: (_, what) => (what === 'programs.failed' ? failed('a', 'b', 'c') : { s: 'ok', v: { v: 12, form: { as: 'percent', unit: '' }, most: 100 } }) });
    const row = screen.getByRole('row', { name: /Live/ });
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(within(row).getByText('a, b, And 1 more')).toBeInTheDocument();
  });
  it('none failed: 0, and no name', () => {
    const { container } = draw(number, { computerNumber: () => failed() });
    expect(container.textContent).toContain('0');
    expect(container.textContent).not.toContain(',');
  });
});

describe('today in a plan', () => {
  const plan = [{ day: 'Thursday', who: 'Ada', on: '2026-12-24' }, { day: 'Friday', who: 'Ben', on: '2026-12-25' }, { day: 'Saturday', who: 'Eve', on: '2026-12-26' }];
  const own = (): Reading<unknown> => ({ s: 'ok', v: { plan } });
  const from = { from: 'own-1', field: 'plan' };
  const table = (field: 'day' | 'on', as: 'text' | 'time'): TileDoc => ({ id: 'tile-1', title: 'Who feeds', table: { rows: from, show: 7, columns: [{ head: 'Who', field: 'who', as: 'text', unit: '' }, { head: 'Day', field, as, unit: '' }] } });
  it.each([['day', 'text'], ['on', 'time'], ['on', 'text']] as const)('one row of a table says it, in words and to a screen reader (%s as %s)', (field, as) => {
    draw(table(field, as), { own });
    const row = screen.getByText('Today').closest('tr')!;
    expect(row).toHaveTextContent('Ben');
    expect(row).toHaveAttribute('aria-current', 'date');
    expect(document.querySelectorAll('[aria-current="date"]')).toHaveLength(1);
  });
  it('one row of a list says it', () => {
    draw({ id: 'tile-1', title: 'Who feeds', list: { rows: { ...from, name: 'day', small: 'who', state: 'none', link: 'none' }, show: 7 } }, { own });
    expect(screen.getByText('Today').closest('li')).toHaveTextContent('Friday');
  });
  it('a clock time stays in one piece on a narrow card, words may break', () => {
    const { container } = draw({ id: 'tile-1', title: 'Today', table: { rows: { from: 'own-1', field: 'on' }, show: 5, columns: [{ head: 'When', field: 'at', as: 'text', unit: '' }, { head: 'What', field: 'what', as: 'text', unit: '' }] } }, { own: () => ({ s: 'ok', v: { on: [{ at: '11:00', what: 'Books/films' }] } }) });
    expect(container.querySelector('tbody th')!.innerHTML).not.toContain('<wbr>');
    expect(container.querySelector('tbody td')!.innerHTML).toContain('<wbr>');
  });
  it('a date alone is written with its weekday, without a clock time, and with its year only when that is another one', () => {
    const old = draw(table('on', 'time'), { own: () => ({ s: 'ok', v: { plan: [{ day: 'x', who: 'Ada', on: '2025-12-24' }, { day: 'x', who: 'Ben', on: '2026-12-25' }] } }) });
    expect(old.container.textContent).toContain('Dec 24, 2025');
    old.unmount();
    const { container } = draw(table('on', 'time'), { own });
    expect(container.textContent).toContain('Fri, Dec 25');
    expect(container.textContent).not.toContain('2026');
    expect(container.textContent).not.toMatch(/\d:\d\d/);
    expect(container.querySelector('time')).toHaveAttribute('datetime', '2026-12-24');
  });
});
