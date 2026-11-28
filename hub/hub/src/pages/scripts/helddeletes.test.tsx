// Vitest: a script delete core holds (its answer lost) whose script the page does not list has its Check and Stop
// tracking on the page itself: the script's Settings tab, the only other place with them, cannot be opened once the
// script is gone, unreadable or on another computer, and the hold must never be left with no way to end it. A held
// delete of a listed script stays with that script. Check never offers Stop tracking by itself: only after it could
// not confirm the delete, and the dismiss names exactly that hold's row.
import { CoreQueryProvider, queryClient, type HeldRow, type Target } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, TARGET, type Call, type Reply } from '@core/test/env';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({ shown: null as unknown }));
vi.mock('@core', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return { ...real, fixtureModeActive: () => false, useCurrentComputer: () => world.shown };
});
const toasts = vi.hoisted(() => [] as Array<{ title: string; tone?: string }>);
vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: (typeof toasts)[number]) => { toasts.push(c); return 'k'; } }));
beforeEach(() => { toasts.length = 0; });
import { unlistedDeletes, useHeldDeletes, useRemove, type HeldDelete } from './data';
import { HeldDeletes } from './parts/HeldDeletes';
import strings from './strings.en.json';

const T1: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } } as Target;
const row = (hold: string, identity: unknown, target: Target | null = T1): HeldRow => ({ hold, at: 1, identity, target, account: 'a' }) as HeldRow;
const PATH = 'default/1/a.ts';

describe('which held deletes the page itself shows', () => {
  const held = [{ row: row('h1', { path: PATH }), managed: false }];
  it('a held delete of a script the page lists stays with that script', () => {
    expect(unlistedDeletes(held, [{ compId: 'c1', path: PATH }])).toEqual([]);
  });
  it('one whose script is not listed, is listed only on another computer, or when nothing is listed, is shown', () => {
    const want = [{ row: held[0]!.row, path: PATH, computer: 'c1', managed: false }];
    expect(unlistedDeletes(held, [{ compId: 'c1', path: 'default/1/b.ts' }])).toEqual(want);
    expect(unlistedDeletes(held, [{ compId: 'c2', path: PATH }])).toEqual(want);
    expect(unlistedDeletes(held, [])).toEqual(want);
  });
  it('a record with no computer is matched by path alone; one that names no path is always shown, with an empty path', () => {
    expect(unlistedDeletes([{ row: row('h2', { path: PATH }, null), managed: true }], [{ compId: 'c9', path: PATH }])).toEqual([]);
    const bare = row('h3', null, null);
    expect(unlistedDeletes([{ row: bare, managed: false }], [{ compId: 'c1', path: PATH }])).toEqual([{ row: bare, path: '', computer: null, managed: false }]);
  });
  it('a path sent without its folder root is compared under the root', () => {
    expect(unlistedDeletes([{ row: row('h4', { path: 'a.ts' }), managed: false }], [{ compId: 'c1', path: PATH }])).toEqual([]);
  });
});

