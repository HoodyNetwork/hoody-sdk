// The annotation form: a page's literal slot props, its blocks named beside them, and a theme's arrangement. The
// templates drop a slot prop whose block the arrangement leaves out and order a DetailPage's tabs by its `tabs`
// slot; with no arrangement (FULL) everything is as given. The page hook reads the screens (FULL without a theme).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFull } from '../theme/v3/documents';
import { arrangeTabs, keepSlot, placed, type ArrangedSlots } from './annotate';
import { ArrangementProvider, arrangementTestSeam, usePageArrangement } from './composed/pageArrangement';
import { DetailPage, TablePage } from './Layouts';
import { ListDetailPage } from './ListDetailPage';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const arr = (slots: Record<string, string[]>): ArrangedSlots => ({ slots: Object.fromEntries(Object.entries(slots).map(([k, ids]) => [k, ids.map((block) => ({ block }))])) });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
    unobserve() {}
  });
});
afterEach(() => {
  cleanup();
  arrangementTestSeam.set(null);
  vi.unstubAllGlobals();
});

async function show(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('the pure rules', () => {
  it('placed: any slot; no arrangement draws everything', () => {
    expect(placed(null, 'x.a')).toBe(true);
    expect(placed(arr({ notice: ['x.a'] }), 'x.a')).toBe(true);
    expect(placed(arr({ notice: [] }), 'x.a')).toBe(false);
  });
  it('keepSlot: only a slot whose block is named and left out goes; own keys only', () => {
    const a = arr({ faq: [] });
    expect(keepSlot('v', 'faq', a, { faq: 'x.faq' })).toBeUndefined();
    expect(keepSlot('v', 'faq', a, undefined)).toBe('v');
    expect(keepSlot('v', 'faq', null, { faq: 'x.faq' })).toBe('v');
    expect(keepSlot('v', 'toString', a, {})).toBe('v');
  });
  it('arrangeTabs: the slot order, a tab without a block keeps its place, a left-out tab goes', () => {
    const tabs = [{ id: 'a', block: 'x.a' }, { id: 'free' }, { id: 'b', block: 'x.b' }, { id: 'c', block: 'x.c' }];
    expect(arrangeTabs(tabs, null)).toBe(tabs);
    expect(arrangeTabs(tabs, arr({ tabs: ['x.c', 'x.a'] }))!.map((t) => t.id)).toEqual(['c', 'free', 'a']);
    expect(arrangeTabs(tabs, arr({ tabs: [] }))!.map((t) => t.id)).toEqual(['free']);
  });
});

describe('the templates', () => {
  const faq = { items: [{ id: 'q1', q: 'What is it?', a: 'A test.' }] } as never;
  /** The page's questions stand behind the "?" of its head. */
  const questions = () => document.querySelector('[data-faq-folded="q1"]');
  it('TablePage: notice, stats, table and questions as given without an arrangement; each named one left out goes', async () => {
    const page = (a: ArrangedSlots | null) => () => (
      <TablePage header={{ title: 'Things' }} notice={<p>the notice</p>} stats={<p>the stats</p>} faq={faq} arrangement={a} blocks={{ notice: 'x.notice', stats: 'x.stats', children: 'x.table', faq: 'x.faq' }}>
        <p>the table</p>
      </TablePage>
    );
    await show(page(null));
    for (const t of ['the notice', 'the stats', 'the table']) expect(screen.queryByText(t), t).not.toBeNull();
    expect(questions()).not.toBeNull();
    cleanup();
    await show(page(arr({ table: ['x.table'], notice: ['x.notice'] })));
    expect(screen.queryByText('the notice')).not.toBeNull();
    expect(screen.queryByText('the table')).not.toBeNull();
    expect(screen.queryByText('the stats')).toBeNull();
    expect(questions()).toBeNull();
  });
  it('DetailPage: the tabs follow the arrangement; a left-out banner goes', async () => {
    const tabs = [
      { id: 'overview', label: 'Overview', content: <p>o</p>, block: 'x.tab-overview' },
      { id: 'ports', label: 'Ports', content: <p>p</p>, block: 'x.tab-ports' },
      { id: 'mine', label: 'Mine', content: <p>m</p> },
    ];
    const page = (a: ArrangedSlots | null) => () => <DetailPage header={{ title: 'atlas' }} banner={<p>the banner</p>} tabs={tabs} arrangement={a} blocks={{ banner: 'x.banner' }} />;
    const names = () => screen.getAllByRole('tab').map((t) => t.textContent);
    await show(page(null));
    expect(names()).toEqual(['Overview', 'Ports', 'Mine']);
    expect(screen.queryByText('the banner')).not.toBeNull();
    cleanup();
    await show(page(arr({ tabs: ['x.tab-ports'] })));
    expect(names()).toEqual(['Ports', 'Mine']);
    expect(screen.queryByText('the banner')).toBeNull();
  });
  it('ListDetailPage: a left-out questions block goes; the list stays when placed', async () => {
    const page = (a: ArrangedSlots | null) => () => <ListDetailPage header={{ title: 'Things' }} list={<p>the list</p>} faq={faq} detail={null} arrangement={a} blocks={{ list: 'x.list', faq: 'x.faq' }} />;
    await show(page(null));
    expect(questions()).not.toBeNull();
    cleanup();
    await show(page(arr({ list: ['x.list'] })));
    expect(screen.queryByText('the list')).not.toBeNull();
    expect(questions()).toBeNull();
  });
});

describe('usePageArrangement', () => {
  const FULL = buildFull() as O;
  const wrap = (pages: O | null) => ({ wrapper: ({ children }: { children: ReactNode }) => (pages ? <ArrangementProvider pages={pages}>{children}</ArrangementProvider> : <>{children}</>) });
  it("FULL without a theme: the page's own view, FULL's screens, nests resolved, hand-written screens null", () => {
    const { result } = renderHook(() => usePageArrangement('computers'), wrap(null));
    expect(result.current.view).toBe('computers');
    const item = result.current.screen('computers', 'item')!;
    expect(item.nested.detail!.slots.tabs!.map((x) => x.block)).toEqual(FULL.layout.pages.computers.views.computers.item.nested.detail.slots.tabs.map((x: O) => x.block));
    expect(renderHook(() => usePageArrangement('programs').screen('ports', 'main')).result.current).toBeNull();
    expect(renderHook(() => usePageArrangement('programs').screen('running', 'main')!.nested.detail).result.current).not.toBeNull();
  });
  it("a theme's pages (provider or the test seam), its \"default\"s read as FULL's", () => {
    const pages = JSON.parse(JSON.stringify(FULL.layout.pages)) as O;
    pages.computers.view = 'servers';
    pages.computers.views.computers.item.nested.detail = 'default';
    pages.computers.views.computers.table.slots.faq = [];
    const r = renderHook(() => usePageArrangement('computers'), wrap(pages)).result.current;
    expect(r.view).toBe('servers');
    expect(placed(r.screen('computers', 'table'), 'computers.faq')).toBe(false);
    expect(r.screen('computers', 'item')!.nested.detail).toEqual(renderHook(() => usePageArrangement('computers')).result.current.screen('computers', 'item')!.nested.detail);
    arrangementTestSeam.set(pages);
    expect(renderHook(() => usePageArrangement('computers')).result.current.view).toBe('servers');
  });
});
