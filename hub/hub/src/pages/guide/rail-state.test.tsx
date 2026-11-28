// The facts rail names the picked computer's state in core's four buckets (computerState): a computer that is being made,
// is starting or needs attention is never called stopped, in the facts and in the narrow frame's fold title alike.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { containersRoute } from './data';
import page from './page';
import strings from './strings.en.json';

const W = fixtureWorld;
const personal = W.realms[0]!.id;
const atlas = W.computers.find((c) => c.name === 'atlas' && c.realm_ids.includes(personal))!;
const one = (status: string) => [
  reply(containersRoute, answers.ok({ data: { computers: [{ id: atlas.id, name: atlas.name, status, project_id: atlas.project_id, realm_ids: atlas.realm_ids, server_name: atlas.server_name, server: { city: atlas.server.city, country: atlas.server.country } }] } })),
];
const fold = (state: string) => strings['phone.facts'].replace('{{computer}}', atlas.name).replace('{{state}}', state);

describe('guide rail: the computer state', () => {
  const cases: Array<[string, string]> = [
    ['running', strings['rail.running']],
    ['stopped', strings['rail.stopped']],
    ['creating', strings['rail.starting']],
    ['restarting', strings['rail.starting']],
    ['error', strings['rail.attention']],
  ];
  for (const [status, words] of cases) {
    it(`status ${status} reads "${words}" in the facts and the fold title`, async () => {
      await renderPage(page, { computer: false, rules: one(status) });
      // The two Facts (wide and folded) each carry the pill.
      expect(await screen.findAllByText(words, undefined, { timeout: 30_000 })).toHaveLength(2);
      expect(document.body.textContent).toContain(fold(words).split('{{realm}}')[0]!);
      if (status !== 'stopped') expect(screen.queryByText(strings['rail.stopped'])).toBeNull();
    }, 45_000);
  }
});
