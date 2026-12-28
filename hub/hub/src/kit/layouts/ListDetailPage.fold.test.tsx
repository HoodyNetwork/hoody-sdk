// The list beside an open detail folds away and comes back by a grip on the line between the two: always seen, a press
// folds, a drag changes the width, and the page remembers both. Folded, a page that has pictures for its rows shows them as a
// narrow strip; another page keeps only the grip.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DetailHeader, ListDetailPage, useSelection } from './ListDetailPage';

const KEY = 'hub.v3.pane.things.fold';

function Page({ strip = true, focused = false, storageKey = 'things' }: { strip?: boolean; focused?: boolean; storageKey?: string }) {
  const [sel] = useSelection();
  return (
    <ListDetailPage
      storageKey={storageKey}
      header={{ title: 'Things' }}
      list={<p>the list</p>}
      listStrip={strip ? { groups: [[{ key: 'one', name: 'One', state: 'Idle', mark: null }]], selected: 'one', onPick: () => undefined } : undefined}
      focused={focused}
      detail={sel ? <DetailHeader title={sel} actions={<button type="button">Run</button>} /> : null}
    />
  );
}

async function mount(path: string, props: Parameters<typeof Page>[0] = {}) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Page {...props} /> }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}
const press = (el: HTMLElement) => act(async () => { fireEvent.click(el); });
const grip = (name: RegExp) => screen.getByRole('button', { name });

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the grip between the list and the detail', () => {
  it('stands on the line between them, not in the header', async () => {
    await mount('/?sel=atlas');
    const g = grip(/Hide list/);
    expect(g.closest('header')).toBeNull();
    expect(g.closest('[data-pane-edge]')?.querySelector('[role="separator"]')).not.toBeNull();
    expect(g).toHaveAttribute('aria-expanded', 'true');
  });

  it('folds and unfolds, stays the same button and keeps the keyboard', async () => {
    const router = await mount('/?sel=atlas');
    const g = grip(/Hide list/);
    g.focus();
    await press(g);
    expect(router.state.location.search).toMatchObject({ sel: 'atlas', list: '0' });
    expect(grip(/Show list/)).toBe(g);
    expect(document.activeElement).toBe(g);
    expect(g).toHaveAttribute('aria-expanded', 'false');
    await press(g);
    expect(router.state.location.search).toEqual({ sel: 'atlas' });
    expect(grip(/Hide list/)).toBe(g);
  });

  it('is remembered: the next visit starts folded, and unfolded again after a press', async () => {
    await mount('/?sel=atlas');
    await press(grip(/Hide list/));
    expect(localStorage.getItem(KEY)).toBe('1');
    cleanup();
    const router = await mount('/?sel=atlas');
    expect(grip(/Show list/)).toBeInTheDocument();
    await press(grip(/Show list/));
    expect(router.state.location.search).toEqual({ sel: 'atlas' });
    expect(localStorage.getItem(KEY)).toBeNull();
    cleanup();
    await mount('/?sel=atlas');
    expect(grip(/Hide list/)).toBeInTheDocument();
  });

  it('an address with list=0 folds this view only and remembers nothing', async () => {
    // This router reads a bare 0 as a number; the Hub's own keeps every value as its text.
    await mount('/?sel=atlas&list=%220%22');
    expect(grip(/Show list/)).toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('with nothing open there is no grip, and a remembered fold hides nothing', async () => {
    localStorage.setItem(KEY, '1');
    await mount('/');
    expect(screen.queryByRole('button', { name: /list/ })).toBeNull();
    expect(screen.getByText('the list')).toBeInTheDocument();
    expect(document.querySelector('[data-list-strip]')).toBeNull();
  });

  it('a drag that starts on it changes the width and does not fold', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() { /* the width never changes here */ } disconnect() { /* nothing held */ } unobserve() { /* nothing held */ } });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1400);
    await mount('/?sel=atlas');
    const g = grip(/Hide list/);
    const sep = screen.getByRole('separator');
    const before = Number(sep.getAttribute('aria-valuenow'));
    await act(async () => {
      fireEvent.pointerDown(g, { button: 0, clientX: 300, pointerId: 1 });
      fireEvent.pointerMove(window, { clientX: 340, pointerId: 1 });
      fireEvent.pointerUp(window, { clientX: 340, pointerId: 1 });
      fireEvent.click(g);
    });
    expect(Number(sep.getAttribute('aria-valuenow'))).toBe(before + 40);
    expect(grip(/Hide list/)).toBe(g);
  });
});

describe('the strip', () => {
  it('shows the page’s pictures only while the list is folded', async () => {
    await mount('/?sel=atlas');
    expect(screen.queryByRole('button', { name: 'One, Idle' })).toBeNull();
    await press(grip(/Hide list/));
    const strip = document.querySelector<HTMLElement>('[data-list-strip]')!;
    expect(within(strip).getByRole('button', { name: 'One, Idle' })).toBeInTheDocument();
    expect(strip).toHaveAccessibleName('Things');
  });

  it('a page without pictures keeps the grip alone', async () => {
    await mount('/?sel=atlas', { strip: false });
    await press(grip(/Hide list/));
    expect(document.querySelector('[data-list-strip]')).toBeNull();
    expect(grip(/Show list/)).toBeInTheDocument();
  });
});

describe('focused: the detail alone', () => {
  it('draws no grip, no strip and no page header, and Esc in the detail does not close it', async () => {
    const router = await mount('/?sel=atlas', { focused: true });
    expect(screen.queryByRole('button', { name: /list/ })).toBeNull();
    expect(document.querySelector('[data-list-strip]')).toBeNull();
    expect(document.querySelector('[data-detail-alone]')).not.toBeNull();
    await act(async () => { fireEvent.keyDown(screen.getByRole('button', { name: 'Run' }), { key: 'Escape' }); });
    expect(router.state.location.search).toEqual({ sel: 'atlas' });
  });
});
