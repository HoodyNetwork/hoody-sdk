// Vitest: "Publish for others to find" is offered only for an address on the base domain; a published key can always be taken back.
import { describe, expect, it } from 'vitest';
import { parseAddress, wkdOffered } from './logic';

const row = { id: 'a'.repeat(24), mailbox_id: 'b'.repeat(24), address: 'ada@hoody.email', kind: 'primary', state: 'active', note: null, generated: false, expires_at: null, created_at: 1_760_000_000 };

describe('public keys: who may publish', () => {
  it('reads which kind of domain an address sits on, and an unknown or missing kind as other', () => {
    expect(parseAddress({ ...row, domain: 'base' })?.domain).toBe('base');
    expect(parseAddress({ ...row, domain: 'subdomain' })?.domain).toBe('subdomain');
    expect(parseAddress({ ...row, domain: 'custom' })?.domain).toBe('custom');
    expect(parseAddress({ ...row, domain: 'weird' })?.domain).toBe('other');
    expect(parseAddress(row)?.domain).toBe('other');
  });
  it('offers publishing for the base domain only, and keeps the way back for a key already published', () => {
    expect(wkdOffered(false, 'base')).toBe(true);
    for (const d of ['subdomain', 'custom', 'other', undefined] as const) expect(wkdOffered(false, d)).toBe(false);
    for (const d of ['base', 'subdomain', 'custom', 'other', undefined] as const) expect(wkdOffered(true, d)).toBe(true);
  });
});
