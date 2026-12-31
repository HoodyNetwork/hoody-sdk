// Vitest: an app asked for on one computer (the empty Board's line) is never opened on another one chosen in the same window.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import strings from '../strings.en.json';
import { Picker } from './Picker';

const seen = vi.hoisted(() => [] as string[]);
vi.mock('../../apps/links', async (orig) => ({
  ...(await orig<object>()),
  loadLauncher: async () => ({ AppLauncher: ({ target, cards }: { target: { container: { id: string } }; cards?: { asked?: { current?: string } } }) => { seen.push(`${target.container.id}:${cards?.asked?.current ?? 'nothing'}`); return <p>launcher</p>; } }),
}));

const S = strings as Record<string, string>;
const C1 = 'c0a7150000000000000000a1', C2 = 'c0a7150000000000000000b2';
const pc = (id: string, name: string, status: string) => ({ id, name, project_id: 'p1', server_name: 'n12', status }) as BoardComputer;
const picker = (status: string) => (
  <CoreQueryProvider>
    <Picker computers={[pc(C1, 'atlas', status), pc(C2, 'borealis', 'running')]} failed={false} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} start={{ step: 'program', computer: C1, tab: 'apps', app: 'firefox' }} />
  </CoreQueryProvider>
);
beforeEach(() => { bootFixtureCore({ rules: [] }); seen.length = 0; });
afterEach(cleanup);

it('its own computer gets it', async () => {
  render(picker('running'));
  await screen.findByText('launcher');
  expect(seen[0]).toBe(`${C1}:firefox`);
});

it('another computer chosen gets nothing', async () => {
  const user = userEvent.setup();
  render(picker('stopped'));
  expect(seen).toEqual([]);
  await user.click(screen.getByRole('button', { name: new RegExp(S['picker.on']!) }));
  await user.click(await screen.findByRole('option', { name: /borealis/ }));
  await screen.findByText('launcher');
  expect(new Set(seen)).toEqual(new Set([`${C2}:nothing`]));
});
