// drawn: what the window tells the kit's Dialog while its request is out is a prop of the drawn window
// Vitest: the window of Rename or move while its request is out. Leaving then (Back) would let the answer throw away code typed
// at the old place, so the window holds the page until the answer is there. Replaced: the kit's Dialog, whose guard this feeds;
// the move's hold is the real one, its read-backs are counted and one case frees it.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { CoreQueryProvider } from '@core';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';
import type * as Data from './data';

const seen = vi.hoisted(() => [] as Array<{ dirty: boolean; busy: boolean }>);
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  Dialog: ({ dirty, busy, onPrimary, children }: { dirty: boolean; busy: boolean; onPrimary: () => void; children: unknown }) => {
    seen.push({ dirty, busy });
    return <div><button type="button" onClick={onPrimary}>send</button>{children as never}</div>;
  },
}));
const hold = vi.hoisted(() => ({ reads: 0, freed: false }));
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return { ...data, useMove: () => {
    const m = data.useMove();
    return { ...m, held: () => (hold.freed ? [] : m.held()), readBack: () => { hold.reads++; return hold.freed ? Promise.resolve(true) : m.readBack(); } };
  } };
});
import { MoveScript } from './parts/MoveScript';

beforeEach(() => { hold.reads = 0; hold.freed = false; });

it('holds the page while the request is out', async () => {
  boot({ realm: R1 });
  let answer: () => void = () => undefined;
  const out = new Promise<void>((done) => { answer = done; });
  onFetch(async () => { await out; return { status: 200, body: { moved: true } }; });
  setTarget(TARGET);
  const item = { id: 'atlas.1111~a.ts', compId: TARGET.container.id, path: 'default/1/a.ts', name: 'A', route: '/a', pattern: '/a', served: true } as never;
  const comp = { id: TARGET.container.id, name: 'atlas', handle: 'atlas.1111', state: 'on', rows: [], aliases: [] } as never;
  render(<MoveScript item={item} comp={comp} unsaved={false} onClose={() => undefined} onMoved={() => undefined} onFound={() => undefined} />, { wrapper: CoreQueryProvider });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'b' } });
  await act(async () => { screen.getByRole('button', { name: 'send' }).click(); for (let i = 0; i < 10; i++) await settle(); });
  expect(seen.at(-1)).toEqual({ dirty: true, busy: true });
  await act(async () => { answer(); for (let i = 0; i < 10; i++) await settle(); });
  expect(seen.at(-1)?.busy).toBe(false);
});

it('a lost answer: the script at its new place is no other script, and the window ends once the page names that place', async () => {
  boot({ realm: R1 });
  let lose: () => void = () => undefined;
  const out = new Promise<void>((done) => { lose = done; });
  onFetch(async () => { await out; throw new TypeError('Failed to fetch'); });
  setTarget(TARGET);
  const item = { id: 'atlas.1111~a.ts', compId: TARGET.container.id, path: 'default/1/a.ts', name: 'A', route: '/a', pattern: '/a', served: true } as never;
  const comp = (rows: string[]) => ({ id: TARGET.container.id, name: 'atlas', handle: 'atlas.1111', state: 'on', rows: rows.map((path) => ({ path })), aliases: [] }) as never;
  const close = vi.fn();
  const at = (rows: string[], moved: boolean) => <MoveScript item={item} comp={comp(rows)} unsaved={false} moved={moved} onClose={close} onMoved={() => undefined} onFound={() => undefined} />;
  const { rerender } = render(at(['default/1/a.ts'], false), { wrapper: CoreQueryProvider });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'b' } });
  await act(async () => { screen.getByRole('button', { name: 'send' }).click(); for (let i = 0; i < 10; i++) await settle(); });
  // The list is quicker than the answer: the window waits for it, and blames nobody for the address.
  rerender(at(['default/1/b.ts'], true));
  expect(screen.queryByText(/already used/)).toBeNull();
  expect(close).not.toHaveBeenCalled();
  await act(async () => { lose(); for (let i = 0; i < 10; i++) await settle(); });
  expect(screen.queryByText(/already used/)).toBeNull();
  expect(close).toHaveBeenCalled();
  // The held request is asked about once more: left alone it would lock a later script at the old place.
  expect(hold.reads).toBe(1);
});

it('Check again once the held request was freed elsewhere: the window ends, it never offers the name again', async () => {
  boot({ realm: R1 });
  onFetch(async () => { throw new TypeError('Failed to fetch'); });
  setTarget(TARGET);
  const item = { id: 'atlas.1111~a.ts', compId: TARGET.container.id, path: 'default/1/a.ts', name: 'A', route: '/a', pattern: '/a', served: true } as never;
  const comp = (rows: string[]) => ({ id: TARGET.container.id, name: 'atlas', handle: 'atlas.1111', state: 'on', rows: rows.map((path) => ({ path })), aliases: [] }) as never;
  const close = vi.fn();
  const at = (rows: string[]) => <MoveScript item={item} comp={comp(rows)} unsaved={false} onClose={close} onMoved={() => undefined} onFound={() => undefined} />;
  const { rerender } = render(at(['default/1/a.ts']), { wrapper: CoreQueryProvider });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'b' } });
  await act(async () => { screen.getByRole('button', { name: 'send' }).click(); for (let i = 0; i < 10; i++) await settle(); });
  hold.freed = true;
  rerender(at(['default/1/b.ts']));
  expect(close).not.toHaveBeenCalled();
  await act(async () => { screen.getByRole('button', { name: /Check again/ }).click(); for (let i = 0; i < 10; i++) await settle(); });
  expect(close).toHaveBeenCalled();
});
