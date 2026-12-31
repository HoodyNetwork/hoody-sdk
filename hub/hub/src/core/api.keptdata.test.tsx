// keepDataOn (routes.ts, api.ts keptData): a Hoody API change route that opts in keeps the named fields of ONE refusal
// code's data, each checked and bounded; nothing else of any answer reaches a page. A hostile or wrong-typed payload is
// dropped whole. A walk over every route a page declares proves no other route keeps refusal data.
import { QueryClientProvider, type UseMutationResult } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { api, keptData, type HubError } from './api';
import { queryClient } from './query';
import { defineRoute } from './routes';
import { coreSource, type SourceError, type SourceResult } from './source';
import { boot, onFetch, settle } from './test/env';

const ID = 'a'.repeat(24);
const reply = defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/messages/:mid/reply', scope: 'realm', body: ['text'], codes: ['MAIL_REPLY_RECIPIENTS_CHANGED', 'NOT_FOUND'],
  keepDataOn: { MAIL_REPLY_RECIPIENTS_CHANGED: { to: 'addresses', cc: 'addresses' } } });
const remove = defineRoute({ method: 'DELETE', path: '/mail/domains/:id', scope: 'base', baseOnly: true, query: ['with_mailboxes'], codes: ['MAIL_DOMAIN_IN_USE'],
  keepDataOn: { MAIL_DOMAIN_IN_USE: { mailbox_ids: 'ids' } } });
const limited = defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/send', scope: 'realm', body: ['text'], codes: ['MAIL_SEND_LIMIT_REACHED'],
  keepDataOn: { MAIL_SEND_LIMIT_REACHED: { limit: 'key' } } });
const lock = defineRoute({ method: 'PUT', path: '/domains/:domain/transfer-lock', scope: 'base', baseOnly: true, body: ['transfer_lock'], codes: ['DOMAIN_TRANSFER_PROHIBITED'],
  keepDataOn: { DOMAIN_TRANSFER_PROHIBITED: { until: 'time' } } });
const buy = defineRoute({ method: 'POST', path: '/domains', scope: 'base', baseOnly: true, body: ['name'], codes: ['DOMAIN_CONTACT_INVALID'],
  keepDataOn: { DOMAIN_CONTACT_INVALID: { field: 'word' } } });
const moved = defineRoute({ method: 'PUT', path: '/domains/:domain/nameservers', scope: 'base', baseOnly: true, body: ['mode'], codes: ['DOMAIN_NAME_INVALID'],
  keepDataOn: { DOMAIN_NAME_INVALID: { transfer_lock_restored: 'flag' } } });
const plain = defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/restore', scope: 'realm', body: [], codes: ['MAIL_DOMAIN_IN_USE'] });
/** A route keeping one address (the one a refused reply names), made only inside the cases that use it: a core that
 *  does not know the 'address' kind refuses it, and that fails those cases alone, at this check. */
function addressRoute(): ReturnType<typeof defineRoute> {
  const made: { r?: ReturnType<typeof defineRoute> } = {};
  expect(() => { made.r = defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/messages/:mid/reply', scope: 'realm', body: ['text'], codes: ['VALIDATION_ERROR'], keepDataOn: { VALIDATION_ERROR: { field: 'key', address: 'address' } } }); }).not.toThrow();
  return made.r!;
}

const refusal = (route: typeof reply | typeof remove | typeof plain, status: number, code: string, data: unknown, input: Record<string, unknown> = { params: { id: ID, mid: ID } }) => {
  boot({});
  onFetch(() => ({ status, body: { error: code, message: 'no', data } }));
  return api(route as never, input as never).then(() => null as unknown as HubError, (e: HubError) => e);
};

describe('keepDataOn: what a route may declare', () => {
  it('only on a Hoody API change route, only for a listed code, only its known kinds', () => {
    expect(() => defineRoute({ method: 'GET', path: '/x', scope: 'base', codes: ['A_B'], keepDataOn: { A_B: { f: 'ids' } } })).toThrow(/ROUTE_INVALID: keepDataOn/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'agent', body: [], codes: ['A_B'], keepDataOn: { A_B: { f: 'ids' } } })).toThrow(/ROUTE_INVALID: keepDataOn/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'base', body: [], keepDataOn: { A_B: { f: 'ids' } } })).toThrow(/ROUTE_INVALID: keepDataOn/); // the code is not listed
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'base', body: [], codes: ['A_B'], keepDataOn: { A_B: { f: 'text' as never } } })).toThrow(/ROUTE_INVALID: keepDataOn/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'base', body: [], codes: ['A_B'], keepDataOn: { A_B: {} } })).toThrow(/ROUTE_INVALID: keepDataOn/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'base', body: ['p'], secret: true, codes: ['A_B'], keepDataOn: { A_B: { f: 'ids' } } })).toThrow(/ROUTE_INVALID: keepDataOn/);
    expect(reply.keepDataOn).toEqual({ MAIL_REPLY_RECIPIENTS_CHANGED: { to: 'addresses', cc: 'addresses' } });
    expect(lock.keepDataOn).toEqual({ DOMAIN_TRANSFER_PROHIBITED: { until: 'time' } });
    expect(plain.keepDataOn).toBeNull();
  });
  it('a route may keep one address; an unknown kind is still refused', () => {
    expect(addressRoute().keepDataOn).toEqual({ VALIDATION_ERROR: { field: 'key', address: 'address' } });
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'realm', body: [], codes: ['A_B'], keepDataOn: { A_B: { f: 'addr' as never } } })).toThrow(/ROUTE_INVALID: keepDataOn/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'realm', body: [], codes: ['A_B'], keepDataOn: { A_B: { f: 'Address' as never } } })).toThrow(/ROUTE_INVALID: keepDataOn/);
  });
});

