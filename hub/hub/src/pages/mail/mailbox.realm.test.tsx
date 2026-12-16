// Mailbox settings on a key pinned to one realm: webhooks and forwarding rules are account settings,
// read on the base host only. The section that lists the ones acting on this mailbox reads neither (the reads would
// only be refused, a red error in the section) and says why instead.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type * as Core from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const REALM = fixtureWorld.realms[0]!.id;
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useRealms: () => ({ selected: REALM, pinned: REALM, rows: null }) };
});

afterEach(() => cleanup());

describe('mailbox settings, a key pinned to one realm', () => {
  it('the webhooks and forwarding rules section reads nothing and says why', async () => {
    let reads = 0;
    const count = () => { reads++; return answers.ok({ items: [], next_cursor: null }); };
    await renderPage(page, { state: 'realmKeyAnswers', path: `/mail/addresses/${MB_MAIN}?section=rules`, rules: [reply(routes.hooks, count), reply(routes.fwdRules, count)] });
    const section = await screen.findByRole('region', { name: strings['box.rules'] }, { timeout: 15000 });
    expect(await within(section).findByText(strings['tok.realm'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(reads).toBe(0);
  });
});
