// Billing labels keep the subscription id for payment and the server id for disambiguation.
import { describe, expect, it } from 'vitest';
import { displayHost, subRows } from './logic';
import strings from './strings.en.json';

const t = ((k: keyof typeof strings, v?: Record<string, string>) =>
  (strings[k] as string).replace(/\{\{(\w+)\}\}/g, (_, n: string) => v?.[n] ?? '')) as never;
const row = (id: string, over: { host?: string; title?: string; unnamed?: boolean } = {}) => ({
  id,
  host: over.host ?? `#${id.slice(-8)}`,
  title: over.title ?? 'Plus',
  unnamed: over.unnamed ?? true,
});

describe('displayHost', () => {
  it('a named server is its name; an old placeholder falls back to the plan', () => {
    expect(displayHost(row('a1', { host: 'Bright Lynx', unnamed: false }), t)).toBe('Bright Lynx');
    const lone = row('aaaa000011112222');
    expect(displayHost(lone, t, [lone, row('b2', { host: 'Bright Lynx', unnamed: false })])).toBe('Plus');
  });

  it('two unnamed servers use the shortest distinct masked server suffix, never the subscription id', () => {
    const rows = subRows(['1', '2'].map((n) => ({ id: 'sub-' + n, state: 'active', server_id: '0'.repeat(19) + n + 'aaaa',
      server_name: 'paid-2e0a34ab83ef451127a91b0c', plan: { title: 'Plus' }, region: { city: 'Denver' } })), []);
    expect(rows.map((r) => displayHost(r, t, rows))).toEqual(['Plus · Denver · …1aaaa', 'Plus · Denver · …2aaaa']);
  });
});
