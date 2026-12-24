// The settings screens' rules that hold without a browser: a public key read without user ids, held writes that keep
// URLs, addresses and auto-reply words out of their keys, how a paused forwarding address restarts, the rotate dialog's
// overlap, the export list's polling, and a delivery log page that mixes every outcome.
import { describe, expect, it } from 'vitest';
import { autoReplyMark, mailTable } from './data';
import {
  DEST_STATES, HOOK_OUTCOMES, armorPublicKey, keyFileKind, rulesForMailbox, destRestart, destSuppressed, exportsPoll, hookPatch, hookPatchWidens, parseExport, parseHook, parseHookDelivery, parsePaged, parsePgpKey, trashDaysCap, type DestState, type ExportState,
  type Hook, type HookDraft,
} from './logic';
import strings from './strings.en.json';

const T = 1_765_000_000;
const id = (n: number) => n.toString(16).padStart(24, 'c');
type Change = { lockKey?: (v: unknown) => unknown; identity?: (v: unknown) => unknown; proves?: (identity: unknown, answers: readonly (readonly unknown[])[]) => unknown };
const change = (k: string): Change => (mailTable.changes as Record<string, Change>)[k]!;
/** Everything a held change keeps about its write. */
const kept = (k: string, v: unknown): string => {
  const c = change(k);
  return JSON.stringify([c.lockKey?.(v), c.identity?.(v)]);
};

describe('mail settings: public keys', () => {
  const key = { id: id(1), address_id: id(2), fingerprint: 'A1B2C3D4E5F60718293A4B5C6D7E8F9012345678', wkd_published: false };
  it('reads a key whose answer lists no user ids, with none', () => {
    expect(parsePgpKey(key)).toEqual({ id: id(1), addressId: id(2), fingerprint: key.fingerprint, uids: [], wkd: false });
  });
  it('reads the user ids when they are listed, and refuses a malformed list', () => {
    expect(parsePgpKey({ ...key, uids: ['Ada <ada@hoody.email>'] })?.uids).toEqual(['Ada <ada@hoody.email>']);
    expect(parsePgpKey({ ...key, uids: 'Ada' })).toBeNull();
    expect(parsePgpKey({ ...key, uids: [7] })).toBeNull();
  });
});

describe('mail settings: held writes keep words out of their keys', () => {
  it('a webhook URL is kept only as a mark, and two URLs give two marks', () => {
    const v = (url: string) => ({ kind: 'incoming', target: 'external', url, mailboxes: [], timeoutMs: 5000, onTimeout: 'spam' });
    const a = kept('hookAdd', v('https://hooks.example.test/secret-path?token=abc'));
    expect(a).not.toMatch(/hooks\.example|secret-path|token|https/);
    expect(a).not.toBe(kept('hookAdd', v('https://other.example.test/mail')));
  });
  it('a computer target is kept only as a mark', () => {
    const k = kept('hookAdd', { kind: 'incoming', target: 'computer', computer: id(5), port: 8080, path: '/private-path', mailboxes: [], timeoutMs: 5000, onTimeout: 'spam' });
    expect(k).not.toMatch(/private-path/);
    expect(k).not.toContain(id(5));
  });
  it('a forwarding address is kept only as a mark, the same for any letter case', () => {
    const k = kept('destinationAdd', { address: 'Ada.Private@Example.com' });
    expect(k).not.toMatch(/@|private|example/);
    expect(k).toBe(kept('destinationAdd', { address: 'ada.private@example.com' }));
  });
  it('an auto-reply keeps a mark of its words and schedule, never the words', () => {
    const v = { mb: id(9), enabled: true, subject: 'Away until Monday', body: 'Call me at +44 20 7946 0000', startsAt: 1_700_000_000_500, endsAt: null, onceDays: 4 };
    const k = kept('autoReplySet', v);
    expect(k).not.toMatch(/Away|Monday|Call me|\+44/);
    expect(k).toContain(autoReplyMark(v.subject, v.body, v.startsAt, null, 4));
    // The schedule counts to the second, as the API keeps it: a change of a few ms is the same save; a later day is not.
    expect(autoReplyMark(v.subject, v.body, 1_700_000_000_900, null, 4)).toBe(autoReplyMark(v.subject, v.body, v.startsAt, null, 4));
    expect(autoReplyMark(v.subject, v.body, v.startsAt + 86_400_000, null, 4)).not.toBe(autoReplyMark(v.subject, v.body, v.startsAt, null, 4));
  });
});

