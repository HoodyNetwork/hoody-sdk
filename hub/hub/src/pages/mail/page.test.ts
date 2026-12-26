// Vitest: the Email page's parsers (real shapes, a malformed row per field, a contradiction, a mutant) and the page in
// the fixture states it renders.
import { describe, expect, it } from 'vitest';
import { act, cleanup, renderHook, renderPage, screen, waitFor } from '@app/testing';
import { answers, CoreQueryProvider, reply } from '@core';
import { useWrite } from './data';
import { MB_MAIN } from './fixtures';
import { routes } from './routes';
import {
  addressRows, allows, encodedSize, hookUrlProblem, isPrivateKeyBlock, isPublicKeyBlock, isSafeLink, limitState, localPartProblem, outsideHoody, parseAccount, parseAddress,
  domainStepState, parseAddressCheck, parseDomain, parseFromCheck, parseHookDelivery, parseMailbox, parseMessage, parseMessageDetail, parsePaged, parsePlatformDomains, defaultPlatformDomain, parseReceipt, parseSend,
  parseSendAnswer, parseSummary, parseThread, parseUsage, parseViewLink, replySubject, sendingMode, unsubscribeLocked,
} from './logic';
import page from './page';
import { roleAllows } from './parts/common';
import strings from './strings.en.json';

const without = <T extends Record<string, unknown>>(o: T, k: keyof T) => {
  const c = { ...o };
  delete c[k];
  return c;
};

const usage = {
  tier: 'paid', resets_at: 1_761_264_000,
  items: [
    { key: 'max_mailboxes', kind: 'count', max: 10, used: 9, source: 'plan' },
    { key: 'max_aliases', kind: 'count', max: 100, used: 100, source: 'custom' },
    { key: 'max_throwaways', kind: 'count', max: 300 },
    { key: 'custom_domains_allowed', kind: 'feature', allowed: false },
    { key: 'sending_mode', kind: 'enum', value: 'internal_only' },
    { key: 'a_key_from_later', kind: 'count', max: 1 },
  ],
  sending: { mode: 'internal_only', state: 'ok', external_available: false },
  forwarding: { available: 'pilot' }, hooks: { computer_targets_available: true },
  mailboxes: [{ id: 'm1', address: 'ada@hoody.email', storage_used_bytes: 10, storage_max_bytes: 100, sends_today: 1, sends_max: 5 }],
};

