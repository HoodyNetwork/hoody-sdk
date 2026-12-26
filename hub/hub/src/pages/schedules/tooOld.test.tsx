// A source of schedules that is too old: its line, under "Why", offers the restart that helps.
import { renderPage, screen, userEvent } from '@app/testing';
import { fixtureWorld, resetRestarts } from '@core';
import type { ShellData } from '@kit';
import { afterEach, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };

afterEach(() => resetRestarts());

it('the line of the old source has "Restart atlas"; the others have none', async () => {
  await renderPage(page, { state: 'partial', path: '/schedules', shell });
  await userEvent.click(await screen.findByRole('button', { name: strings['band.why'] }, { timeout: 15_000 }));
  expect(await screen.findByText(`${strings['n.exec.old']} A restart brings the latest version.`)).toBeVisible();
  expect(screen.getAllByRole('button', { name: 'Restart atlas' })).toHaveLength(1);
}, 40_000);
