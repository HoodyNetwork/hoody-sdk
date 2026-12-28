// Bots for an account with no server whose free server is in line: the first offer's button stands right under the title,
// over the way to where the free server stands, on the first screen of an 80x24 terminal. The one at the offer stays.
// drawn: which button stands on the first 24 lines is only known once the whole page is drawn in the terminal
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import availability from '../../kit/states/strings.en.json';
import { onboardingStrings as offers } from '../onboarding/fixtures.links';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const allRealms = async (): Promise<void> => {
  const { seedForFixtures, switchTo } = (await import('../../core/realm')) as unknown as { seedForFixtures(o: object): void; switchTo(t: string): Promise<boolean> };
  const { fixtureWorld: w } = (await import('../../core/world')) as unknown as { fixtureWorld: { realms: { id: string; name: string }[] } };
  seedForFixtures({ list: w.realms.map((r) => r.id), usage: Object.fromEntries(w.realms.map((r) => [r.id, { computers: 0 }])), aliases: Object.fromEntries(w.realms.map((r) => [r.id, r.name])), colors: {} });
  expect(await switchTo('all')).toBe(true);
};

test('80x24, in line for a free server: the first offer\'s button over the free server\'s line, on the first screen', async () => {
  s = await renderPage({
    page: 'bots', fx: 'eligible', cols: 80, rows: 24, afterBoot: allRealms,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      const answer = await inner(method, url, body, opts, meta);
      if (!url.includes('/users/me/free-tier-status')) return answer;
      const { data, ...rest } = answer as { data: object };
      return { ...rest, data: { ...data, gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: true } };
    },
  });
  const rows = (await s.settle()).split('\n');
  const rowOf = (words: string) => rows.findIndex((r) => r.includes(words));
  const title = rowOf(strings['list.computerRequired']);
  const button = rowOf(offers['offer.shared.go']);
  expect(title, s.frame).toBeGreaterThan(-1);
  expect(button, s.frame).toBeGreaterThan(title);
  expect(rowOf(availability['availability.status']), s.frame).toBeGreaterThan(button);
  expect(s.failures).toEqual([]);
}, 180_000);
