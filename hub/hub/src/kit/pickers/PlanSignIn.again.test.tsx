// Vitest: a plan's sign-in found the agent too old. Beside the restart there is always "Try again": who may not restart the computer
// has a way on once its owner did it.
import { render, screen, userEvent } from '@app/testing';
import type * as Core from '@core';
import { bootFixtureCore, fixtureSession, fixtureWorld, resetRestarts, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { PlanSignIn } from './PlanSignIn';
import strings from './PlanSignIn.strings.en.json';

const j = vi.hoisted(() => ({ starts: 0 }));
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  const view = { at: 'problem', why: 'agentOld', doing: null, url: null, term: null, code: null, note: null, doneAt: null };
  const job = { watch: () => () => undefined, subscribe: () => () => undefined, view: () => view, start: () => { j.starts++; }, reset: () => undefined, drawn: () => undefined, send: async () => 'taken', check: async () => false };
  return { ...real, plan: { ...real.plan, planJob: () => job } };
});
const atlas = fixtureWorld.current;
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true, lifecycle: 'running' }] };
beforeEach(() => { j.starts = 0; });
afterEach(() => resetRestarts());

it.each([['no right to restart', false], ['with the restart beside it', true]] as const)('%s: Try again starts the sign-in again', async (_what, mayRestart) => {
  await bootFixtureCore(mayRestart ? {} : { rules: [fixtureSession({ kind: 'token', caps: ['computers.read'] })] });
  render(<ShellDataProvider value={shell}><PlanSignIn member="claude" target={target} realm="global" computer="atlas" /></ShellDataProvider>);
  const again = await screen.findByRole('button', { name: strings.again });
  expect(screen.queryAllByRole('button', { name: 'Restart atlas' })).toHaveLength(mayRestart ? 1 : 0);
  await userEvent.click(again);
  expect(j.starts).toBe(1);
});
