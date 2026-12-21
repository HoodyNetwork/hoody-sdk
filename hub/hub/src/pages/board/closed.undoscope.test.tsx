// Vitest: Closed Boards › Remove, then the toast's Undo. The entry is the realm's it was removed in: after a realm switch
// the Undo puts nothing back (putBack would write into the realm shown then) and says so; in the same realm it puts the
// entry back.
import { bootFixtureCore, CoreQueryProvider, FIXTURE_REALM, fixtureWorld } from '@core';
import { setRealm } from '@core/ctx';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClosedBoardsApi } from './closed';
import { newBoard } from './model/boards';
import type { ClosedBoard } from './model/history';
import { ClosedBoardsDialog, useOneAtATime } from './parts/ClosedBoardsDialog';
import strings from './strings.en.json';

const S = strings as Record<string, string>;
const toasts = vi.hoisted(() => [] as Array<{ title: string; action?: { label: string; onAction: () => void } }>);
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: { title: string }) => { toasts.push(c); return 'toast-1'; } }));

const OTHER_REALM = fixtureWorld.realms.map((r) => r.id).find((id) => id !== FIXTURE_REALM) as string;
const entry: ClosedBoard = { cid: 'c1', closedAt: 1_700_000_000_000, board: newBoard(() => 0.5, [], 'Ops') };

function Host({ closed }: { closed: ClosedBoardsApi }) {
  const one = useOneAtATime();
  return <ClosedBoardsDialog isOpen onClose={() => {}} closed={closed} fullReason={null} nameOf={(e) => e.board.name} one={one} sayRestore={() => {}} />;
}

function api(): ClosedBoardsApi & { putBack: ReturnType<typeof vi.fn> } {
  return {
    entries: [entry],
    close: vi.fn(),
    restore: vi.fn(),
    remove: vi.fn(async () => entry),
    putBack: vi.fn(async () => ({ cid: 'c2' })),
    clear: vi.fn(),
  } as unknown as ClosedBoardsApi & { putBack: ReturnType<typeof vi.fn> };
}

async function removeOne(closed: ClosedBoardsApi) {
  render(<CoreQueryProvider><Host closed={closed} /></CoreQueryProvider>);
  await userEvent.click(await screen.findByRole('button', { name: S['closed.removeName']!.replace('{{name}}', 'Ops') }));
  const toast = toasts.find((x) => x.title === S['closed.removed']!.replace('{{name}}', 'Ops'));
  expect(toast?.action?.label).toBe(S['undo.label']);
  return toast!;
}

beforeEach(() => { bootFixtureCore({ rules: [] }); toasts.length = 0; });
afterEach(cleanup);

describe('Closed Boards: Remove, its Undo and the realm', () => {
  it('after a realm switch the Undo puts nothing back, and says so', async () => {
    const closed = api();
    const toast = await removeOne(closed);
    await act(async () => { setRealm(OTHER_REALM); });
    await act(async () => { toast.action!.onAction(); await Promise.resolve(); });
    expect(closed.putBack).not.toHaveBeenCalled();
    expect(toasts.map((x) => x.title)).toContain(S['closed.notPutBack']!.replace('{{name}}', 'Ops'));
  });
  it('in the same realm the Undo puts the entry back', async () => {
    const closed = api();
    const toast = await removeOne(closed);
    await act(async () => { toast.action!.onAction(); await Promise.resolve(); });
    expect(closed.putBack).toHaveBeenCalledWith(entry);
  });
});
