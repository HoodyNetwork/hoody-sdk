// Vitest: the Domains page's questions. The builder lists nine questions in a fixed order, each read from its own
// strings; byId names the same objects. The partners answer names the two accredited registrars by their full legal
// names and IANA registrar IDs, and every language keeps those names, IDs and the platform name exactly as the English.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const IDS = ['partners', 'owner', 'buy', 'privacy', 'renew', 'expire', 'connect', 'point', 'custom'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

/** The registrars the partners answer names, read from the English: each full name with its IANA ID, and the platform. */
function partnersOf(answer: string) {
  // Each name starts after the colon or after ", or ", so the platform sentence between them is not part of a name.
  const named = [...answer.matchAll(/(?:: |, or )([A-Z][^:()]*?) \(IANA ID (\d+)\)/g)].map((m) => ({ name: m[1]!, id: m[2]! }));
  const platform = /\(IANA ID 69\), through its (\w+) platform/.exec(answer)?.[1];
  return { named, platform };
}

describe('domains pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the nine questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is a short plain paragraph', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length).toBeGreaterThan(40);
      expect(i.a.length).toBeLessThanOrEqual(600);
      expect(i.a).not.toMatch(/\n|<|\{\{/);
    }
  });

  it('the partners answer names both ICANN-accredited registrars by full legal name and IANA ID, and the platform', () => {
    const a = byId.partners.a;
    expect(a).toMatch(/ICANN-accredited/);
    const { named, platform } = partnersOf(a);
    // The registrar with the platform comes first, the other one last.
    expect(named.map((n) => n.id)).toEqual(['69', '3765']);
    expect(named[0]!.name).toMatch(/^\w{4,} Domains Inc\.$/);
    expect(named[1]!.name).toMatch(/^\w{4,} International Group Co\., Limited$/);
    expect(platform).toMatch(/^\w{4,}$/);
  });

  it('the answers keep the rules the API and the screens state', () => {
    expect(byId.owner.a).toMatch(/charges nothing for leaving/);
    expect(byId.owner.a).toMatch(/60 days/);
    expect(byId.buy.a).toMatch(/refunded in full/);
    expect(byId.buy.a).toMatch(/premium names aren't sold yet/);
    expect(byId.renew.a).toMatch(/35 days before expiry, or 7 to 120 days/);
    expect(byId.renew.a).toMatch(/nothing is charged/);
    expect(byId.expire.a).toMatch(/one year at the late price/);
    expect(byId.privacy.a).toMatch(/before you buy/);
  });

  it('every language keeps the registrar names, their IANA IDs, the platform and ICANN exactly as the English', () => {
    const { named, platform } = partnersOf(byId.partners.a);
    const files = readdirSync(import.meta.dirname).filter((f) => /^strings\.[\w-]+\.json$/.test(f) && f !== 'strings.en.json');
    expect(files).toHaveLength(11);
    for (const f of files) {
      const table = JSON.parse(readFileSync(join(import.meta.dirname, f), 'utf8')) as Record<string, string>;
      const a = table['faq.partners.a']!;
      for (const n of named) {
        expect(a, f).toContain(n.name);
        expect(a, f).toContain(`IANA ID ${n.id}`);
      }
      expect(a, f).toContain(platform);
      expect(a, f).toContain('ICANN');
    }
  });

  it('every language names the registrar with the platform (IANA ID 69) first and the other (IANA ID 3765) last', () => {
    const { named } = partnersOf(byId.partners.a);
    const files = readdirSync(import.meta.dirname).filter((f) => /^strings\.[\w-]+\.json$/.test(f));
    expect(files).toHaveLength(12);
    for (const f of files) {
      const a = (JSON.parse(readFileSync(join(import.meta.dirname, f), 'utf8')) as Record<string, string>)['faq.partners.a']!;
      const first = a.indexOf('IANA ID 69');
      expect(first, f).toBeGreaterThanOrEqual(0);
      expect(first, f).toBeLessThan(a.indexOf('IANA ID 3765'));
      // The names follow their IDs: the first registrar's name before the second's.
      expect(a.indexOf(named[0]!.name), f).toBeLessThan(a.indexOf(named[1]!.name));
    }
  });
});