describe('keepDataOn: what a refusal keeps', () => {
  it('the reply route gets exactly its fields: to and cc as arrays of addresses', async () => {
    const e = await refusal(reply, 409, 'MAIL_REPLY_RECIPIENTS_CHANGED', { to: ['a@b.test'], cc: ['c@d.test', 'e@f.test'], secret: 'x', note: 'hi' });
    expect(e.refusalData).toEqual({ to: ['a@b.test'], cc: ['c@d.test', 'e@f.test'] });
  });
  it('the removal route gets exactly mailbox_ids', async () => {
    const e = await refusal(remove, 409, 'MAIL_DOMAIN_IN_USE', { mailbox_ids: [ID, 'b'.repeat(24)], changed: true, other: ['z'] }, { params: { id: ID } });
    expect(e.refusalData).toEqual({ mailbox_ids: [ID, 'b'.repeat(24)] });
  });
  it('nothing for any other code on the same route', async () => {
    const e = await refusal(reply, 404, 'NOT_FOUND', { to: ['a@b.test'] });
    expect(e.refusalData).toBeUndefined();
  });
  it('nothing for a route that did not opt in, even for the same code and data', async () => {
    const e = await refusal(plain, 409, 'MAIL_DOMAIN_IN_USE', { mailbox_ids: [ID] });
    expect(e.refusalData).toBeUndefined();
  });
  it('a hostile payload is dropped: wrong types, oversized lists, long items, bad items, a non-object data', () => {
    const k = (data: unknown, route: typeof reply | typeof remove = reply, code = 'MAIL_REPLY_RECIPIENTS_CHANGED') => keptData(route, { code, data: { error: code, data } });
    expect(k({ to: 'a@b.test' })).toBeUndefined();
    expect(k({ to: [1, 2] })).toBeUndefined();
    expect(k({ to: Array.from({ length: 501 }, (_, i) => `u${i}@b.test`) })).toBeUndefined();
    expect(k({ to: Array.from({ length: 500 }, (_, i) => `u${i}@b.test`) })?.to).toHaveLength(500);
    expect(k({ to: ["o'neil@b.test"] })).toEqual({ to: ["o'neil@b.test"] });
    // A quoted local part, as the API can name one, is kept (shown as text only).
    expect(k({ to: ['a@b.test'], cc: ['"a b"@b.test'] })).toEqual({ to: ['a@b.test'], cc: ['"a b"@b.test'] });
    expect(k({ to: ['"a"b"@b.test'] })).toBeUndefined();
    expect(k({ to: [`${'a'.repeat(250)}@b.test`] })).toBeUndefined();
    expect(k({ to: ['a@b.test', 'not an address'] })).toBeUndefined(); // one bad item drops the field whole
    expect(k({ to: ['a@b.test'], cc: [{ x: 1 }] })).toEqual({ to: ['a@b.test'] }); // the other field stands alone
    expect(k({ to: ['a@b.test\u0000'] })).toBeUndefined();
    expect(k({ to: ['<script>@b.test'] })).toBeUndefined();
    expect(k('text')).toBeUndefined();
    expect(k(null)).toBeUndefined();
    expect(k([['a@b.test']])).toBeUndefined();
    expect(k({ mailbox_ids: Array.from({ length: 501 }, () => ID) }, remove, 'MAIL_DOMAIN_IN_USE')).toBeUndefined();
    expect(k({ mailbox_ids: ['has space'] }, remove, 'MAIL_DOMAIN_IN_USE')).toBeUndefined();
    expect(k({ mailbox_ids: ['x'.repeat(65)] }, remove, 'MAIL_DOMAIN_IN_USE')).toBeUndefined();
    expect(k({ __proto__: { to: ['a@b.test'] } })).toBeUndefined(); // an inherited field is not the answer's
    expect(keptData(reply, null)).toBeUndefined();
    expect(keptData(reply, { code: 'MAIL_REPLY_RECIPIENTS_CHANGED' })).toBeUndefined();
  });
  it('a key field keeps one key-shaped word as a one-item list; anything else is dropped', () => {
    const k = (data: unknown) => keptData(limited, { code: 'MAIL_SEND_LIMIT_REACHED', data: { error: 'MAIL_SEND_LIMIT_REACHED', data } });
    expect(k({ limit: 'sends_per_mailbox_per_day', max: 250, used: 250 })).toEqual({ limit: ['sends_per_mailbox_per_day'] });
    expect(k({ limit: ['sends_per_mailbox_per_day'] })).toBeUndefined();
    expect(k({ limit: 'has space' })).toBeUndefined();
    expect(k({ limit: 'x'.repeat(65) })).toBeUndefined();
    expect(k({ limit: 7 })).toBeUndefined();
    expect(k({ limit: '' })).toBeUndefined();
    expect(keptData(limited, { status: 429, code: 'MAIL_SEND_LIMIT_REACHED', data: { limit: 'sends_per_account_per_day' } })).toEqual({ limit: ['sends_per_account_per_day'] });
  });
  it('a time field keeps one date-time string, as a one-item list; anything else is dropped', () => {
    const k = (data: unknown) => keptData(lock, { code: 'DOMAIN_TRANSFER_PROHIBITED', data: { error: 'DOMAIN_TRANSFER_PROHIBITED', data } });
    expect(k({ reason: 'change_of_registrant_lock', until: '2027-02-01T00:00:00.000Z' })).toEqual({ until: ['2027-02-01T00:00:00.000Z'] });
    expect(k({ until: '2027-02-01T09:30:00+08:00' })).toEqual({ until: ['2027-02-01T09:30:00+08:00'] });
    expect(k({ reason: 'registry' })).toBeUndefined();
    expect(k({ until: ['2027-02-01T00:00:00.000Z'] })).toBeUndefined();
    expect(k({ until: '2027-02-01' })).toBeUndefined();
    expect(k({ until: '2027-13-45T99:99:00Z' })).toBeUndefined();
    expect(k({ until: '<b>2027-02-01T00:00:00Z</b>' })).toBeUndefined();
    expect(k({ until: 1801440000000 })).toBeUndefined();
  });
  it('a word field keeps one id-shaped string, as a one-item list; anything else is dropped', () => {
    const k = (data: unknown) => keptData(buy, { code: 'DOMAIN_CONTACT_INVALID', data: { error: 'DOMAIN_CONTACT_INVALID', data } });
    expect(k({ field: 'contact_updated_at' })).toEqual({ field: ['contact_updated_at'] });
    expect(k({ field: ['contact_updated_at'] })).toBeUndefined();
    expect(k({ field: 'has space' })).toBeUndefined();
    expect(k({ field: '<b>x</b>' })).toBeUndefined();
    expect(k({ field: 'x'.repeat(65) })).toBeUndefined();
    expect(k({ field: 7 })).toBeUndefined();
  });
  it('a flag field keeps one boolean as \'true\' or \'false\', a one-item list; anything else is dropped', () => {
    const k = (data: unknown) => keptData(moved, { code: 'DOMAIN_NAME_INVALID', data: { error: 'DOMAIN_NAME_INVALID', data } });
    expect(moved.keepDataOn).toEqual({ DOMAIN_NAME_INVALID: { transfer_lock_restored: 'flag' } });
    expect(k({ field: 'hosts', transfer_lock_restored: false })).toEqual({ transfer_lock_restored: ['false'] });
    expect(k({ transfer_lock_restored: true })).toEqual({ transfer_lock_restored: ['true'] });
    expect(k({ field: 'hosts' })).toBeUndefined();
    expect(k({ transfer_lock_restored: 'false' })).toBeUndefined();
    expect(k({ transfer_lock_restored: 0 })).toBeUndefined();
    expect(k({ transfer_lock_restored: [false] })).toBeUndefined();
    expect(k({ transfer_lock_restored: null })).toBeUndefined();
  });
  it('a count field keeps one whole number from 0 to 1 000 000 as its text, a one-item list; anything else is dropped', () => {
    const most = defineRoute({ method: 'PUT', path: '/domains/:domain/nameservers', scope: 'base', baseOnly: true, body: ['mode'], codes: ['DOMAIN_NAME_INVALID'],
      keepDataOn: { DOMAIN_NAME_INVALID: { max: 'count' } } });
    const k = (data: unknown) => keptData(most, { code: 'DOMAIN_NAME_INVALID', data: { error: 'DOMAIN_NAME_INVALID', data } });
    expect(k({ field: 'hosts', max: 6 })).toEqual({ max: ['6'] });
    expect(k({ max: 0 })).toEqual({ max: ['0'] });
    expect(k({ max: '6' })).toBeUndefined();
    expect(k({ max: 6.5 })).toBeUndefined();
    expect(k({ max: -1 })).toBeUndefined();
    expect(k({ max: 1_000_001 })).toBeUndefined();
    expect(k({ max: null })).toBeUndefined();
  });
  it('a mailbox count refusal (mailboxAdd\'s declaration) keeps a ceiling of zero and a positive one; a bad one is left out', () => {
    const add = defineRoute({ method: 'POST', path: '/mail/mailboxes', scope: 'realm', body: ['local_part'], codes: ['MAIL_LIMIT_REACHED', 'MAIL_INVALID'],
      keepDataOn: { MAIL_INVALID: { field: 'key' }, MAIL_LIMIT_REACHED: { limit: 'key', tier: 'key', unlocked_by: 'key', max: 'count' } } });
    const k = (data: unknown) => keptData(add, { code: 'MAIL_LIMIT_REACHED', data: { error: 'MAIL_LIMIT_REACHED', data } });
    const base = { limit: 'max_mailboxes', tier: 'no_server', unlocked_by: 'free' };
    expect(k({ ...base, max: 0, used: 0 })).toEqual({ limit: ['max_mailboxes'], tier: ['no_server'], unlocked_by: ['free'], max: ['0'] });
    expect(k({ ...base, max: 1, used: 1 })).toEqual({ limit: ['max_mailboxes'], tier: ['no_server'], unlocked_by: ['free'], max: ['1'] });
    // No max, or one that is not a whole count from 0 to 1 000 000: never kept (the page then keeps its general words).
    const rest = { limit: ['max_mailboxes'], tier: ['no_server'], unlocked_by: ['free'] };
    expect(k(base)).toEqual(rest);
    for (const max of ['1', -1, 1.5, null, [1], 1_000_001]) expect(k({ ...base, max })).toEqual(rest);
  });
  it('the terminal\'s shape: `data` is the answer body\'s own data, not the whole body', () => {
    const term = (code: string, data: unknown, route: typeof reply | typeof remove) => keptData(route, { status: 409, code, data });
    expect(term('MAIL_REPLY_RECIPIENTS_CHANGED', { to: ['a@b.test'], cc: ['c@d.test'] }, reply)).toEqual({ to: ['a@b.test'], cc: ['c@d.test'] });
    expect(term('MAIL_DOMAIN_IN_USE', { mailbox_ids: [ID] }, remove)).toEqual({ mailbox_ids: [ID] });
    // the same limits and the same drop-whole rule in that shape
    expect(term('MAIL_REPLY_RECIPIENTS_CHANGED', { to: ['a@b.test', 'not an address'] }, reply)).toBeUndefined();
    expect(term('MAIL_DOMAIN_IN_USE', { mailbox_ids: Array.from({ length: 501 }, () => ID) }, remove)).toBeUndefined();
    expect(term('MAIL_DOMAIN_IN_USE', { other: [ID] }, remove)).toBeUndefined();
    expect(term('NOT_FOUND', { to: ['a@b.test'] }, reply)).toBeUndefined(); // a code the route did not name
    expect(term('MAIL_REPLY_RECIPIENTS_CHANGED', 'text', reply)).toBeUndefined();
  });
  it('keptData keeps one address as a one-item list for an address field', () => {
    const one = addressRoute();
    const k = (data: unknown) => keptData(one, { code: 'VALIDATION_ERROR', data: { error: 'VALIDATION_ERROR', data } });
    expect(k({ field: 'cc', address: "o'neil@b.test", note: 'x' })).toEqual({ field: ['cc'], address: ["o'neil@b.test"] });
    // The terminal's shape too, and a look-alike letter (the Kelvin sign) is kept as it came.
    expect(keptData(one, { status: 400, code: 'VALIDATION_ERROR', data: { address: '\u{212A}ate@b.test' } })).toEqual({ address: ['\u{212A}ate@b.test'] });
    // 254 characters, the longest kept (64 + 1 + 184 + 5).
    expect(k({ address: `${'a'.repeat(64)}@${'b'.repeat(184)}.test` })?.address).toHaveLength(1);
  });
  it('keptData drops an address field that is not one plain address', () => {
    const one = addressRoute();
    const k = (data: unknown) => keptData(one, { code: 'VALIDATION_ERROR', data: { error: 'VALIDATION_ERROR', data } });
    expect(k({ address: ['a@b.test'] })).toBeUndefined(); // a list is not one address
    expect(k({ address: 7 })).toBeUndefined();
    expect(k({ address: 'a b@b.test' })).toBeUndefined();
    expect(k({ address: 'a\u{A0}b@b.test' })).toBeUndefined(); // a no-break space
    expect(k({ address: 'not an address' })).toBeUndefined();
    expect(k({ address: '<script>@b.test' })).toBeUndefined();
    expect(k({ address: `${'a'.repeat(64)}@${'b'.repeat(185)}.test` })).toBeUndefined(); // 255 characters: over 254
    expect(k({ address: '' })).toBeUndefined();
    expect(k({ field: 'cc', address: 'a\u0000@b.test' })).toEqual({ field: ['cc'] }); // the other field stands alone
  });
  it('both shapes at once: the body\'s own data wins for a field', () => {
    const out = keptData(reply, { code: 'MAIL_REPLY_RECIPIENTS_CHANGED', data: { to: ['outer@b.test'], data: { to: ['inner@b.test'] } } });
    expect(out).toEqual({ to: ['inner@b.test'] });
  });
  it('the kept values are fresh strings in fresh arrays', () => {
    const src = { to: ['a@b.test'] };
    const out = keptData(reply, { code: 'MAIL_REPLY_RECIPIENTS_CHANGED', data: { data: src } })!;
    expect(out.to).not.toBe(src.to);
    expect(out.to).toEqual(['a@b.test']);
  });
});

