// The computers that are not ready, in the quiet line at the end of a list (Notes): one thing to press in each row, the one that helps.
import { cleanup, render, screen, userEvent, within } from '@app/testing';
import { bootFixtureCore, resetRestarts, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { quick } from '../quick/ask';
import { ComputersAway, type AwayComputer } from './ComputerGroup';

const id = (n: number): string => String(n).repeat(24);
const target = (n: number): Target => ({ project: { id: id(9) }, container: { id: id(n), server_name: 'sg-1' } });
const shell: ShellData = { realms: [], realmId: 'r1', computers: [
  { id: id(1), name: 'cedar', running: false, state: 'stopped', lifecycle: 'stopped' },
  { id: id(2), name: 'fjord', running: false, state: 'paused', lifecycle: 'paused' },
  { id: id(3), name: 'granite', running: true, state: 'running', lifecycle: 'running' },
] };

beforeEach(async () => { await bootFixtureCore({ rules: [] }); quick.hosted(); });
afterEach(() => { cleanup(); quick.clear(); resetRestarts(); });

async function open(computers: readonly AwayComputer[]): Promise<void> {
  render(<ShellDataProvider value={shell}><ComputersAway page="away-rows" off={false} computers={computers} /></ShellDataProvider>);
  const head = screen.getByRole('button', { name: /not ready/ });
  if (head.getAttribute('aria-expanded') !== 'true') await userEvent.click(head);
}

it('a paused computer offers Resume, never a restart that would end what is open on it', async () => {
  await open([{ id: id(2), name: 'fjord', target: target(2), state: 'Stopped', action: 'start' }]);
  expect(screen.getByText('Paused')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Restart|Start/ })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Resume: fjord' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(quick.todo()).toMatchObject([{ act: 'start', ids: [id(2)] }]);
});

it('a computer that runs again before the page has read it offers nothing, least of all a restart', async () => {
  await open([{ id: id(3), name: 'granite', target: target(3), state: 'Stopped', action: 'start' }]);
  expect(screen.getByText('Running')).toBeVisible();
  expect(screen.queryByRole('button', { name: /granite/ })).toBeNull();
});

it('a second way stands in the three dots, not beside the first', async () => {
  const openNotes = vi.fn();
  await open([
    { id: id(1), name: 'cedar', target: target(1), state: 'Stopped', action: 'start' },
    { id: id(3), name: 'granite', target: target(3), state: 'Update needed', action: 'update', also: [{ id: 'open', label: 'Open Notes', onAction: openNotes }] },
  ]);
  expect(screen.getByRole('button', { name: 'Restart granite' })).toHaveTextContent('Update');
  expect(screen.queryByText('Open Notes')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Actions for cedar' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Actions for granite' }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Open Notes' }));
  expect(openNotes).toHaveBeenCalledOnce();
});
