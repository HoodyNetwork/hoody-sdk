// Vitest: the Email page's row parsers, one table per wire shape: the real row as the API answers it, one malformed
// row per field read (a wrong type, and for a field the API always sends, its absence), a contradiction where the shape
// has one, and for each field a mutant parser that skips its check, which that field's malformed row must catch.
import { describe, expect, it } from 'vitest';
import { HeldIdentity, mailTable } from './data';
import {
  REPORT_KINDS, attachmentRisk, defaultPlatformDomain, domainOfAddress, parseAddress, parseDestination, parseDomain, parseExport, parseFwdRule, parseHook, parseHookDelivery, parseMailbox, parseOptOut,
  parseSend, parseSenderRule, parseThread, parseUsage, senderWarnings, type Mailbox, type PlatformDomain,
} from './logic';
import { mailboxesOn, sameSet } from './parts/common';

const T = 1_765_000_000;
const MB = '7b0000000000000000000001';
const id = (n: number) => n.toString(16).padStart(24, 'a');

interface Table {
  readonly parse: (r: unknown) => unknown;
  readonly real: Record<string, unknown>;
  /** field → a value of the wrong type for it. */
  readonly wrong: Record<string, unknown>;
  /** Fields the API always sends: a row without one is refused. */
  readonly always: readonly string[];
  /** Rows that contradict themselves. */
  readonly contradictions?: readonly (readonly [string, Record<string, unknown>])[];
}

