// Vitest: the Other Bots words exist in all 12 languages with the English keys, in the English order, with the same
// placeholders, and no value left in English (the one-word field label "Bot" is a product name in every language).
import { describe, expect, it } from 'vitest';
import en from './parts/Peers.strings.en.json';

const files = import.meta.glob<{ default: Record<string, string> }>('./parts/Peers.strings.*.json', { eager: true });
const linkFiles = import.meta.glob<{ default: Record<string, string> }>('./strings.*.json', { eager: true });
const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];
const holes = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort();
const SAME_OK = new Set(['peers.pick.label']);

describe('Other Bots strings', () => {
  it('one file per language, twelve in all', () => {
    const got = Object.keys(files).map((f) => /Peers\.strings\.(.+)\.json$/.exec(f)?.[1]).sort();
    expect(got).toEqual(LANGS);
  });

  for (const lang of LANGS.filter((l) => l !== 'en')) {
    it(`${lang}: the English keys in order, the same placeholders, nothing left in English`, () => {
      const d = files[`./parts/Peers.strings.${lang}.json`]?.default ?? {};
      expect(Object.keys(d)).toEqual(Object.keys(en));
      for (const [k, v] of Object.entries(en)) {
        expect(holes(d[k] ?? ''), `${lang} ${k}`).toEqual(holes(v));
        expect((d[k] ?? '').trim(), `${lang} ${k}`).not.toBe('');
        if (!SAME_OK.has(k)) expect(d[k], `${lang} ${k} is still English`).not.toBe(v);
      }
    });
  }

  it.each([
    ['ar', /^إذن /, /^إذن /],
    ['de', /^Berechtigung/, /^Berechtigung/],
    ['en', /^Permission to ask /, /^\{\{name\}\}'s permission to ask this Bot\.$/],
    ['es', /^Permiso /, /^Permiso /],
    ['fr', /^Autorisation /, /^Autorisation /],
    ['id', /^Izin /, /^Izin /],
    ['it', /^Permesso /, /^Permesso /],
    ['ja', /^\{\{name\}\} に質問する許可。$/, /^\{\{name\}\} がこのBotに質問する許可。$/],
    ['ko', /에게 질문할 권한\.$/, /^\{\{name\}\}이\(가\) 이 Bot에게 질문할 권한\.$/],
    ['pt-BR', /^Permissão /, /^Permissão /],
    ['tr', /adlı Bot'a soru sorma izni\.$/, /adlı Bot'un bu Bot'a soru sorma izni\.$/],
    ['zh-Hans', /提问的权限。$/, /提问的权限。$/],
  ] as const)('%s labels both Resume directions with permission nouns', (lang, out, incoming) => {
    const d = files[`./parts/Peers.strings.${lang}.json`]!.default;
    expect(d['peers.end.resumeFor.out']).toMatch(out);
    expect(d['peers.end.resumeFor.in']).toMatch(incoming);
    expect(d['peers.end.resumeFor.out']).not.toBe(d['peers.end.resumeFor.in']);
  });

  it.each(LANGS)('%s explains how deleting or re-pointing a link changes Bot permissions', (lang) => {
    const strings = linkFiles[`./strings.${lang}.json`]!.default;
    expect(strings['linkSet.deletePairs']).toMatch(/Bot/);
    expect(strings['repoint.pairs']).toMatch(/Bot/);
    if (lang !== 'en') {
      expect(strings['linkSet.deletePairs']).not.toBe(linkFiles['./strings.en.json']!.default['linkSet.deletePairs']);
      expect(strings['repoint.pairs']).not.toBe(linkFiles['./strings.en.json']!.default['repoint.pairs']);
    }
  });

  // Measured on 24 Dec 2026: 172 to 296 seconds from the press until the address opened.
  it.each(LANGS)('%s names one time for a link that is being made ready, on the Link tab and after linking two Bots: 3 to 5 minutes', (lang) => {
    for (const text of [linkFiles[`./strings.${lang}.json`]!.default['link.address.pending'], files[`./parts/Peers.strings.${lang}.json`]!.default['peers.end.linkWaiting']])
      expect(text!.match(/\p{Nd}+/gu), text).toEqual(['3', '5']);
  });

  it.each([
    ['ar', 'peers.msg.botChanged', 'تغيّر هذا الـ Bot.'],
    ['ko', 'peers.msg.botChanged', '이 Bot이 바뀌었어요.'],
    ['ja', 'peers.msg.botChanged', 'このBotが変わりました。'],
    ['zh-Hans', 'peers.msg.botChanged', '这个 Bot 已发生变化。'],
    ['it', 'peers.end.resumedNeedsRestart', 'Permesso ripreso.'],
    ['it', 'peers.err.permissionGone', 'Questo permesso non esiste più.'],
    ['fr', 'peers.err.permissionGone', 'Cette autorisation n’existe plus.'],
  ])('%s uses the established wording for %s', (lang, key, sentence) => {
    expect(files[`./parts/Peers.strings.${lang}.json`]!.default[key]).toContain(sentence);
  });

  it.each(['peers.end.linkOffRestart', 'peers.end.linkOffRestartBoth'])('Turkish %s uses the polite instruction and the exact button label', (key) => {
    const tr = files['./parts/Peers.strings.tr.json']!.default;
    expect(tr[key]).toMatch(/yeniden başlatın \(/);
    expect(tr[key]).toContain(`${tr['peers.msg.restartNow']}).`);
  });
});
