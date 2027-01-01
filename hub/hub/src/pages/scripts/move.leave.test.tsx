// drawn: what the window tells the kit's Dialog while its request is out is a prop of the drawn window
// Vitest: the window of Rename or move while its request is out. Leaving then (Back) would let the answer throw away code typed
// at the old place, so the window holds the page until the answer is there. Replaced: the kit's Dialog, whose guard this feeds.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CoreQueryProvider } from '@core';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';

const seen = vi.hoisted(() => [] as Array<{ dirty: boolean; busy: boolean }>);
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  Dialog: ({ dirty, busy, onPrimary, children }: { dirty: boolean; busy: boolean; onPrimary: () => void; children: unknown }) => {
    seen.push({ dirty, busy });
    return <div><button type="button" onClick={onPrimary}>send</button>{children as never}</div>;
  },
}));
import { MoveScript } from './parts/MoveScript';

it('holds the page while the request is out', async () => {
  boot({ realm: R1 });
  let answer: () => void = () => undefined;
  const out = new Promise<void>((done) => { answer = done; });
  onFetch(async () => { await out; return { status: 200, body: { moved: true } }; });
  setTarget(TARGET);
  const item = { id: 'atlas.1111~a.ts', compId: TARGET.container.id, path: 'default/1/a.ts', name: 'A', route: '/a', pattern: '/a', served: true } as never;
  const comp = { id: TARGET.container.id, name: 'atlas', handle: 'atlas.1111', state: 'on', rows: [], aliases: [] } as never;
  render(<MoveScript item={item} comp={comp} unsaved={false} onClose={() => undefined} onMoved={() => undefined} />, { wrapper: CoreQueryProvider });
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'b' } });
  await act(async () => { screen.getByRole('button', { name: 'send' }).click(); for (let i = 0; i < 10; i++) await settle(); });
  expect(seen.at(-1)).toEqual({ dirty: true, busy: true });
  await act(async () => { answer(); for (let i = 0; i < 10; i++) await settle(); });
  expect(seen.at(-1)?.busy).toBe(false);
});
