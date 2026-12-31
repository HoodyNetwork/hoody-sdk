// Vitest: the line "cedar is stopped" in Add a tile follows the computer: starting while it starts, gone once it runs.
// (The shared sample never lets cedar run, so this cannot be seen in the preview.)
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import { Picker } from './Picker';
import strings from '../strings.en.json';

vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));

const say = (key: 'tile.stoppedTitle' | 'tile.startingTitle' | 'tile.pausedTitle') => strings[key].replace('{{computer}}', 'cedar');
const at = (status: string) => (
  <CoreQueryProvider>
    <Picker
      computers={[{ id: 'c2', name: 'cedar', project_id: 'p1', server_name: 'n12', status } as BoardComputer]}
      failed={false} complete onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}}
      start={{ step: 'program', computer: 'c2' }}
    />
  </CoreQueryProvider>
);
const line = () => document.querySelector<HTMLElement>('[data-computer-start]');

beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(() => { cleanup(); });

it('stopped, then starting, then running: the line changes with it and is gone once it runs', async () => {
  const { rerender } = render(at('stopped'));
  await waitFor(() => expect(line()).toHaveTextContent(say('tile.stoppedTitle')));
  rerender(at('starting'));
  await waitFor(() => expect(line()).toHaveTextContent(say('tile.startingTitle')));
  rerender(at('running'));
  await waitFor(() => expect(line()).toBeNull());
});

it('a paused computer says paused, not stopped', async () => {
  render(at('paused'));
  await waitFor(() => expect(line()).toHaveTextContent(say('tile.pausedTitle')));
});