describe('keepDataOn: the one list of routes that keep refusal data', () => {
  // Every source file of the Hub, read as text: `keepDataOn` is declared in six files (the mail routes, on at most the nine
  // routes the Email page needs; the domains routes and the two free address routes listed below, the rename refusal reason, the
  // link to one file and the account theme change); any other mention is the core that implements it and the tests that pin it.
  const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../**/*.spec.ts', '!../core/routes.ts', '!../core/api.ts', '!../core/source.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const ALLOWED = ['send', 'reply', 'forward', 'destinationAdd', 'domainRemove', 'subdomainSet', 'subdomainRemove', 'mailboxAdd', 'addressAdd'];

  it('only mail, domains, the free addresses, the server detail, the link to one file and the account theme routes declare it', () => {
    const users = Object.entries(sources).filter(([, text]) => /\bkeepDataOn\b/.test(text)).map(([p]) => p.replace(/^\.\.\//, ''));
    expect(users.sort()).toEqual(['kit/path/oneFile.ts', 'pages/computers/parts/ServerDetail.data.ts', 'pages/domains/addresses/routes.ts', 'pages/domains/routes.ts', 'pages/mail/routes.ts', 'shell/themeSwitch.ts']);
  });

  it('the account theme change keeps the stored theme and its revision', () => {
    const text = sources['../shell/themeSwitch.ts'] ?? '';
    expect(text.match(/\bkeepDataOn\b/g)).toHaveLength(1);
    expect(text).toContain("keepDataOn: { HUB_THEME_CHANGED: { ready: 'word', rev: 'count' } }");
  });

  it('making a link to one file keeps only the field a refusal names: it says that the server has all the links it can have', () => {
    const text = sources['../kit/path/oneFile.ts'] ?? '';
    expect(text.match(/\bkeepDataOn\b/g)).toHaveLength(1);
    expect(text).toContain("codes: ['VALIDATION_ERROR'], keepDataOn: { VALIDATION_ERROR: { field: 'key' } }");
  });

  it('server rename keeps only the bounded policy reason', () => {
    const text = sources['../pages/computers/parts/ServerDetail.data.ts'] ?? '';
    expect(text.match(/\bkeepDataOn\b/g)).toHaveLength(1);
    expect(text).toContain("codes: renameCodes, keepDataOn: { NAME_NOT_ALLOWED: { reason: 'word' } }");
  });

  it('the domains routes keep two dates (the transfer lock\'s end, on a lock change and on a transfer-code request, and a renewal\'s current expiry), the field a buy\'s contact refusal names, the limit a buy reached and whether a refused nameserver move put the lock back', () => {
    const text = sources['../pages/domains/routes.ts'] ?? '';
    const defs = text.split(/\n(?=  [A-Za-z]+: defineRoute\()/).filter((d) => /\bkeepDataOn\b/.test(d));
    const declared = Object.fromEntries(defs.map((d) => [/^\s*([A-Za-z]+):/.exec(d)![1], /keepDataOn:\s*(\{[^\n]*?\}\s*\})/.exec(d)?.[1]?.replace(/\s+/g, ' ')]));
    expect(declared).toEqual({
      register: "{ DOMAIN_CONTACT_INVALID: { field: 'word' }, DOMAIN_LIMIT_REACHED: { limit: 'key' }, REGISTRATION_AGREEMENT_REQUIRED: { field: 'word' } }",
      nameservers: "{ DOMAIN_NAME_INVALID: { transfer_lock_restored: 'flag', max: 'count' } }",
      registrantSet: "{ REGISTRANT_CHANGE_UNAVAILABLE: { reason: 'word' } }",
      renew: "{ DOMAIN_EXPIRY_CHANGED: { expires_at: 'time' } }",
      recordsReplace: "{ DNS_RECORD_LIMIT_REACHED: { max: 'count' }, DNS_MX_TTL_FIXED: { index: 'count' } }",
      point: "{ DNS_RECORD_LIMIT_REACHED: { max: 'count' } }",
      transferLock: "{ DOMAIN_TRANSFER_PROHIBITED: { until: 'time' } }",
      transferCodeRequest: "{ DOMAIN_TRANSFER_PROHIBITED: { until: 'time' } }",
      transferCodeCancel: "{ DOMAIN_OPERATION_IN_PROGRESS: { reason: 'word' } }",
      whoisPrivacy: "{ DOMAIN_ACTION_NOT_OFFERED: { reason: 'word' } }",
    });
  });

  it('the free address routes, on exactly create and update, keep the change limit reached and when the next change is possible, and on create the plan an address needs', () => {
    const text = sources['../pages/domains/addresses/routes.ts'] ?? '';
    expect(text.match(/\bkeepDataOn\b/g)).toHaveLength(2);
    const defs = text.split(/\n(?=  [A-Za-z]+: defineRoute\()/).filter((d) => /\bkeepDataOn\b/.test(d));
    // The whole line, so that a field or a code added anywhere on it shows.
    const declared = Object.fromEntries(defs.map((d) => [/^\s*([A-Za-z]+):/.exec(d)![1], /keepDataOn:\s*([^\n]*)/.exec(d)?.[1]]));
    expect(declared).toEqual({
      create: "{ ADDRESS_CHANGE_LIMIT: WAIT, ADDRESS_PLAN_REQUIRED: { min_plan: 'key' } },",
      update: '{ ADDRESS_CHANGE_LIMIT: WAIT },',
    });
    // Both name the same fields through one constant.
    expect(/\bconst WAIT = ([^\n]*)/.exec(text)?.[1]).toBe("{ limit: 'key', max: 'count', retry_at: 'time' } as const;");
  });

  it('on exactly send, reply, forward, destinationAdd, domainRemove, subdomainSet, subdomainRemove, mailboxAdd and addressAdd, each with its code and fields', () => {
    const text = sources['../pages/mail/routes.ts'] ?? '';
    // a route's definition starts at its key at two spaces and ends before the next such key
    const defs = text.split(/\n(?=  [A-Za-z]+: defineRoute\()/).filter((d) => /\bkeepDataOn\b/.test(d));
    const declared = Object.fromEntries(defs.map((d) => [/^\s*([A-Za-z]+):/.exec(d)![1], /keepDataOn:\s*(\{[^\n]*?\}\s*\})/.exec(d)?.[1]?.replace(/\s+/g, ' ')]));
    // Losing one declaration (or a field of one) fails here, not only adding one elsewhere.
    expect(Object.keys(declared).sort()).toEqual([...ALLOWED].sort());
    const inUse = "{ MAIL_DOMAIN_IN_USE: { mailbox_ids: 'ids' } }";
    const sends = "{ MAIL_SEND_LIMIT_REACHED: { limit: 'key' }, VALIDATION_ERROR: { field: 'key' } }";
    const names = "{ MAIL_INVALID: { field: 'key' } }";
    expect(declared).toEqual({
      send: sends,
      reply: "{ MAIL_REPLY_RECIPIENTS_CHANGED: { to: 'addresses', cc: 'addresses' }, MAIL_SEND_LIMIT_REACHED: { limit: 'key' }, VALIDATION_ERROR: { field: 'key', address: 'address' } }",
      forward: sends,
      destinationAdd: "{ MAIL_DESTINATION_REFUSED: { reason: 'key' } }",
      domainRemove: inUse,
      subdomainSet: inUse,
      subdomainRemove: inUse,
      mailboxAdd: "{ MAIL_INVALID: { field: 'key' }, MAIL_LIMIT_REACHED: { limit: 'key', tier: 'key', unlocked_by: 'key', max: 'count' } }",
      addressAdd: names,
    });
  });

  it('a declared route keeps nothing but its kinds: the codes it lists are the only ones that keep data', async () => {
    const e = await refusal(remove, 409, 'MAIL_DOMAIN_IN_USE', { mailbox_ids: [ID], note: 'x' }, { params: { id: ID } });
    expect(Object.keys(e.refusalData ?? {})).toEqual(['mailbox_ids']);
  });
});

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }
async function send(route: typeof reply | typeof remove | typeof plain, status: number, code: string, data: unknown, name: string, params: Record<string, string> = { id: ID, mid: ID }): Promise<SourceResult<unknown>> {
  boot({});
  queryClient.clear();
  onFetch(() => ({ status, body: { error: code, message: 'no', data } }));
  const src = coreSource(name, { reads: {}, changes: { go: { route, input: () => ({ params, ...(route === reply ? { body: { text: 'x' } } : route === plain ? { body: {} } : {}) }), reads: [] } } } as never);
  let m!: UseMutationResult<SourceResult<unknown>, SourceError, void>;
  function Probe() { m = src.useMutation<unknown, void>('go'); return null; }
  render(<Probe />, { wrapper: wrap });
  await act(flush);
  let r!: SourceResult<unknown>;
  await act(async () => { r = await m.mutateAsync(); await flush(); });
  return r;
}

describe('keepDataOn: the change result', () => {
  it('a refused send on an opted-in route carries refusalData beside its code and status', async () => {
    const r = await send(reply, 409, 'MAIL_REPLY_RECIPIENTS_CHANGED', { to: ['a@b.test'], cc: [], junk: 1 }, 'kdo-a');
    expect(r).toMatchObject({ outcome: 'failed', code: 'MAIL_REPLY_RECIPIENTS_CHANGED', status: 409, refusalData: { to: ['a@b.test'], cc: [] } });
  });
  it('a route that did not opt in answers exactly as before: no refusalData', async () => {
    const r = await send(plain, 409, 'MAIL_DOMAIN_IN_USE', { mailbox_ids: [ID] }, 'kdo-b', { id: ID });
    expect(r).not.toHaveProperty('refusalData');
    expect(r).toMatchObject({ outcome: 'failed', code: 'MAIL_DOMAIN_IN_USE', status: 409 });
  });
  it('a hostile payload leaves the result with no refusalData', async () => {
    const r = await send(remove, 409, 'MAIL_DOMAIN_IN_USE', { mailbox_ids: Array.from({ length: 600 }, () => ID) }, 'kdo-c', { id: ID });
    expect(r).not.toHaveProperty('refusalData');
  });
});
