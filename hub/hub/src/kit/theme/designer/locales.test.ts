// The designer's translations: every Hub language has both designer tables, complete and clean, and they join the
// language chunks exactly when the designer's flag is on (scripts/lang-tables.ts translated; vite.config.mts
// hubLanguages; scripts/build-single.ts). With the flag off, as in every build today, not one designer word ships.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { missingKeys, tableProblems } from '../../../../scripts/lang-check';
import { languageTables, languageTags, translated, translatedIn } from '../../../../scripts/lang-tables';
import { vendorWord } from './words';

const SRC = join(import.meta.dirname, '../../..');
const TABLES = ['kit/theme/designer/strings', 'kit/theme/designer/panel.strings'];
const TAGS = languageTags(SRC);
const read = (rel: string): Record<string, string> => JSON.parse(readFileSync(join(SRC, rel), 'utf8')) as Record<string, string>;

describe('every language has the designer, whole', () => {
  it('the Hub has its languages', () => {
    expect(TAGS.length).toBeGreaterThanOrEqual(11);
  });
  it.each(TAGS.flatMap((tag) => TABLES.map((t) => [`${t}.${tag}.json`, t, tag] as const)))('%s: every key, no problem', (_n, t, tag) => {
    const en = read(`${t}.en.json`);
    const its = read(`${t}.${tag}.json`);
    expect(tableProblems(en, its, tag)).toEqual([]);
    expect(missingKeys(en, its, tag)).toEqual([]);
  });
  it.each(TAGS)('%s: names no company or service', (tag) => {
    for (const t of TABLES) for (const [k, v] of Object.entries(read(`${t}.${tag}.json`))) expect(vendorWord(v), `${t}.${tag} ${k}`).toBeNull();
  });
});

describe('the designer’s words ship only with its flag', () => {
  const EN = 'kit/theme/designer/strings.en.json';
  it('translated: off by default (flag off), on with the designer part', () => {
    expect(translated(EN)).toBe(false);
    expect(translatedIn('kit/theme/designer/panel.strings.en.json', { designer: false })).toBe(false);
    expect(translatedIn(EN, { designer: true })).toBe(true);
    // The rest of the Hub is not touched by the part, and the always-English folders stay English.
    expect(translated('pages/account/strings.en.json')).toBe(true);
    expect(translatedIn('kit/gallery/strings.en.json', { designer: true })).toBe(false);
    // As a filter predicate (languages.conformance.test.ts): the array index is not read as a part.
    expect([EN, 'pages/account/strings.en.json'].filter(translated)).toEqual(['pages/account/strings.en.json']);
  });
  it('a language chunk holds the designer’s tables only with the flag on', () => {
    const off = languageTables(SRC, 'fr');
    const on = languageTables(SRC, 'fr', { designer: true });
    expect(Object.keys(off).filter((f) => f.startsWith('kit/theme/designer/'))).toEqual([]);
    expect(Object.keys(on).filter((f) => f.startsWith('kit/theme/designer/')).sort()).toEqual(TABLES.map((t) => `${t}.en.json`).sort());
    // Beside them only tables of the same part (the person's own themes and their dashboards), none of which ships without it.
    const more = Object.keys(on).filter((f) => !(f in off));
    expect(more).toEqual(expect.arrayContaining(TABLES.map((t) => `${t}.en.json`)));
    expect(more.filter((f) => translated(f) || !translatedIn(f, { designer: true }))).toEqual([]);
    expect(Object.keys(off).filter((f) => !(f in on))).toEqual([]);
  });
});