describe('mail settings: a paused forwarding address', () => {
  const d = (state: DestState, pauseReason: string | null) => ({ state, pauseReason });
  it('after a bounce: Resume, straight back to confirmed', () => {
    expect(destRestart(d('paused_bounce', 'bounce'))).toEqual({ label: 'fwd.resume', state: 'confirmed' });
    expect(strings['fwd.resume']).not.toBe(strings['fwd.confirmAgain']);
  });
  it('after a spam mark that is not on the do-not-forward list: Confirm again, through a fresh confirmation', () => {
    expect(destRestart(d('paused_complaint', null))).toEqual({ label: 'fwd.confirmAgain', state: 'pending' });
  });
  it.each(['declined', 'complaint'])('on the do-not-forward list (%s): no restart, removal only', (why) => {
    expect(destSuppressed(d('paused_complaint', why))).toBe(true);
    expect(destRestart(d('paused_complaint', why))).toBeNull();
  });
  it('an address that is not paused has nothing to restart', () => {
    for (const s of DEST_STATES.filter((x) => x !== 'paused_bounce' && x !== 'paused_complaint')) expect(destRestart(d(s, null))).toBeNull();
  });
});

describe('mail settings: webhook secrets', () => {
  it('the rotate dialog says the old secret keeps working for 24 hours (the API overlap)', () => {
    expect(strings['hook.rotateBody']).toMatch(/\b24 more hours\b/);
  });
});

describe('mail settings: export polling', () => {
  const row = (state: ExportState) => ({ state });
  it.each(['queued', 'building'] as const)('polls while an export is %s', (s) => {
    expect(exportsPoll([row('ready'), row(s)])).toBe(true);
  });
  it('stops once every export has settled, and before the list is read', () => {
    expect(exportsPoll([row('ready'), row('failed'), row('expired'), row('canceled')])).toBe(false);
    expect(exportsPoll([])).toBe(false);
    expect(exportsPoll(undefined)).toBe(false);
  });
  it('a ready export past its expiry reads as expired, so it neither polls nor offers its download', () => {
    const x = parseExport({ id: id(3), state: 'ready', size_bytes: 1024, expires_at: T, created_at: T - 3600 });
    expect(x?.state).toBe('expired');
    expect(exportsPoll(x ? [x] : [])).toBe(false);
  });
});

describe('mail settings: a webhook delivery log page', () => {
  it('a page that mixes every outcome reads in full, each row with its own words', () => {
    const items = HOOK_OUTCOMES.map((outcome, i) => ({
      delivery_id: `d-${i}`, outcome, at: T - i, http_status: outcome === 'ok' || outcome === 'http_error' ? (outcome === 'ok' ? 200 : 502) : null,
      latency_ms: outcome.startsWith('skipped_') || outcome === 'hook_unavailable' || outcome === 'pending' ? null : 120, decision: outcome === 'ok' ? 'accept' : null, test: i % 2 === 0,
    }));
    const page = parsePaged({ items, next_cursor: 'c2' }, parseHookDelivery);
    expect(page?.items.map((r) => r.result)).toEqual([...HOOK_OUTCOMES]);
    expect(page?.next).toBe('c2');
    const words = strings as Record<string, string>;
    for (const o of HOOK_OUTCOMES) expect(words[`hook.result.${o}`], o).toBeTruthy();
  });
  it('an address Hoody refuses to call reads as no connection, also in the word of an older API', () => {
    expect(parseHookDelivery({ delivery_id: 'd-1', outcome: 'refused_target', at: T, http_status: null, latency_ms: null, decision: null, test: false })?.result).toBe('connect_error');
  });
});