describe('the notice', () => {
  const one: HeldDelete = { row: row('h1', { path: PATH }), path: PATH, computer: 'c1', managed: false };
  const stop = () => screen.queryByRole('button', { name: /stop tracking/i });
  it('names the script and its computer; before a Check there is no Stop tracking', () => {
    render(<HeldDeletes held={{ rows: [one], check: async () => false, dismiss: async () => false }} computers={[{ id: 'c1', name: 'atlas' }]} />);
    expect(screen.getByText(strings['heldDelete.title'].replace('{{path}}', 'a.ts').replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    expect(stop()).toBeNull();
  });
  it('a Check that could not confirm it says so and offers Stop tracking, which asks first and frees exactly that hold', async () => {
    const check = vi.fn(async () => false);
    const dismiss = vi.fn(async () => true);
    render(<HeldDeletes held={{ rows: [one], check, dismiss }} computers={[]} />);
    await userEvent.click(screen.getByRole('button', { name: /check/i }));
    expect(check).toHaveBeenCalledWith(one);
    expect(await screen.findByText(strings['heldDelete.kept'])).toBeInTheDocument();
    expect(toasts).toEqual([]);
    await userEvent.click(stop()!);
    expect(dismiss).not.toHaveBeenCalled();
    const confirm = await screen.findAllByRole('button', { name: /stop tracking/i });
    await userEvent.click(confirm[confirm.length - 1]!);
    await vi.waitFor(() => expect(dismiss).toHaveBeenCalledWith(one));
  });
  it('a Check that proved it says the script was deleted and offers no Stop tracking', async () => {
    render(<HeldDeletes held={{ rows: [one], check: async () => true, dismiss: async () => false }} computers={[]} />);
    await userEvent.click(screen.getByRole('button', { name: /check/i }));
    await vi.waitFor(() => expect(toasts).toEqual([{ title: strings['heldDelete.gone'].replace('{{path}}', 'a.ts'), tone: 'ok' }]));
    expect(stop()).toBeNull();
  });
  it('a record that names no script has Stop tracking only', async () => {
    const bare: HeldDelete = { row: row('u1', null, null), path: '', computer: null, managed: false };
    const dismiss = vi.fn(async () => true);
    render(<HeldDeletes held={{ rows: [bare], check: async () => false, dismiss }} computers={[]} />);
    expect(screen.getByText(strings['heldDelete.unnamedTitle'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^check/i })).toBeNull();
    await userEvent.click(stop()!);
    const confirm = await screen.findAllByRole('button', { name: /stop tracking/i });
    await userEvent.click(confirm[confirm.length - 1]!);
    await vi.waitFor(() => expect(dismiss).toHaveBeenCalledWith(bare));
  });
  it('no held delete, no notice', () => {
    const { container } = render(<HeldDeletes held={{ rows: [], check: async () => false, dismiss: async () => false }} computers={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// Through core's own change locks and read-back (the fake transport only at the fetch): the band's Check is core's
// read-back of exactly that send, its Stop tracking core's warned dismiss of exactly that row.
describe('the notice on the real core', () => {
  const A = 'default/1/a.ts';
  const B = 'default/1/b.ts';
  const flush = async (): Promise<void> => { for (let i = 0; i < 20; i++) await settle(); };
  const isDelete = (c: Call): boolean => c.url.includes('/exec/scripts/delete');
  /** The scripts the computer lists now. */
  let listed: string[] = [];
  let live!: { remove: ReturnType<typeof useRemove>; held: ReturnType<typeof useHeldDeletes> };
  function Live() {
    const remove = useRemove();
    // The page lists neither script (another folder is shown): both held deletes are the page's own to show.
    const held = useHeldDeletes([]);
    live = { remove, held };
    return <HeldDeletes held={held} computers={[]} />;
  }
  const lostDelete = async (path: string, opId: string): Promise<void> => {
    await act(async () => {
      await live.remove.mutateAsync({ compId: TARGET.container.id, path, ifRevision: 'r1', opId, keepCopy: false, target: TARGET as Target } as never).catch(() => undefined);
      await flush();
    });
  };
  const pathsHeld = (): string[] => live.held.rows.map((r) => r.path).sort();
  const press = async (name: RegExp, index = 0): Promise<void> => {
    await act(async () => { await userEvent.click(screen.getAllByRole('button', { name })[index]!); await flush(); });
  };

  beforeEach(() => {
    boot({ realm: R1 });
    queryClient.clear();
    world.shown = TARGET;
    setTarget(TARGET as Target);
    listed = [A, B];
    calls.length = 0;
    // Every delete's answer is lost; the list answers what the computer holds.
    onFetch((c: Call): Reply => {
      if (isDelete(c)) return { status: 0, network: true };
      if (c.url.includes('/exec/scripts/list')) return { status: 200, body: { scripts: listed.map((path) => ({ path })) } };
      return { status: 200, body: { data: {} } };
    });
  });

  it('a Check that cannot confirm, then Stop tracking asked and confirmed: exactly that hold goes, the other held delete stays', async () => {
    render(<Live />, { wrapper: CoreQueryProvider });
    await lostDelete(A, 'a0000000000000000000000000000001');
    await lostDelete(B, 'b0000000000000000000000000000002');
    expect(pathsHeld()).toEqual([A, B]);
    const other = live.held.rows.find((r) => r.path === B)!.row.hold;
    const at = live.held.rows.findIndex((r) => r.path === A);
    expect(screen.queryByRole('button', { name: /stop tracking/i })).toBeNull();
    // The computer still lists the script: the read-back proves nothing.
    await press(/check/i, at);
    expect(pathsHeld()).toEqual([A, B]);
    expect(await screen.findByText(strings['heldDelete.kept'])).toBeInTheDocument();
    // Only the checked hold offers Stop tracking; the kit asks first.
    expect(screen.getAllByRole('button', { name: /stop tracking/i })).toHaveLength(1);
    await press(/stop tracking/i);
    expect(pathsHeld()).toEqual([A, B]);
    const confirm = screen.getAllByRole('button', { name: /stop tracking/i });
    await act(async () => { await userEvent.click(confirm[confirm.length - 1]!); await flush(); });
    await vi.waitFor(() => expect(pathsHeld()).toEqual([B]));
    expect(live.remove.held().map((r) => r.hold)).toEqual([other]);
    // Nothing was sent again: the two deletes only.
    expect(calls.filter(isDelete)).toHaveLength(2);
  });

  it('a Check whose read-back shows the script gone frees that hold by proof: the row goes with no Stop tracking', async () => {
    render(<Live />, { wrapper: CoreQueryProvider });
    await lostDelete(A, 'a0000000000000000000000000000001');
    await lostDelete(B, 'b0000000000000000000000000000002');
    expect(pathsHeld()).toEqual([A, B]);
    const other = live.held.rows.find((r) => r.path === B)!.row.hold;
    // The first delete had gone through.
    listed = [B];
    await press(/check/i, live.held.rows.findIndex((r) => r.path === A));
    await vi.waitFor(() => expect(pathsHeld()).toEqual([B]));
    expect(toasts).toEqual([{ title: strings['heldDelete.gone'].replace('{{path}}', 'a.ts'), tone: 'ok' }]);
    expect(live.remove.held().map((r) => r.hold)).toEqual([other]);
    expect(screen.queryByRole('button', { name: /stop tracking/i })).toBeNull();
    expect(calls.filter(isDelete)).toHaveLength(2);
  });
});
