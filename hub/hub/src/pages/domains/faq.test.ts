// Vitest: the Domains page's questions. The builder lists thirteen questions in a fixed order and three groups, each read from its own
// strings; byId names the same objects. The partners answer names the two accredited registrars by their full legal
// names and IANA registrar IDs, and every language keeps those names, IDs and the platform name exactly as the English.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const IDS = ['buy', 'privacy', 'partners', 'renew', 'expire', 'connect', 'owner', 'cost', 'freeAddress', 'bare', 'certificate', 'notOpening', 'email'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

/** The registrars the partners answer names, read from the English: each full name with its IANA ID, and the platform. */
function partnersOf(answer: string) {
  // Each registrar has its own list line, which starts with its name.
  const named = [...answer.matchAll(/^- ([A-Z][^:()]*?) \(IANA ID (\d+)\)/gm)].map((m) => ({ name: m[1]!, id: m[2]! }));
  const platform = /\(IANA ID 69\), through its (\w+) platform/.exec(answer)?.[1];
  return { named, platform };
}

describe('domains pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the thirteen questions in order, each id once, each read from its own strings, each in its group', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    const { 'faq.group.buy': buy, 'faq.group.renew': renew, 'faq.group.use': use } = strings;
    expect(items.map((i) => i.group)).toEqual([buy, buy, buy, renew, renew, use, use, buy, buy, use, use, use, use]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short: at most two blocks, no markup but bold words', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a).not.toMatch(/<|\{\{/);
      expect(i.a.split('\n\n').length, i.id).toBeLessThanOrEqual(2);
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
    const say = (id: (typeof IDS)[number]) => said(byId[id].a);
    expect(say('owner')).toMatch(/Hoody charges nothing for it/);
    expect(say('owner')).toMatch(/60 days/);
    expect(say('buy')).toMatch(/refunded in full/);
    expect(say('buy')).toMatch(/not refundable/);
    expect(say('renew')).toMatch(/35 days before it expires/);
    expect(say('renew')).toMatch(/turn that off or choose 7 to 120 days/);
    expect(say('renew')).toMatch(/nothing is charged/);
    expect(say('expire')).toMatch(/one year at the late price/);
    // The agreement: once the late renewal period is over, Hoody cannot recover a domain.
    expect(byId.expire.a).toMatch(/Hoody can't recover it/);
    expect(byId.expire.a).toMatch(/registrar yourself, contact support at once/);
    // The live terminal has no renewal settings: the answer names the web Hub. Own nameservers need a step more.
    expect(byId.renew.a).toMatch(/In the web Hub's Renewal settings/);
    expect(byId.connect.a).toMatch(/With your own nameservers, add the records/);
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
