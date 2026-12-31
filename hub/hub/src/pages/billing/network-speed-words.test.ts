// The network speed, said the same way in every language: a shared plan's is "up to, not guaranteed", and a physical server's is
// the figure of its listing (lineup/Included.tsx, plans-compare-logic.ts). No sentence of a text file promises one.
import { describe, expect, it } from 'vitest';

type Words = Record<string, string>;
const page = import.meta.glob<Words>('./strings.*.json', { eager: true, import: 'default' });
const servers = import.meta.glob<Words>('./servers/strings.*.json', { eager: true, import: 'default' });
const rich = import.meta.glob<Words>('./faqRich.strings.*.json', { eager: true, import: 'default' });

/** How a language says the shared plan's speed is not guaranteed, and the word with which it would promise one. */
const SAYS: Record<string, readonly [no: string, promise: RegExp]> = {
  en: ['not guaranteed', /guarantee/i],
  ar: ['دون ضمان', /مضمون/],
  de: ['nicht garantiert', /garantiert/i],
  es: ['sin garantía', /garantizad/i],
  fr: ['sans garantie', /garanti/i],
  id: ['tidak dijamin', /terjamin|dijamin/i],
  it: ['non garantita', /garantit/i],
  ja: ['保証はありません', /保証/],
  ko: ['보장되지 않아요', /보장/],
  'pt-BR': ['sem garantia', /garantid/i],
  tr: ['garanti edilmez', /garanti/i],
  'zh-Hans': ['不作保证', /保障|保证/],
};

const languages = (files: Record<string, Words>) => Object.keys(files).map((f) => /strings\.([\w-]+)\.json$/.exec(f)![1]!).sort();

describe('the network speed: a shared plan promises none, and of a physical server none is said', () => {
  it('every language of the page is held here', () => {
    for (const files of [page, servers, rich]) expect(languages(files)).toEqual(Object.keys(SAYS).sort());
  });

  it.each(Object.entries(SAYS))('%s', (lang, [no, promise]) => {
    const p = page[`./strings.${lang}.json`]!;
    const s = servers[`./servers/strings.${lang}.json`]!;
    const r = rich[`./faqRich.strings.${lang}.json`]!;
    const tip = p['plans.cmp.netTip']!;
    expect(tip).toContain('{{speed}}');
    expect(tip).toContain(no);
    expect(tip.replace(no, '')).not.toMatch(promise);
    const metal = { ownBody: p['bare.ownBody'], planShared: p['faq.planShared.a']!.split('\n')[0], powerLine: s['show.powerLine'], short: r['shared.short'], net: r['shared.netBare'] };
    for (const [key, text] of Object.entries(metal)) {
      expect(text, key).toBeTruthy();
      expect(text, key).not.toMatch(promise);
    }
  });
});