describe('mail settings: a webhook edit sends only what changed', () => {
  const raw = {
    id: id(5), kind: 'incoming_strict', target_kind: 'external', url: 'https://hooks.example.net/in', computer_id: null, port: null, path: null,
    mailbox_ids: [id(6), id(7)], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'ab12',
  };
  const h = parseHook(raw) as Hook;
  const same: HookDraft = { target: 'external', url: raw.url, computer: undefined, port: 8080, path: '/', mailboxIds: [id(7), id(6)], timeoutMs: 5000, onTimeout: 'spam' };
  it('nothing changed: an empty patch', () => {
    expect(hookPatch(h, same)).toEqual({});
  });
  it('a timeout-only edit carries no target and no mailboxes, and needs manage only', () => {
    const p = hookPatch(h, { ...same, timeoutMs: 8000 });
    expect(p).toEqual({ timeout_ms: 8000 });
    expect(hookPatchWidens(h, p)).toBe(false);
  });
  it('a new address is sent whole with its kind, and widens', () => {
    const p = hookPatch(h, { ...same, url: 'https://other.example.net/in' });
    expect(p).toEqual({ target_kind: 'external', url: 'https://other.example.net/in' });
    expect(hookPatchWidens(h, p)).toBe(true);
  });
  it('dropping a mailbox narrows; adding one or choosing every mailbox widens', () => {
    expect(hookPatchWidens(h, hookPatch(h, { ...same, mailboxIds: [id(6)] }))).toBe(false);
    expect(hookPatchWidens(h, hookPatch(h, { ...same, mailboxIds: [id(6), id(7), id(8)] }))).toBe(true);
    expect(hookPatchWidens(h, hookPatch(h, { ...same, mailboxIds: [] }))).toBe(true);
  });
  it('the held edit keeps only a mark of the patch, and the list showing the fields proves it', () => {
    const patch = { target_kind: 'external', url: 'https://other.example.net/in' };
    expect(kept('hookEdit', { id: h.id, patch })).not.toContain('other.example');
    const ident = change('hookEdit').identity?.({ id: h.id, patch });
    const page = (url: string) => ({ items: [parseHook({ ...raw, url })], next: null });
    expect(change('hookEdit').proves?.(ident, [[page(raw.url)]])).toBeUndefined();
    expect(change('hookEdit').proves?.(ident, [[page(patch.url)]])).toBe('applied');
  });
});

describe('mail settings: a webhook call skipped because the name lookup failed', () => {
  it('has its own result and words, never "Other result"', () => {
    const words = strings as Record<string, string>;
    expect(parseHookDelivery({ delivery_id: 'd-1', outcome: 'skipped_dns', at: T, http_status: null, latency_ms: null, decision: null, test: false })?.result).toBe('skipped_dns');
    expect(words['hook.result.skipped_dns']).toBeTruthy();
    expect(words['hook.result.skipped_dns']).not.toBe(words['hook.result.other']);
  });
});

describe('mail settings: lists the API may grow', () => {
  it('an outcome this page does not know reads as an "other" row; a non-text one is still malformed', () => {
    expect(parseHookDelivery({ delivery_id: 'd-1', outcome: 'skipped_new_reason', at: T, http_status: null, latency_ms: null, decision: null, test: false })?.result).toBe('other');
    expect(parseHookDelivery({ delivery_id: 'd-1', outcome: 7, at: T, http_status: null, latency_ms: null, decision: null, test: false })).toBeNull();
    expect((strings as Record<string, string>)['hook.result.other']).toBeTruthy();
  });
});

describe('mail settings: removals are proved by their own mailbox only', () => {
  const page = (of: string, ids: string[]) => ({ items: ids.map((x) => ({ id: x })), next: null, of });
  it('another mailbox\'s list never proves an export gone; its own list does', () => {
    const ident = change('exportRemove').lockKey?.({ id: id(9), mb: id(1) });
    expect(change('exportRemove').proves?.(ident, [[page(id(2), [])]])).toBeUndefined();
    expect(change('exportRemove').proves?.(ident, [[page(id(1), [id(9)])]])).toBeUndefined();
    expect(change('exportRemove').proves?.(ident, [[page(id(1), [])]])).toBe('applied');
  });
  it('a sender rule keeps only a mark of its address', () => {
    expect(kept('senderRuleAdd', { mailbox: id(1), list: 'block', match: 'address', value: 'spammer@bad.example' })).not.toContain('bad.example');
  });
});