const TABLES: Record<string, Table> = {
  mailbox: {
    parse: parseMailbox,
    real: {
      id: MB, address: 'ada@hoody.email', display_name: 'Ada', signature_text: null, state: 'active', role: 'owner', unread: { inbox: 2, held: 0, spam: 1 },
      storage: { used_bytes: 1000, max_bytes: 2_147_483_648, as_of: T }, plus_addressing: true, created_at: T, revision: 1, retention_days: 'none', trash_days: 30,
      realm_ids: [], project_id: null, pgp_encrypt_fingerprint: null,
    },
    wrong: {
      id: 7, address: 7, display_name: 7, signature_text: 7, state: 7, role: 7, unread: 'x', storage: null, plus_addressing: 'yes', created_at: 'today',
      retention_days: 'forever', trash_days: 'x', realm_ids: 'r1', project_id: 7, pgp_encrypt_fingerprint: 7, is_default: false, revision: 'x',
    },
    always: ['id', 'address', 'display_name', 'signature_text', 'state', 'role', 'unread', 'storage', 'plus_addressing', 'created_at'],
    contradictions: [['being deleted without its restore answer', { state: 'deleting', restore_until: T }]],
  },
  address: {
    parse: parseAddress,
    real: { id: id(1), mailbox_id: MB, address: 'shop@ada.hoody.email', domain: 'subdomain', platform_domain_id: id(2), domain_id: null, kind: 'alias', generated: false, note: null, state: 'active', expires_at: null, created_at: T },
    wrong: { id: 7, mailbox_id: 7, address: 7, kind: 7, state: 7, generated: 'no', note: 7, expires_at: 'soon', created_at: 'today' },
    always: ['id', 'mailbox_id', 'address', 'kind', 'state', 'generated', 'created_at'],
  },
  domain: {
    parse: parseDomain,
    real: {
      id: id(3), name: 'ada.example.test', name_unicode: 'ada.example.test', state: 'verified', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false,
      catch_all_mailbox_id: null, realm_ids: [], last_check_at: T, next_check_at: T + 3600, created_at: T, revision: 1,
    },
    wrong: { id: 7, name: 7, state: 7, mx_state: 7, dkim_state: 7, catch_all_enabled: 'no', catch_all_mailbox_id: 7, last_check_at: 'x', next_check_at: 'x', dns_records: 'x' },
    always: ['id', 'name', 'state', 'mx_state', 'dkim_state'],
  },
  hook: {
    parse: parseHook,
    real: {
      id: id(4), kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000,
      on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: T, updated_at: T,
    },
    wrong: { id: 7, kind: 7, target_kind: 7, url: 7, computer_id: 7, port: '80', path: 7, mailbox_ids: 'all', timeout_ms: 'x', on_timeout: 7, state: 7, pause_reason: 7, fail_streak: 'x', secret_last4: 7 },
    always: ['id', 'kind', 'target_kind', 'url', 'mailbox_ids', 'timeout_ms', 'on_timeout', 'state', 'fail_streak'],
    contradictions: [['an outside hook without its URL', { url: null }], ['a computer hook without its computer', { target_kind: 'computer', url: null, computer_id: null }]],
  },
  delivery: {
    parse: parseHookDelivery,
    real: { delivery_id: id(5), at: T, outcome: 'ok', http_status: 200, latency_ms: 120, decision: null, message_ref: null, attempt: 1, test: false },
    wrong: { delivery_id: 7, at: 'x', outcome: 7, http_status: '200', latency_ms: 'x', decision: 7, test: 'no' },
    always: ['delivery_id', 'at', 'outcome', 'test'],
  },
  senderRule: {
    parse: parseSenderRule,
    real: { id: id(6), mailbox_id: null, list: 'block', match: 'domain', value: 'spam.example.test', note: null, created_at: T },
    wrong: { id: 7, mailbox_id: 7, list: 7, match: 7, value: 7, note: 7 },
    always: ['id', 'list', 'match', 'value'],
  },
  optout: {
    parse: parseOptOut,
    real: { id: id(7), recipient_masked: 'r•••@example.test', source: 'one_click', created_at: T },
    wrong: { id: 7, recipient_masked: 7, source: 7, created_at: 'x' },
    always: ['id', 'recipient_masked', 'source', 'created_at'],
  },
  destination: {
    parse: parseDestination,
    real: { id: id(8), address: 'ada@example.com', state: 'confirmed', pause_reason: null, confirm_sends: 1, last_confirm_at: T, created_at: T, updated_at: T },
    wrong: { id: 7, address: 7, state: 7, pause_reason: 7, last_confirm_at: 'x', updated_at: 'x' },
    always: ['id', 'address', 'state', 'updated_at'],
  },
  fwdRule: {
    parse: parseFwdRule,
    real: {
      id: id(9), source_kind: 'mailbox', source_id: MB, tag: null, destination_ids: [id(8)], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: 'active',
      created_at: T, updated_at: T,
    },
    wrong: { id: 7, source_kind: 7, source_id: 7, tag: 7, destination_ids: 'all', mode: 7, filter: 7, state: 7, effective_state: 7 },
    always: ['id', 'source_kind', 'source_id', 'destination_ids', 'mode', 'filter', 'state', 'effective_state'],
    contradictions: [['paused but effectively active', { state: 'paused', effective_state: 'active' }], ['a tag rule without its tag', { source_kind: 'tag', tag: null }]],
  },
  send: {
    parse: parseSend,
    real: {
      id: id(10), mailbox_id: MB, kind: 'compose', state: 'deferred', block_reason: null, recipient_count: 1, size_bytes: 4200, created_at: T, updated_at: T,
      recipients: [{ idx: 0, role: 'to', domain: 'example.test', status: 'deferred', internal: false, smtp_enhanced: '4.2.0', attempts: 2, next_attempt_at: T + 600, address: 'bo@example.test' }],
    },
    wrong: { id: 7, mailbox_id: 7, state: 7, block_reason: 7, unconfirmed: 'yes', created_at: 'x', recipients: 'all' },
    always: ['id', 'mailbox_id', 'state'],
    contradictions: [['sent with a recipient still deferred', { state: 'sent' }]],
  },
  export: {
    parse: parseExport,
    real: { id: id(11), mailbox_id: MB, state: 'ready', size_bytes: 1_400_000, expires_at: 4_000_000_000, created_at: T },
    wrong: { id: 7, state: 7, size_bytes: 'big', expires_at: 'x' },
    always: ['id', 'state'],
  },
  thread: {
    parse: parseThread,
    real: { mailbox_id: MB, thread_id: 't0001', subject: 'Hello', participants: ['bo@example.test'], message_count: 2, unread_count: 1, last_at: T, has_attachments: false },
    wrong: { mailbox_id: 7, thread_id: 7, subject: 7, participants: 'bo', message_count: 'x', unread_count: 'x', last_at: 'x', has_attachments: 'no' },
    always: ['mailbox_id', 'thread_id', 'subject', 'participants', 'message_count', 'unread_count', 'last_at', 'has_attachments'],
    contradictions: [['more unread than messages', { unread_count: 3 }]],
  },
};

const without = (o: Record<string, unknown>, k: string) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k));

