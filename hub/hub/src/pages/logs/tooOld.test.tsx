// Logs of a computer whose programs are too old: the frame offers the restart that helps, and asks before anything is sent.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts } from '@core';
import type { ShellData } from '@kit';
import { afterEach, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };

afterEach(() => resetRestarts());

it('the words, "Restart atlas" with its question, and the old ways beside it', async () => {
  const sent: string[] = [];
  await renderPage(page, { state: 'oldKit', path: '/logs', shell, rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ status: 'success', data: {} }); })] });
  expect(await screen.findByText(new RegExp(`^${strings['st.update'].replace(/\.$/, '')}|^${strings['st.updateSome'].replace(/\.$/, '')}`), undefined, { timeout: 15_000 })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  const box = await screen.findByRole('alertdialog', { name: 'Restart atlas?' });
  await userEvent.click(within(box).getByRole('button', { name: 'Not now' }));
  expect(sent).toEqual([]);
  expect(screen.getByRole('button', { name: strings['act.retry'] })).toBeVisible();
}, 40_000);