describe('mail parsers', () => {
  it('parseUsage reads limits, keeps an absent used unknown, and leaves unknown keys out', () => {
    const u = parseUsage(usage)!;
    expect(u).not.toBeNull();
    expect(limitState(u.items.get('max_mailboxes'))).toBe('near');
    expect(limitState(u.items.get('max_aliases'))).toBe('full');
    expect(limitState(u.items.get('max_throwaways'))).toBe('unknown');
    expect(u.items.get('max_aliases')?.custom).toBe(true);
    expect(allows(u, 'custom_domains_allowed')).toBe(false);
    expect(sendingMode(u)).toBe('internal_only');
    expect(u.forwarding).toBe('pilot');
    expect(u.items.size).toBe(5);
  });
  it('parseUsage refuses a malformed item and mode, and reads values it does not know as other or leaves them out', () => {
    expect(parseUsage({ ...usage, items: [{ key: 'max_mailboxes', kind: 7 }] })).toBeNull();
    expect(parseUsage({ ...usage, sending: { ...usage.sending, mode: 7 } })).toBeNull();
    expect(parseUsage({ ...usage, items: [{ key: 'max_mailboxes', kind: 'nope' }] })?.items.size).toBe(0);
    expect(parseUsage({ ...usage, sending: { ...usage.sending, mode: 'some' } })?.sending.mode).toBe('other');
    expect(parseUsage(null)).toBeNull();
  });
  it('parseSummary checks its total against the mailboxes (a contradiction is refused)', () => {
    const s = { mailboxes: [{ id: 'm1', address: 'a@hoody.email', unread: { inbox: 2, held: 0, spam: 1 } }], unread_total: 2, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60 };
    expect(parseSummary(s)?.unreadTotal).toBe(2);
    expect(parseSummary({ ...s, unread_total: 5 })).toBeNull();
    expect(parseSummary(without(s, 'mailboxes'))).toBeNull();
  });
  it('parseAccount reads none as not activated and a subdomain only when it is whole', () => {
    expect(parseAccount({ state: 'none' })?.active).toBe(false);
    const a = parseAccount({ state: 'active', subdomain: { label: 'ada', platform_domain_id: 'p', domain_name: 'ada.hoody.email' }, subdomain_catch_all: true, default_mailbox_id: 'm1', sending_state: 'ok', holds: [] });
    expect(a?.subdomain?.domainName).toBe('ada.hoody.email');
    // A domain name that is not label.domain contradicts itself.
    expect(parseAccount({ state: 'active', subdomain: { label: 'ada', platform_domain_id: 'p', domain_name: 'bob.hoody.email' }, subdomain_catch_all: true, default_mailbox_id: null, sending_state: 'ok', holds: [] })?.subdomain ?? null).toBeNull();
  });
  it('parsePlatformDomains takes at most one default; none (the default is paused) is a list, two are not', () => {
    const one = { items: [{ id: 'a', name: 'hoody.email', is_default: true, subdomains: true, usable: true }, { id: 'b', name: 'two.test', is_default: false, subdomains: false, usable: false, reason: 'tier' }] };
    expect(parsePlatformDomains(one)?.length).toBe(2);
    const none = parsePlatformDomains({ items: [{ ...one.items[0], is_default: false }, one.items[1]] });
    expect(none?.length).toBe(2);
    expect(defaultPlatformDomain(none!)?.id).toBe('a');
    expect(parsePlatformDomains({ items: [one.items[0], { ...one.items[1], is_default: true }] })).toBeNull();
    expect(parsePlatformDomains({ items: [{ ...one.items[0], name: 3 }] })).toBeNull();
  });
  it('parseMailbox, parseAddress and addressRows merge mailboxes and their aliases', () => {
    const mb = { id: 'm1', address: 'ada@hoody.email', display_name: 'Ada', signature_text: null, state: 'active', role: 'owner', unread: { inbox: 0, held: 0, spam: 0 }, storage: { used_bytes: 1, max_bytes: 10, as_of: 1 }, plus_addressing: true, created_at: 1 };
    const ad = { id: 'a1', mailbox_id: 'm1', address: 'shop@ada.hoody.email', kind: 'alias', state: 'active', note: null, generated: false, expires_at: null, created_at: 1 };
    const m = parseMailbox(mb)!;
    expect(m.role).toBe('owner');
    expect(parseMailbox({ ...mb, role: 'boss' })?.role).toBe('other');
    expect(roleAllows('other', 'read')).toBe(false);
    expect(parseMailbox({ ...mb, role: 3 })).toBeNull();
    expect(parseAddress(without(ad, 'mailbox_id'))).toBeNull();
    const rows = addressRows([m], [parseAddress(ad)!, parseAddress({ ...ad, id: 'p1', kind: 'primary', address: 'ada@hoody.email' })!]);
    expect(rows.map((r) => r.kind).sort()).toEqual(['alias', 'mailbox']);
  });
  it('parseMessage, parseThread and parseMessageDetail read the store shapes', () => {
    const msg = { mailbox_id: 'm1', message_id: 'x1', thread_id: 't1', folder: 'inbox', from: 'a@example.test', from_name: 'Acme client', to_address_id: null, tag: 'shop', subject: 'Hi', snippet: 'Hello', received_at: 100, size: 10, unread: true, flagged: false, has_attachments: false, verified_hoody_sender: false, send_id: null, trashed_at: null };
    const r = parseMessage(msg)!;
    expect(r.key).toBe('m1/x1');
    expect(r.at).toBe(100_000);
    // A folder the page does not know yet still shows, as `other`; a missing one is malformed.
    expect(parseMessage({ ...msg, folder: 'elsewhere' })?.folder).toBe('other');
    expect(parseMessage({ ...msg, folder: 7 })).toBeNull();
    expect(parseThread({ mailbox_id: 'm1', thread_id: 't1', subject: 'Hi', participants: ['a@example.test'], message_count: 2, unread_count: 1, last_at: 5, has_attachments: false })?.count).toBe(2);
    const d = parseMessageDetail({ ...msg, to: ['ada@hoody.email'], cc: [], reply_to: null, text: 'hi', has_html: false, remote_resources: 0, attachments: [], verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' }, verdict_reasons: [], encrypted: false });
    expect(d?.senderFlags).toEqual([]);
    expect(d?.purgeAt).toBeNull();
    // has_attachments with an empty list contradicts itself.
    expect(parseMessageDetail({ ...msg, has_attachments: true, to: [], cc: [], reply_to: null, text: '', has_html: false, remote_resources: 0, attachments: [], verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' }, verdict_reasons: [], encrypted: false })).toBeNull();
  });
  it('parseSend refuses a sent roll-up with a recipient still retrying', () => {
    const s = { id: 's1', mailbox_id: 'm1', state: 'sent', created_at: 1, recipients: [{ idx: 0, role: 'to', domain: 'example.test', status: 'sent', internal: true, smtp_enhanced: null, attempts: 1, next_attempt_at: null }] };
    expect(parseSend(s)?.recipients[0]?.internal).toBe(true);
    expect(parseSend({ ...s, recipients: [{ ...s.recipients[0], status: 'deferred' }] })).toBeNull();
    // A state or recipient status the page does not know yet is `other` (neutral words); a missing one is malformed.
    expect(parseSend({ ...s, state: 'lost' })?.state).toBe('other');
    expect(parseSend({ ...s, state: 'lost', recipients: [{ ...s.recipients[0], status: 'parked' }] })?.recipients[0]?.status).toBe('other');
    expect(parseSend({ ...s, state: null })).toBeNull();
    expect(parseSendAnswer({ send_id: 's1', state: 'queued', recipients: [] })?.state).toBe('queued');
    expect(parseSendAnswer({ send_id: 's1', state: 'canceled', recipients: [{ idx: 0, role: 'to', domain: 'example.test', status: 'canceled' }] })?.state).toBe('canceled');
    expect(parseSendAnswer({ send_id: 's1', state: 'lost', recipients: [] })?.state).toBe('other');
    expect(parseSendAnswer({ send_id: 's1', recipients: [] })).toBeNull();
    expect(parseSendAnswer({ send_id: 's1', state: 'queued' })).toBeNull();
  });
  it('parseDomain reads the full and the reduced view, the records with what the check saw, and each step', () => {
    const base = { id: 'd1', name: 'ada.example.test', state: 'verified', mx_state: 'missing', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null, last_check_at: 10, next_check_at: null };
    const recs = [
      { record: 'proof', type: 'TXT', name: '_hoody.ada.example.test', value: 'x', observed: ['x'] },
      { record: 'mx', type: 'MX', name: 'ada.example.test', value: 'mx1.hoody.email', priority: 10, observed: ['MX1.hoody.email.'] },
      { record: 'mx', type: 'MX', name: 'ada.example.test', value: 'mx2.hoody.email', priority: 20, observed: [] },
      { record: 'dkim', type: 'CNAME', name: 'hdy1._domainkey.ada.example.test', value: 'y', observed: null },
    ];
    const full = parseDomain({ ...base, dns_records: recs })!;
    expect(full.records?.map((r) => [r.step, r.ok, r.priority ?? null])).toEqual([['prove', true, null], ['receive', true, 10], ['receive', false, 20], ['sign', null, null]]);
    expect([domainStepState(full, 'prove'), domainStepState(full, 'receive'), domainStepState(full, 'sign')]).toEqual(['done', 'now', 'done']);
    // A working domain is `active`; every state the API answers parses.
    for (const s of ['pending_proof', 'review', 'verified', 'active', 'failing', 'lost', 'suspended']) expect(parseDomain({ ...base, state: s })?.state).toBe(s);
    expect(parseDomain({ ...base, mx_state: 'maybe' })?.mxState).toBe('other');
    expect(parseDomain({ ...base, state: 'archived' })?.state).toBe('other');
    expect(parseDomain({ ...base, mx_state: 7 })).toBeNull();
    expect(parseDomain({ ...base, dns_records: [{ ...recs[0], observed: 'x' }] })).toBeNull();
    expect(parseDomain({ ...base, dns_records: [{ ...recs[0], record: undefined }] })).toBeNull();
    expect(parseDomain({ id: 'd1', name: 'ada.example.test', state: 'verified' })?.reduced).toBe(true);
    expect(parseDomain({ id: 'd1', name: 'ada.example.test', state: 'gone' })?.state).toBe('other');
    expect(parseDomain({ id: 'd1', name: 'ada.example.test', state: 7 })).toBeNull();
  });
  it('parseAddressCheck maps the API reasons to their own words, unavailable stays neutral', () => {
    expect(parseAddressCheck({ available: false, reason: 'retired_own' })).toEqual({ available: false, reason: 'retired' });
    expect(parseAddressCheck({ available: false, reason: 'protected_name' })).toEqual({ available: false, reason: 'reserved' });
    expect(parseAddressCheck({ available: false, reason: 'not_allowed' })).toEqual({ available: false, reason: 'invalid' });
    expect(parseAddressCheck({ available: false, reason: 'lookalike' })).toEqual({ available: false, reason: 'lookalike' });
    expect(parseAddressCheck({ available: false, reason: 'unavailable' })).toEqual({ available: false, reason: 'other' });
    expect(parseAddressCheck({ available: false, reason: 'reserved' })).toEqual({ available: false, reason: 'reserved' });
    // Too short: with the domain's own least number of characters when the API names it, else the general words.
    expect(parseAddressCheck({ available: false, reason: 'too_short', min_length: 5 })).toEqual({ available: false, reason: 'short', min: 5 });
    expect(parseAddressCheck({ available: false, reason: 'too_short' })).toEqual({ available: false, reason: 'invalid' });
    expect(parseAddressCheck({ reason: 'unavailable' })).toBeNull();
  });
  it('parsePlatformDomains reads the neutral reason a realm-limited key gets', () => {
    const items = [{ id: 'a', name: 'hoody.email', is_default: true, subdomains: true, usable: true }, { id: 'b', name: 'two.test', is_default: false, subdomains: false, usable: false, reason: 'unavailable' }];
    expect(parsePlatformDomains({ items })?.[1]?.reason).toBe('unavailable');
  });
  it('roleAllows grants nothing for a mailbox it does not know', () => {
    expect(roleAllows(undefined, 'read')).toBe(false);
    expect(roleAllows('owner', 'delete')).toBe(true);
    expect(roleAllows('edit', 'delete')).toBe(false);
  });
  it('the small readers: checks, receipts, deliveries, view links', () => {
    expect(parseAddressCheck({ available: false, reason: 'unavailable' })).toEqual({ available: false, reason: 'other' });
    expect(parseAddressCheck({ available: 'yes' })).toBeNull();
    expect(parseFromCheck({ sendable: true })).toEqual({ sendable: true });
    expect(parseReceipt({ resource_id: 'r1', created_at: 1 })?.resourceId).toBe('r1');
    expect(parseReceipt({ created_at: 1 })).toBeNull();
    expect(parseHookDelivery({ delivery_id: 'd1', at: 1, outcome: 'ok', http_status: 200, latency_ms: 90, decision: null, message_ref: null, attempt: 1, test: false })?.result).toBe('ok');
    expect(parseViewLink({ url: 'https://api.hoody.com/api/v1/mail/public/view?t=abc' }, 'https://api.hoody.com')).toContain('/mail/public/view?t=');
    expect(parseViewLink({ url: 'https://evil.example.test/api/v1/mail/public/view?t=abc' }, 'https://api.hoody.com')).toBeNull();
    expect(parseViewLink({ url: 'https://api.hoody.com/api/v1/mail/view?t=abc' }, 'https://api.hoody.com')).toBeNull();
    // An unknown origin, or plain http from anywhere but this machine, is refused.
    expect(parseViewLink({ url: 'https://api.hoody.com/api/v1/mail/public/view?t=abc' })).toBeNull();
    expect(parseViewLink({ url: 'http://api.example.test/api/v1/mail/public/view?t=abc' }, 'http://api.example.test')).toBeNull();
    expect(parseViewLink({ url: 'http://localhost:5173/api/v1/mail/public/view?t=abc' }, 'http://localhost:5173')).not.toBeNull();
    expect(parsePaged({ items: [1, 'x'], next_cursor: null }, (r) => (typeof r === 'number' ? r : null))).toBeNull();
  });
  it('compose and form helpers', () => {
    expect(encodedSize(0, [300])).toBeGreaterThan(400);
    expect(outsideHoody('bob@example.test', ['hoody.email'])).toBe(true);
    expect(outsideHoody('bob@hoody.email', ['hoody.email'])).toBe(false);
    expect(unsubscribeLocked(10)).toBe(true);
    expect(replySubject('Re: Hi')).toBe('Re: Hi');
    expect(localPartProblem('a b')).toBe('chars');
    expect(hookUrlProblem('http://x.example.test')).toBe('scheme');
    expect(hookUrlProblem('https://10.0.0.1/x')).toBe('ip_literal');
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
    expect(isPrivateKeyBlock(['-----BEGIN PGP', 'PRIVATE KEY BLOCK-----'].join(' '))).toBe(true);
    expect(isPublicKeyBlock('-----BEGIN PGP PUBLIC KEY BLOCK-----\nx\n-----END PGP PUBLIC KEY BLOCK-----')).toBe(true);
  });
});

describe('mail page', () => {
  it('lists the inbox and opens a conversation in the reader', async () => {
    await renderPage(page, {});
    await waitFor(() => expect(screen.getAllByText('Your invoice for October').length).toBeGreaterThan(0), { timeout: 5000 });
    cleanup();
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await waitFor(() => expect(screen.getAllByRole('button', { name: strings['reader.reply'] }).length).toBeGreaterThan(0), { timeout: 5000 });
    // The reader shows the opened message itself: its facts (Date is the reader's alone) and its sender checks.
    await waitFor(() => expect(screen.getAllByText(strings['reader.date']).length).toBeGreaterThan(0), { timeout: 5000 });
    expect(screen.getAllByText(/^SPF /).length).toBeGreaterThan(0);
    cleanup();
  });
  it('first use offers the first address', async () => {
    await renderPage(page, { state: 'firstUse' });
    await waitFor(() => expect(screen.getAllByText(strings['empty.mail.title']).length).toBeGreaterThan(0), { timeout: 5000 });
    cleanup();
  });
  it('the read error shows a retry', async () => {
    await renderPage(page, { state: 'error' });
    await waitFor(() => expect(screen.getAllByRole('button', { name: /try again/i }).length).toBeGreaterThan(0), { timeout: 5000 });
    cleanup();
  });
});

describe('a create proved made', () => {
  it('frees its key: the next identical create carries a new one', async () => {
    // Every create answer is lost; its receipt is found for any key (it was made).
    const keys: (string | undefined)[] = [];
    const made = { status: 200, body: { statusCode: 200, message: 'OK', data: { resource_id: 'made', created_at: 1_761_264_000 } } };
    const rules = [
      reply(routes.domainAdd, (r) => { keys.push(r.idem); return answers.pending5xx(); }),
      reply(routes.receiptBase, made),
      reply(routes.receipt, made),
    ];
    await renderPage(page, { realm: 'all', rules });
    const w = renderHook(() => useWrite<{ name: string }>('domainAdd'), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await w.result.current.run({ name: 'ada.example.test' })).outcome).toBe('pending'); });
    await waitFor(() => expect(w.result.current.held.length).toBe(1));
    await act(async () => { expect(await w.result.current.check()).toBe(true); });
    await waitFor(() => expect(w.result.current.held.length).toBe(0));
    await act(async () => { await w.result.current.run({ name: 'ada.example.test' }); });
    expect(keys.length).toBe(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
    w.unmount();
    cleanup();
  });
  it('two throwaways after a recovered one are two creates, each with its own key', async () => {
    // The first create's answer is lost and its receipt proves it made; the next two are answered.
    const keys: (string | undefined)[] = [];
    const made = { status: 200, body: { statusCode: 200, message: 'OK', data: { resource_id: 'made', created_at: 1_761_264_000 } } };
    const rules = [
      reply(routes.addressAdd, (r) => { keys.push(r.idem); return keys.length === 1 ? answers.pending5xx() : made; }),
      reply(routes.receiptBase, made),
      reply(routes.receipt, made),
    ];
    await renderPage(page, { realm: 'all', rules });
    const w = renderHook(() => useWrite<{ mailbox: string; kind: 'throwaway' }>('addressAdd'), { wrapper: CoreQueryProvider });
    const vars = { mailbox: MB_MAIN, kind: 'throwaway' } as const;
    await act(async () => { expect((await w.result.current.run(vars)).outcome).toBe('pending'); });
    await waitFor(() => expect(w.result.current.held.length).toBe(1));
    await act(async () => { expect(await w.result.current.check()).toBe(true); });
    await waitFor(() => expect(w.result.current.held.length).toBe(0));
    await act(async () => { expect((await w.result.current.run(vars)).outcome).toBe('done'); });
    await act(async () => { expect((await w.result.current.run(vars)).outcome).toBe('done'); });
    expect(keys.length).toBe(3);
    expect(keys.every((k) => Boolean(k))).toBe(true);
    expect(new Set(keys).size).toBe(3);
    w.unmount();
    cleanup();
  });
});
