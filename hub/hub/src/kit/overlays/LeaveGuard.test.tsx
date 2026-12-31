// LeaveGuard: while active, leaving the path is held and handed to onBlock (proceed leaves, reset stays); inactive
// or without a router it holds nothing; a same-path search change and a same-path Back pass, and the Drawer's
// deliberate-close token is left for the Drawer. Without onBlock the kit's own question asks.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useGo } from '../nav';
import { LeaveGuard } from './LeaveGuard';
import { allowNextNavigation, takeAllowedNavigation } from './shared';
import words from './strings.en.json';

async function inRouter(Component: () => ReactElement, path = '/board') {
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

describe('LeaveGuard', () => {
  it('active: leaving the path is held; proceed leaves, reset stays', async () => {
    let held: { proceed: () => void; reset: () => void } | null = null;
    const onBlock = vi.fn((proceed: () => void, reset: () => void) => { held = { proceed, reset }; });
    const router = await inRouter(() => <LeaveGuard active onBlock={onBlock} />);
    await act(async () => { void router.navigate({ to: '/keys' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(router.state.location.pathname).toBe('/board');
    await act(async () => { held!.reset(); await new Promise((r) => setTimeout(r, 10)); });
    expect(router.state.location.pathname).toBe('/board');
    await act(async () => { void router.navigate({ to: '/keys' as never }); await new Promise((r) => setTimeout(r, 10)); });
    await act(async () => { held!.proceed(); await new Promise((r) => setTimeout(r, 10)); });
    expect(router.state.location.pathname).toBe('/keys');
  });
  it('a same-path search change passes; inactive holds nothing', async () => {
    const onBlock = vi.fn();
    const router = await inRouter(() => <LeaveGuard active onBlock={onBlock} />);
    await act(async () => { void router.navigate({ to: '/board' as never, search: { b: '2' } as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(onBlock).not.toHaveBeenCalled();
    const off = vi.fn();
    const r2 = await inRouter(() => <LeaveGuard active={false} onBlock={off} />);
    await act(async () => { void r2.navigate({ to: '/keys' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(off).not.toHaveBeenCalled();
    expect(r2.state.location.pathname).toBe('/keys');
  });
  it('a same-path Back passes and leaves the deliberate-close token unread; Back to another path is held', async () => {
    const onBlock = vi.fn();
    const router = await inRouter(() => <LeaveGuard active onBlock={onBlock} />);
    await act(async () => { void router.navigate({ to: '/board' as never, search: { edit: '1' } as never }); await new Promise((r) => setTimeout(r, 10)); });
    allowNextNavigation();
    await act(async () => { router.history.back(); await new Promise((r) => setTimeout(r, 10)); });
    expect(onBlock).not.toHaveBeenCalled();
    expect(takeAllowedNavigation()).toBe(true);
    const r2 = await inRouter(() => <LeaveGuard active onBlock={onBlock} />, '/keys');
    await act(async () => { void r2.navigate({ to: '/board' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(onBlock).toHaveBeenCalledTimes(1);
  });
  it('without a router it renders nothing and holds nothing', () => {
    const { container } = render(<LeaveGuard active onBlock={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
});

// Without onBlock the guard asks by itself, in the side panel's words: a form that stands in the page.
describe('LeaveGuard without onBlock: the kit asks "Discard changes?"', () => {
  let form: { set: (s: { active?: boolean; saving?: boolean }) => void };
  function Form({ saving: startSaving = false }: { saving?: boolean }) {
    const [s, setS] = useState({ active: true, saving: startSaving });
    form = { set: (x) => setS((was) => ({ ...was, ...x })) };
    return <LeaveGuard active={s.active} saving={s.saving} />;
  }
  const leave = async (router: Awaited<ReturnType<typeof inRouter>>) => {
    await act(async () => { void router.navigate({ to: '/keys' as never }); await new Promise((r) => setTimeout(r, 10)); });
  };
  const at = (router: Awaited<ReturnType<typeof inRouter>>) => router.state.location.pathname;
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });

  it('Keep editing stays and asks again the next time; Discard leaves', async () => {
    const router = await inRouter(() => <Form />);
    await leave(router);
    expect(screen.getByRole('alertdialog', { name: words.discardAsk })).toBeInTheDocument();
    expect(at(router)).toBe('/board');
    fireEvent.click(screen.getByRole('button', { name: words.keepEditing }));
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(at(router)).toBe('/board');
    await leave(router);
    fireEvent.click(await screen.findByRole('button', { name: words.discard }));
    await settle();
    expect(at(router)).toBe('/keys');
  });

  it('nothing typed: no question', async () => {
    const router = await inRouter(() => <LeaveGuard active={false} />);
    await leave(router);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(at(router)).toBe('/keys');
  });

  it('while the change is being saved the way out waits: saved, it goes on with no question', async () => {
    const router = await inRouter(() => <Form saving />);
    await leave(router);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(at(router)).toBe('/board');
    act(() => form.set({ active: false, saving: false }));
    await settle();
    expect(at(router)).toBe('/keys');
  });

  it('params: a change of one of them on the same page asks too, another search value passes', async () => {
    const router = await inRouter(() => <LeaveGuard active params={['tab']} />, '/board?tab=settings');
    const go = (search: Record<string, string>) => act(async () => { void router.navigate({ to: '/board' as never, search: search as never }); await new Promise((r) => setTimeout(r, 10)); });
    await go({ tab: 'settings', q: 'x' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(router.state.location.search).toEqual({ tab: 'settings', q: 'x' });
    await go({ tab: 'ports' });
    expect(router.state.location.search).toEqual({ tab: 'settings', q: 'x' });
    fireEvent.click(await screen.findByRole('button', { name: words.discard }));
    await settle();
    expect(router.state.location.search).toEqual({ tab: 'ports' });
  });

  it('within: a path inside it keeps the form and passes, a path that only starts like it asks', async () => {
    const router = await inRouter(() => <LeaveGuard active within="/board" />);
    await act(async () => { void router.navigate({ to: '/board/new' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(at(router)).toBe('/board/new');
    await act(async () => { void router.navigate({ to: '/board' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(at(router)).toBe('/board');
    await act(async () => { void router.navigate({ to: '/boards' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(await screen.findByRole('alertdialog', { name: words.discardAsk })).toBeInTheDocument();
    expect(at(router)).toBe('/board');
  });

  it('two forms on one page: one question for both, and the next way out asks again', async () => {
    const router = await inRouter(() => <><LeaveGuard active /><LeaveGuard active /></>);
    await leave(router);
    fireEvent.click(await screen.findByRole('button', { name: words.keepEditing }));
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(at(router)).toBe('/board');
    await leave(router);
    fireEvent.click(await screen.findByRole('button', { name: words.discard }));
    await settle();
    expect(at(router)).toBe('/keys');
    // The yes was for that step only.
    await act(async () => { void router.navigate({ to: '/board' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(await screen.findByRole('alertdialog', { name: words.discardAsk })).toBeInTheDocument();
    expect(at(router)).toBe('/keys');
  });

  it('two forms, the first one saved while the way out waits: the other still asks', async () => {
    const router = await inRouter(() => <><Form saving /><LeaveGuard active /></>);
    await leave(router);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    act(() => form.set({ active: false, saving: false }));
    await settle();
    expect(await screen.findByRole('alertdialog', { name: words.discardAsk })).toBeInTheDocument();
    expect(at(router)).toBe('/board');
  });

  it('a guard with a question of its own is not answered by the kit\'s Discard', async () => {
    const onBlock = vi.fn();
    const router = await inRouter(() => <><LeaveGuard active /><LeaveGuard active onBlock={onBlock} /></>);
    await leave(router);
    // The kit's guard stands first on the page, so its question comes first; its Discard then meets the page's own guard.
    fireEvent.click(await screen.findByRole('button', { name: words.discard }));
    await settle();
    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(at(router)).toBe('/board');
  });

  it('a trip whose page is gone (deleted here) is not asked', async () => {
    let go: ReturnType<typeof useGo> = () => undefined;
    const router = await inRouter(() => { go = useGo(); return <LeaveGuard active />; });
    act(() => go('/keys', { gone: true }));
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(at(router)).toBe('/keys');
  });

  it.each([
    ['another page', 'the kit', { to: '/keys', search: {} }],
    ['the same page without its value', 'the kit', { to: '/board', search: {} }],
    ['another page', 'the page', { to: '/keys', search: {} }],
    ['the same page without its value', 'the page', { to: '/board', search: {} }],
  ])('a form that empties itself and goes to %s in one press (%s would ask): it goes, with no question, and the next step works', async (_, who, target) => {
    const onBlock = vi.fn();
    let press: () => void = () => undefined;
    const router = await inRouter(() => {
      const [dirty, setDirty] = useState(true);
      press = () => { setDirty(false); void router.navigate(target as never); };
      return <LeaveGuard active={dirty} params={['details']} {...(who === 'the page' ? { onBlock } : {})} />;
    }, '/board?details=1');
    await act(async () => { press(); await new Promise((r) => setTimeout(r, 10)); });
    await settle();
    expect(router.state.location.pathname).toBe(target.to);
    expect(router.state.location.search).toEqual({});
    expect(onBlock).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await act(async () => { void router.navigate({ to: '/files' as never }); await new Promise((r) => setTimeout(r, 10)); });
    expect(at(router)).toBe('/files');
  });

  it('one form empties itself and goes elsewhere in one press, another on the page still has text: that one asks', async () => {
    let press: () => void = () => undefined;
    const router = await inRouter(() => {
      const [first, setFirst] = useState(true);
      press = () => { setFirst(false); void router.navigate({ to: '/keys' as never }); };
      return <><LeaveGuard active={first} /><LeaveGuard active /></>;
    });
    await act(async () => { press(); await new Promise((r) => setTimeout(r, 10)); });
    await settle();
    expect(at(router)).toBe('/board');
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: words.discard })); await new Promise((r) => setTimeout(r, 10)); });
    expect(at(router)).toBe('/keys');
  });

  it('a guard keeps its registration from draw to draw; once gone it holds no Back that began before', async () => {
    const router = await inRouter(() => <Form />);
    const asked = () => (router.history as unknown as { _getBlockers: () => { blockerFn: (a: object) => Promise<boolean> }[] })._getBlockers();
    const [guard] = asked();
    await act(async () => { form.set({ saving: true }); });
    expect(asked()).toEqual([guard]);
    expect(asked()[0]).toBe(guard);
    await act(async () => { form.set({ active: false }); });
    expect(asked()).toEqual([]);
    const here = router.history.location;
    let answer: boolean | 'no answer' = 'no answer';
    void guard!.blockerFn({ currentLocation: here, nextLocation: { ...here, pathname: '/keys', href: '/keys' }, action: 'BACK' }).then((held) => { answer = held; });
    await waitFor(() => expect(answer).toBe(false));
  });

  it('while the change is being saved the way out waits: refused, the question comes', async () => {
    const router = await inRouter(() => <Form saving />);
    await leave(router);
    act(() => form.set({ saving: false }));
    expect(await screen.findByRole('alertdialog', { name: words.discardAsk })).toBeInTheDocument();
    expect(at(router)).toBe('/board');
  });
});
