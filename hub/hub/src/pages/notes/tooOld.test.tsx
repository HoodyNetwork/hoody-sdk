// A computer whose Notes are too old to list: its group offers the restart of that computer, not of the top bar's.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts } from '@core';
import type { ShellData } from '@kit';
import { afterEach, expect, it } from 'vitest';
import page from './page';

const shell: ShellData = { realms: [], realmId: 'r1', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name, running: true })) };
const granite = fixtureWorld.computers.find((c) => c.name === 'granite')!;

afterEach(() => resetRestarts());

it('"Restart granite" asks, then restarts granite only', async () => {
  const sent: string[] = [];
  await renderPage(page, { path: '/notes', shell, rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ status: 'success', data: {} }); })] });
  await userEvent.click(await screen.findByRole('button', { name: 'Restart granite' }, { timeout: 15_000 }));
  const box = await screen.findByRole('alertdialog', { name: 'Restart granite?' });
  expect(sent).toEqual([]);
  await userEvent.click(within(box).getByRole('button', { name: 'Restart' }));
  expect(await screen.findByText(/^Restarting\. This opens by itself as soon as granite is ready\.$/)).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain(granite.id);
}, 40_000);