describe('mail settings: key files', () => {
  const bytes = (...b: number[]) => new Uint8Array(b);
  it('tells armored text from binary packets, and a secret key from a public one in either header format', () => {
    expect(keyFileKind(new TextEncoder().encode('-----BEGIN PGP PUBLIC KEY BLOCK-----'))).toBe('text');
    // Old format: tag in bits 5-2; new format: tag in bits 5-0.
    // A public key is called public only when its packets add up (here: 13 and 3 bytes of body).
    expect(keyFileKind(bytes(0x99, 0x00, 0x0d, ...new Array(13).fill(1)))).toBe('public');
    expect(keyFileKind(bytes(0xc6, 0x03, 1, 2, 3))).toBe('public');
    expect(keyFileKind(bytes(0xc6, 0x33))).toBe('unknown');
    expect(keyFileKind(bytes(0x95, 0x01, 0xd8))).toBe('secret');
    expect(keyFileKind(bytes(0xc5, 0x58))).toBe('secret');
    expect(keyFileKind(bytes(0xc7, 0x58))).toBe('secret');
    expect(keyFileKind(bytes(0x9d, 0x01))).toBe('secret');
    expect(keyFileKind(bytes(0xc2, 0x01))).toBe('unknown');
    expect(keyFileKind(bytes())).toBe('unknown');
  });
  it('armors a binary public key with its CRC-24 checksum', () => {
    // CRC-24 check value of "123456789" is 0x21CF02 (RFC 4880), base64 "Ic8C".
    const a = armorPublicKey(new TextEncoder().encode('123456789'));
    expect(a).toBe('-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nMTIzNDU2Nzg5\n=Ic8C\n-----END PGP PUBLIC KEY BLOCK-----\n');
    const long = armorPublicKey(new Uint8Array(100).fill(0x99));
    expect(long.split('\n').slice(2, 5).map((l) => l.length)).toEqual([64, 64, 8]);
  });
});

describe('mail settings: webhooks and forwarding rules of one mailbox', () => {
  const mb = id(1);
  const hook = (n: number, mailboxIds: string[]): Hook => ({ id: id(40 + n), kind: 'incoming', targetKind: 'external', url: 'https://hooks.example.test/m', computerId: null, port: null, path: null, mailboxIds, timeoutMs: 5000, onTimeout: 'spam', state: 'active', pauseReason: null, failStreak: 0, secretLast4: null });
  const rule = (n: number, sourceKind: 'mailbox' | 'tag' | 'address' | 'domain', sourceId: string) => ({ id: id(80 + n), sourceKind, sourceId, tag: sourceKind === 'tag' ? 'shop' : null, destinationIds: [id(90)], mode: 'keep_copy' as const, filter: 'passed_checks' as const, state: 'active' as const, effectiveState: 'active' as const });
  it('keeps hooks for all mailboxes or this one, and rules on the mailbox, its tags and its addresses', () => {
    const got = rulesForMailbox(mb, [id(5)], [hook(1, []), hook(2, [mb]), hook(3, [id(2)])], [rule(1, 'mailbox', mb), rule(2, 'tag', mb), rule(3, 'address', id(5)), rule(4, 'address', id(6)), rule(5, 'mailbox', id(2)), rule(6, 'domain', mb)]);
    expect(got.hooks.map((h) => h.id)).toEqual([id(41), id(42)]);
    expect(got.rules.map((r) => r.id)).toEqual([id(81), id(82), id(83)]);
  });
});

describe('mail settings: trash days', () => {
  it('the cap is the usage item\'s value in days; a max counts too; none read is no cap', () => {
    expect(trashDaysCap({ key: 'trash_days', kind: 'days', value: 30 })).toBe(30);
    expect(trashDaysCap({ key: 'trash_days', kind: 'days', max: 14 })).toBe(14);
    expect(trashDaysCap({ key: 'trash_days', kind: 'days', value: 'none' })).toBeNull();
    expect(trashDaysCap(undefined)).toBeNull();
  });
});
