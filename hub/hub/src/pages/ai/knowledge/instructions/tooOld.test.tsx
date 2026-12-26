// Instructions on a computer whose agent has no such route: the frame offers the restart that helps.
import { renderPage, screen } from '@app/testing';
import { fixtureWorld, reply, resetRestarts, type FixtureAnswer } from '@core';
import type { ShellData } from '@kit';
import { afterEach, expect, it } from 'vitest';
import page from '../../page';
import { instructionsRoutes } from './routes';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const noRoute: FixtureAnswer = { status: 404, body: '404 page not found' };

afterEach(() => resetRestarts());

it('the title, the words, "Restart atlas", and Refresh beside it', async () => {
  await renderPage(page, { path: '/ai/knowledge/instructions', shell, rules: [reply(instructionsRoutes.get, noRoute)] });
  expect(await screen.findByText(strings['old.title'], undefined, { timeout: 15_000 })).toBeVisible();
  expect(screen.getByText(strings['old.body'])).toBeVisible();
  expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
  expect(screen.getByRole('button', { name: strings.refresh })).toBeVisible();
}, 120_000);