describe.each(Object.entries(TABLES))('parser table: %s', (_name, t) => {
  it('reads the real row', () => {
    expect(t.parse(t.real)).not.toBeNull();
  });
  it.each(Object.entries(t.wrong))('refuses %s of the wrong type', (field, bad) => {
    expect(t.parse({ ...t.real, [field]: bad })).toBeNull();
  });
  it.each(t.always.map((f) => [f]))('refuses a row without %s', (field) => {
    expect(t.parse(without(t.real, field))).toBeNull();
  });
  it.each((t.contradictions ?? []).map(([what, patch]) => [what, patch] as const))('refuses a contradiction: %s', (_what, patch) => {
    expect(t.parse({ ...t.real, ...patch })).toBeNull();
  });
  it.each(Object.entries(t.wrong))('a mutant that skips the %s check lets its malformed row through', (field, bad) => {
    // The mutant puts the real value back before parsing: that field's check is gone, so its malformed row parses.
    const row = { ...t.real, [field]: bad };
    const mutant = (r: Record<string, unknown>) => t.parse({ ...r, [field]: t.real[field] });
    expect(t.parse(row)).toBeNull();
    expect(mutant(row)).not.toBeNull();
  });
  it('never refuses a field it does not read (an added API field is ignored)', () => {
    expect(t.parse({ ...t.real, a_field_from_later: { any: 'thing' } })).not.toBeNull();
  });
});

describe('reader marks and the report choices', () => {
  it('sender warnings: the known flags only, most serious first', () => {
    expect(senderWarnings(['first_contact', 'dmarc_fail', 'a_flag_from_later', 'brand_non_hoody'])).toEqual(['brand_non_hoody', 'dmarc_fail', 'first_contact']);
    expect(senderWarnings([])).toEqual([]);
  });
  it('attachment risk: none unmarked, high a warning, low or unknown a caution', () => {
    expect(attachmentRisk('none')).toBeNull();
    expect(attachmentRisk('high')).toBe('warning');
    expect(attachmentRisk('low')).toBe('caution');
    expect(attachmentRisk('a_level_from_later')).toBe('caution');
  });
  it('report: the kinds offered, and the sender domain after the last @', () => {
    expect(REPORT_KINDS).toEqual(['spam', 'phishing', 'malware', 'other']);
    expect(domainOfAddress('ada@example.test')).toBe('example.test');
    expect(domainOfAddress('"a@b"@example.test')).toBe('example.test');
  });
});

describe('an address past its expiry', () => {
  const row = { id: id(1), mailbox_id: MB, address: 'signup-x7@ada.hoody.email', kind: 'throwaway', generated: true, note: null, created_at: T };
  it('reads as expired when active or paused, and keeps the API state otherwise', () => {
    const past = Math.floor(Date.now() / 1000) - 60, later = Math.floor(Date.now() / 1000) + 3600;
    expect(parseAddress({ ...row, state: 'active', expires_at: past })?.state).toBe('expired');
    expect(parseAddress({ ...row, state: 'paused', expires_at: past })?.state).toBe('expired');
    expect(parseAddress({ ...row, state: 'burned', expires_at: past })?.state).toBe('burned');
    expect(parseAddress({ ...row, state: 'active', expires_at: later })?.state).toBe('active');
    expect(parseAddress({ ...row, state: 'active', expires_at: null })?.state).toBe('active');
  });
});

describe('usage: the image proxy flag', () => {
  const raw = { items: [], sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, mailboxes: [] };
  it('read when sent, off when absent, refused when not a boolean', () => {
    expect(parseUsage({ ...raw, image_proxy: true })?.imageProxy).toBe(true);
    expect(parseUsage(raw)?.imageProxy).toBe(false);
    expect(parseUsage({ ...raw, image_proxy: 'yes' })).toBeNull();
  });
});

