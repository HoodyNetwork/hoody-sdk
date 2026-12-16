// Vitest: how a paid server is named in rows, Pay now, dialogs, bands and the Home widget. A named server is its name;
// an unnamed one is "{plan} server" alone, and two unnamed servers on one plan each add their short id, so no two
// servers the person acts on read the same.
import { describe, expect, it } from 'vitest';
import { displayHost } from './logic';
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
  it('a named server is its name; one unnamed server is "{plan} server"', () => {
    expect(displayHost(row('a1', { host: 'n12', unnamed: false }), t)).toBe('n12');
    const lone = row('aaaa000011112222');
    expect(displayHost(lone, t, [lone, row('b2', { host: 'n12', unnamed: false })])).toBe('Plus server');
  });

  it('two unnamed servers on one plan read apart, each with its short id', () => {
    const a = row('aaaa000011112222');
    const b = row('bbbb000033334444');
    const among = [a, b, row('cccc000055556666', { title: 'Pro' })];
    expect(displayHost(a, t, among)).toBe('Plus server #11112222');
    expect(displayHost(b, t, among)).toBe('Plus server #33334444');
    // The Pro server has no twin.
    expect(displayHost(among[2]!, t, among)).toBe('Pro server');
  });
});
