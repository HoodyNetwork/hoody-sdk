// A mailbox's Mail rules list also shows the forwarding rules on a custom domain it gets mail through (one of its
// addresses there, or the domain's catch-all), named by the domain; a list that could not be read is said, never
// read as "no rule uses this mailbox".
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN, MB_WORK } from './fixtures';
import { mailboxDomainIds, rulesForMailbox, type FwdRule } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const NOW = Math.floor(Date.now() / 1000);
const DOM_A = 'd00000000000000000000a01';
const DOM_B = 'd00000000000000000000a02';
const domainRow = (id: string, name: string, catchTo: string | null) => ({
  id, name, name_unicode: name, state: 'active', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: catchTo !== null, catch_all_mailbox_id: catchTo,
  realm_ids: [], last_check_at: NOW - 3600, next_check_at: NOW + 3600, created_at: NOW - 86400, revision: 1,
});
const addressRow = (id: string, address: string, domain: 'base' | 'custom', domainId: string | null) => ({
  id, mailbox_id: MB_MAIN, address, domain, platform_domain_id: null, domain_id: domainId, kind: 'alias', generated: false, note: null, state: 'active', expires_at: null, created_at: NOW - 86400,
});
const ruleRow = (id: string, sourceId: string) => ({
  id, source_kind: 'domain', source_id: sourceId, tag: null, destination_ids: ['de0000000000000000000001'], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: 'active', created_at: NOW - 86400, updated_at: NOW - 86400,
});
const seen = () => document.body.textContent ?? '';

describe('which custom domains a mailbox gets mail through', () => {
  it('its addresses on a custom domain, and a domain whose catch-all delivers to it', () => {
    const ids = mailboxDomainIds(MB_MAIN, [{ domainId: DOM_A }, { domainId: null }], [
      { id: DOM_B, catchAll: true, catchAllMailboxId: MB_MAIN },
      { id: 'd00000000000000000000a03', catchAll: true, catchAllMailboxId: MB_WORK },
      { id: 'd00000000000000000000a04', catchAll: false, catchAllMailboxId: MB_MAIN },
    ]);
    expect(ids.sort()).toEqual([DOM_A, DOM_B]);
    const rule = (id: string, sourceId: string): FwdRule => ({ id, sourceKind: 'domain', sourceId, tag: null, destinationIds: [], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effectiveState: 'active' } as unknown as FwdRule);
    const got = rulesForMailbox(MB_MAIN, [], [], [rule('r1', DOM_A), rule('r2', DOM_B), rule('r3', 'd00000000000000000000a03')], ids);
    expect(got.rules.map((r) => r.id)).toEqual(['r1', 'r2']);
  });
});

describe('Mail rules of a mailbox', () => {
  it('lists a rule on the custom domain of one of its addresses, named by the domain', async () => {
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=rules`,
      rules: [
        reply(routes.hooks, () => answers.ok({ items: [] })),
        reply(routes.fwdRules, () => answers.ok({ items: [ruleRow('f00000000000000000000a01', DOM_A)] })),
        reply(routes.domains, () => answers.ok({ items: [domainRow(DOM_A, 'brand.example.test', null)], next_cursor: null })),
        reply(routes.addresses, () => answers.ok({ items: [addressRow('ad0000000000000000000a01', 'hello@brand.example.test', 'custom', DOM_A)], next_cursor: null })),
      ],
    });
    await waitFor(() => expect(seen()).toContain(strings['box.fwdRules']), WAIT);
    expect(seen()).toContain('brand.example.test');
    expect(seen()).not.toContain(strings['box.rulesNone']);
    cleanup();
  });

  it("lists a rule on a domain whose catch-all delivers to the mailbox", async () => {
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=rules`,
      rules: [
        reply(routes.hooks, () => answers.ok({ items: [] })),
        reply(routes.fwdRules, () => answers.ok({ items: [ruleRow('f00000000000000000000a02', DOM_B)] })),
        reply(routes.domains, () => answers.ok({ items: [domainRow(DOM_B, 'catch.example.test', MB_MAIN)], next_cursor: null })),
      ],
    });
    await waitFor(() => expect(seen()).toContain(strings['box.fwdRules']), WAIT);
    expect(seen()).toContain('catch.example.test');
    cleanup();
  });

  it('a list that could not be read is said, not "no rule uses this mailbox"', async () => {
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=rules`,
      rules: [
        reply(routes.hooks, () => answers.ok({ items: [] })),
        reply(routes.fwdRules, () => answers.refused(500, 'SERVER_ERROR')),
      ],
    });
    await waitFor(() => expect(seen()).toContain(strings['box.rulesUnread']), WAIT);
    expect(seen()).not.toContain(strings['box.rulesNone']);
    cleanup();
  });
});
