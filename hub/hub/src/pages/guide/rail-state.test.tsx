// "On this computer" names the picked computer's state in the words every computer row has (kit ComputerRow): a computer that
// is being made, is starting, failed or is not known is never called stopped.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { containersRoute } from './data';
import page from './page';
import states from '@kit/data/ComputerRow.strings.en.json';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const W = fixtureWorld;
const personal = W.realms[0]!.id;
const atlas = W.computers.find((c) => c.name === 'atlas' && c.realm_ids.includes(personal))!;
const one = (status: string) => [
  reply(containersRoute, answers.ok({ data: { computers: [{ id: atlas.id, name: atlas.name, status, project_id: atlas.project_id, realm_ids: atlas.realm_ids, server_name: atlas.server_name, server: { city: atlas.server.city, country: atlas.server.country } }] } })),
];

describe('guide rail: the computer state', () => {
  const cases: Array<[string, string]> = [
    ['running', states['state.running']],
    ['stopped', states['state.stopped']],
    ['paused', states['state.paused']],
    ['creating', states['state.starting']],
    ['restarting', states['state.starting']],
    ['failed', states['state.failed']],
    ['error', states['state.unknown']],
  ];
  for (const [status, words] of cases) {
    it(`status ${status} reads "${words}" beside the computer's name, once`, async () => {
      await renderPage(page, { computer: false, rules: one(status), path: '/guide#lookup' });
      const here = await screen.findByRole('region', { name: interpolate(strings['rail.title'], { name: atlas.name }) }, { timeout: 30_000 });
      expect(await within(here).findByRole('link', { name: atlas.name })).toBeInTheDocument();
      expect(within(here).getAllByText(words)).toHaveLength(1);
      if (status !== 'stopped') expect(screen.queryByText(states['state.stopped'])).toBeNull();
    }, 45_000);
  }
});