describe('what removing a domain takes along, and the confirmed set', () => {
  const mb = (n: number, address: string, state: Mailbox['state'], role: Mailbox['role'] = 'owner') => ({ id: id(n), address, state, role }) as unknown as Mailbox;
  const list = [
    mb(1, 'ada@ada.example.test', 'active'),
    mb(2, 'old@ADA.example.test', 'deleting'),
    mb(3, 'gone@ada.example.test', 'purged'),
    mb(4, 'shared@ada.example.test', 'active', 'edit'),
    mb(5, 'ada@sub.ada.example.test', 'active'),
    mb(6, 'ada@other.test', 'active'),
  ];
  it('counts own live and still-deleting mailboxes on the domain, in any case; never purged, shared or a subdomain', () => {
    expect(mailboxesOn(list, 'Ada.Example.Test').map((m) => m.id)).toEqual([id(1), id(2)]);
    expect(mailboxesOn(list, 'none.test')).toEqual([]);
  });
  it('sameSet: the same addresses in any order; a missing, an extra or a repeated one is another set', () => {
    expect(sameSet(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameSet([], [])).toBe(true);
    expect(sameSet(['a'], ['a', 'b'])).toBe(false);
    expect(sameSet(['a', 'b'], ['a', 'c'])).toBe(false);
    expect(sameSet(['a', 'a'], ['a', 'b'])).toBe(false);
  });
});

describe('the offered-domain picker', () => {
  const pd = (n: number, isDefault: boolean, usable: boolean) => ({ id: id(n), name: `d${n}.test`, isDefault, subdomains: true, usable }) as PlatformDomain;
  it('preselects the default when it is usable', () => {
    expect(defaultPlatformDomain([pd(1, false, true), pd(2, true, true)])?.id).toBe(id(2));
  });
  it('an unusable default falls back to the first usable one', () => {
    expect(defaultPlatformDomain([pd(1, true, false), pd(2, false, false), pd(3, false, true)])?.id).toBe(id(3));
  });
  it('with no usable domain nothing is preselected', () => {
    expect(defaultPlatformDomain([pd(1, true, false), pd(2, false, false)])).toBeNull();
    expect(defaultPlatformDomain([])).toBeNull();
  });
});

describe('catch-all on a domain', () => {
  const real = {
    id: id(3), name: 'ada.example.test', state: 'active', mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: true, catch_all_mailbox_id: MB, last_check_at: T, next_check_at: null,
  };
  it('reads on with its mailbox, and off with none', () => {
    expect(parseDomain(real)).toMatchObject({ catchAll: true, catchAllMailboxId: MB });
    expect(parseDomain({ ...real, catch_all_enabled: false, catch_all_mailbox_id: null })).toMatchObject({ catchAll: false, catchAllMailboxId: null });
  });
  it('refuses a target that is not an id or null', () => {
    expect(parseDomain({ ...real, catch_all_mailbox_id: 7 })).toBeNull();
  });
});

describe('DNS records: what the last check saw', () => {
  const row = (rec: Record<string, unknown>) => parseDomain({
    id: id(3), name: 'ada.example.test', state: 'verified', mx_state: 'missing', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null, last_check_at: T, next_check_at: null,
    dns_records: [rec],
  })?.records?.[0]?.ok;
  it('a TXT value matches exactly (outer spaces dropped, case kept)', () => {
    expect(row({ record: 'proof', type: 'TXT', name: '_hoody.ada.example.test', value: 'hoody-verify=AbC', observed: ['  hoody-verify=AbC '] })).toBe(true);
    expect(row({ record: 'proof', type: 'TXT', name: '_hoody.ada.example.test', value: 'hoody-verify=AbC', observed: ['hoody-verify=abc'] })).toBe(false);
  });
  it('a hostname matches in any case and with or without its final dot', () => {
    expect(row({ record: 'mx', type: 'MX', name: 'ada.example.test', value: 'mx.hoody.email', priority: 10, observed: ['MX.Hoody.Email.'] })).toBe(true);
    expect(row({ record: 'mx', type: 'MX', name: 'ada.example.test', value: 'mx.hoody.email', priority: 10, observed: ['mx.other.email'] })).toBe(false);
  });
  it('before any check it is unknown', () => {
    expect(row({ record: 'mx', type: 'MX', name: 'ada.example.test', value: 'mx.hoody.email', observed: null })).toBeNull();
  });
});

describe('a create proved made frees its key', () => {
  const CREATES = ['domainAdd', 'mailboxAdd', 'addressAdd', 'exportStart', 'hookAdd', 'destinationAdd', 'fwdRuleAdd'];
  const changes = (mailTable.changes ?? {}) as Record<string, { lockKey?: (v: unknown) => unknown }>;
  it.each(CREATES)('%s: the held identity stands for the vars it was made from', (name) => {
    const lockKey = changes[name]?.lockKey;
    expect(lockKey).toBeTypeOf('function');
    const identity = { any: 'held value', n: 1 };
    expect(lockKey!(new HeldIdentity(identity))).toBe(identity);
  });
});
