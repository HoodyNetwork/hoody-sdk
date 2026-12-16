// A mailbox's Mail rules wait for all four of their reads (webhooks, forwarding rules, the mailbox's addresses, the
// domains) before saying anything; in one realm's view the account's whole domain list is read, so a rule on a domain
// whose catch-all delivers here is shown; a list that could not be read offers Try again.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply, type FixtureAnswer } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };
const NOW = Math.floor(Date.now() / 1000);
const DOM = 'd00000000000000000000b01';
const REALM = fixtureWorld.realms[0]!.id;
const REALM_VIEW = { realms: [], realmId: REALM, computers: [], setRealm: () => undefined };
const domainRow = (id: string, name: string, catchTo: string | null) => ({
  id, name, name_unicode: name, state: 'active', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: catchTo !== null, catch_all_mailbox_id: catchTo,
  realm_ids: [], last_check_at: NOW - 3600, next_check_at: NOW + 3600, created_at: NOW - 86400, revision: 1,
});
const ruleRow = (id: string, sourceId: string) => ({
  id, source_kind: 'domain', source_id: sourceId, tag: null, destination_ids: ['de0000000000000000000001'], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: 'active', created_at: NOW - 86400, updated_at: NOW - 86400,
});
const seen = () => document.body.textContent ?? '';
const PATH = `/mail/addresses/${MB_MAIN}?section=rules`;

afterEach(() => cleanup());

describe('Mail rules of a mailbox: its reads', () => {
  it('says nothing about rules until the domains have answered too', T, async () => {
    let answer: (a: FixtureAnswer) => void = () => undefined;
    let asked = false;
    let listed = 0;
    await renderPage(page, {
      path: PATH,
      rules: [
        reply(routes.hooks, () => { listed++; return answers.ok({ items: [] }); }),
        reply(routes.fwdRules, () => { listed++; return answers.ok({ items: [ruleRow('f00000000000000000000b01', DOM)] }); }),
        reply(routes.domains, () => { asked = true; return new Promise<FixtureAnswer>((r) => { answer = r; }); }),
      ],
    });
    await waitFor(() => expect(asked && listed >= 2).toBe(true), WAIT);
    // The webhooks and the rules are in, the domains are not: no "no rule" yet.
    await new Promise((r) => setTimeout(r, 400));
    expect(seen()).not.toContain(strings['box.rulesNone']);
    answer(answers.ok({ items: [domainRow(DOM, 'catch.example.test', MB_MAIN)], next_cursor: null }));
    await waitFor(() => expect(seen()).toContain('catch.example.test'), WAIT);
    expect(seen()).not.toContain(strings['box.rulesNone']);
  });

  it("in one realm's view, a rule on a domain outside that realm whose catch-all delivers here is listed", T, async () => {
    await renderPage(page, {
      path: PATH,
      realm: REALM,
      shell: REALM_VIEW,
      rules: [
        reply(routes.hooks, () => answers.ok({ items: [] })),
        reply(routes.fwdRules, () => answers.ok({ items: [ruleRow('f00000000000000000000b02', DOM)] })),
        // The realm host lists only the domains that carry the realm: this one does not.
        reply(routes.domains, () => answers.ok({ items: [], next_cursor: null })),
        reply(routes.domainsAccount, () => answers.ok({ items: [domainRow(DOM, 'base.example.test', MB_MAIN)], next_cursor: null })),
      ],
    });
    await waitFor(() => expect(seen()).toContain('base.example.test'), WAIT);
    expect(seen()).not.toContain(strings['box.rulesNone']);
  });

  it('a list that could not be read offers Try again, which reads it again', T, async () => {
    let tries = 0;
    await renderPage(page, {
      path: PATH,
      rules: [
        reply(routes.hooks, () => answers.ok({ items: [] })),
        reply(routes.fwdRules, () => (++tries === 1 ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ items: [] }))),
        reply(routes.domains, () => answers.ok({ items: [], next_cursor: null })),
      ],
    });
    const section = await screen.findByRole('region', { name: strings['box.rules'] }, WAIT);
    await within(section).findByText(strings['box.rulesUnread'], undefined, WAIT);
    expect(strings['box.rulesUnread']).not.toMatch(/reload/i);
    const before = tries;
    await userEvent.click(within(section).getByRole('button', { name: strings['list.moreAgain'] }));
    await waitFor(() => expect(tries).toBeGreaterThan(before), WAIT);
    await within(section).findByText(strings['box.rulesNone'], undefined, WAIT);
    expect(within(section).queryByText(strings['box.rulesUnread'])).toBeNull();
  });
});
