// Vitest: Change session through the real picker. Its session rows give the program's start view, which the picker says
// it filled in itself: the tile then keeps its own view and parameters. A view the person chose (the whole Notes app)
// replaces the tile's.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import type { Tile, TileRef } from '../model/boards';
import S from '../strings.en.json';
import { changedPick } from './changePick';
import { Picker, type PickHow, type PickerStep } from './Picker';

vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));
beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(cleanup);

const pc = { id: 'c1', name: 'atlas', project_id: 'p1', server_name: 'n12', status: 'running' } as BoardComputer;
const page: TileRef = { project: 'p1', computer: 'c1', program: 'notes', session: 1, view: 'node', params: { userId: 'u'.repeat(24), nodeId: 'n'.repeat(24) } };

function change(step: PickerStep, start: { step: PickerStep; computer?: string; program?: 'notes' }) {
  const got: Tile[] = [];
  const onPick = (x: Tile, how?: PickHow) => { got.push(changedPick(page, x, step, how)); };
  render(
    <CoreQueryProvider>
      <Picker computers={[pc]} failed={false} complete onRetry={() => {}} recents={[]} known={[]} onBoard={[page]} realmName="Personal" onComputers={null} start={start} onPick={onPick} />
    </CoreQueryProvider>,
  );
  return got;
}

describe('Change session through the picker', () => {
  it('a new session of the same program keeps the tile\'s view and its parameters', async () => {
    const got = change('session', { step: 'session', computer: 'c1', program: 'notes' });
    await userEvent.click(await screen.findByRole('row', { name: new RegExp(S['picker.newSession']) }));
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ program: 'notes', computer: 'c1', view: 'node', params: page.params });
    expect((got[0] as { session: number }).session).not.toBe(1);
  });

  it('the whole Notes app, picked in Change program, opens the whole app', async () => {
    const got = change('program', { step: 'program', computer: 'c1', program: 'notes' });
    await userEvent.click(await screen.findByRole('row', { name: new RegExp('^' + S['program.notes']) }));
    await userEvent.click(await screen.findByRole('row', { name: new RegExp(S['picker.notes.whole']) }));
    expect(got).toHaveLength(1);
    expect(got[0]).not.toHaveProperty('params');
    expect((got[0] as { view?: string }).view).not.toBe('node');
  });

  it('the whole Notes app, picked in Change session after going back to Program, opens the whole app, not the tile\'s page', async () => {
    // Change session keeps the tile's view for a session the picker filled in itself; the whole app is a chosen view.
    const got = change('session', { step: 'program', computer: 'c1', program: 'notes' });
    await userEvent.click(await screen.findByRole('row', { name: new RegExp('^' + S['program.notes']) }));
    await userEvent.click(await screen.findByRole('row', { name: new RegExp(S['picker.notes.whole']) }));
    expect(got).toHaveLength(1);
    expect(got[0]).not.toHaveProperty('params');
    expect((got[0] as { view?: string }).view).not.toBe('node');
  });
});
