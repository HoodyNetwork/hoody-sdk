// Vitest: Add a program › a web address opened in a running computer's own browser. An answer that comes after the
// picker closed (Esc, another Board) places no tile: the slot may hold another one by then. An answer while it is
// open places the browser tile, as before.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from './computers';
import type { OutsideResult } from './parts/outside';
import { Picker } from './parts/Picker';

vi.mock('../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));
const outside = vi.hoisted(() => ({ answer: null as null | ((r: OutsideResult) => void) }));
vi.mock('./parts/outside', async (orig) => ({
  ...(await orig<object>()),
  openOutside: () => new Promise<OutsideResult>((r) => { outside.answer = r; }),
}));

beforeEach(() => { bootFixtureCore({ rules: [] }); outside.answer = null; });
afterEach(cleanup);

const pc = { id: 'c1', name: 'atlas', project_id: 'p1', server_name: 'n12', status: 'running' } as BoardComputer;

async function openAddress(onPick: () => void) {
  const user = userEvent.setup();
  const r = render(
    <CoreQueryProvider>
      <Picker computers={[pc]} failed={false} complete onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={onPick} />
    </CoreQueryProvider>,
  );
  await user.type(await screen.findByRole('searchbox'), 'https://example.com/page');
  await user.click(await screen.findByRole('row', { name: /example\.com/ }));
  expect(outside.answer).not.toBeNull();
  return r;
}

describe('the outside browser: a late answer', () => {
  it('after the picker closed: no tile is placed', async () => {
    const onPick = vi.fn();
    const r = await openAddress(onPick);
    r.unmount();
    await act(async () => { outside.answer!('opened'); await Promise.resolve(); });
    expect(onPick).not.toHaveBeenCalled();
  });

  it('while it is open: the browser tile is placed', async () => {
    const onPick = vi.fn();
    await openAddress(onPick);
    await act(async () => { outside.answer!('opened'); await Promise.resolve(); });
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ program: 'browser', computer: 'c1', view: 'display' }));
  });
});
