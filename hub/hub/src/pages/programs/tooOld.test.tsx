// Programs of a computer that can't list them yet: the notice offers the restart that helps.
import { renderPage, screen } from '@app/testing';
import { answers, fixtureWorld, reply, resetRestarts } from '@core';
import type { ShellData } from '@kit';
import { afterEach, expect, it } from 'vitest';
import { routes } from './data';
import page from './page';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };

afterEach(() => resetRestarts());

it('the words, that a restart helps, and "Restart atlas"', async () => {
  await renderPage(page, { path: '/programs', shell, rules: [reply(routes.overview, answers.refused(404, 'NOT_FOUND'))] });
  expect(await screen.findByText('atlas runs an older version that can\'t list its programs here. Update the computer to manage them. A restart brings the latest version.', undefined, { timeout: 15_000 })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
}, 40_000);
