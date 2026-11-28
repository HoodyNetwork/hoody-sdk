// Jump to in another language: every place of the deep index is read through the language in use, by the strings file
// and key its text came from, so a result shows the words its page shows and is found by them.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEEP } from 'virtual:hub-search-index';
import { HUB_LANGUAGES, installLanguage, type LanguageTables } from '@kit/lang';
import { inLanguage } from './deep';
import { prepare, search } from './match';

const SRC = path.resolve(__dirname, '../..');
const table = (file: string): Record<string, string> | null => {
  try {
    return JSON.parse(fs.readFileSync(path.join(SRC, file), 'utf8')) as Record<string, string>;
  } catch {
    return null;
  }
};
/** A language's own tables for the files the index reads, straight from the source tree. */
function tablesOf(tag: string): LanguageTables {
  const out: Record<string, Record<string, string>> = {};
  for (const e of DEEP) for (const [file] of [e.refs?.label, e.refs?.under, ...(e.refs?.words ?? [])].filter((r) => r !== undefined)) out[file] ??= table(file.replace(/strings\.en\.json$/, `strings.${tag}.json`)) ?? {};
  return out;
}
const find = (list: readonly ReturnType<typeof inLanguage>[], q: string) => search(list.map((e) => prepare({ kind: e.kind, label: e.label, under: e.under, body: e.words, to: `${e.page}${e.to}` })), q).map((e) => e.to);

afterEach(() => installLanguage('en', null, ['en']));

describe('the deep index in the language in use', () => {
  it('every entry names where its label, its section and its words come from, and they read back as its English', () => {
    expect(DEEP.length).toBeGreaterThan(100);
    for (const e of DEEP) {
      expect(e.refs, `${e.page} ${e.to}`).toBeDefined();
      expect(table(e.refs!.label[0])?.[e.refs!.label[1]], e.label).toBe(e.label);
      if (e.under !== undefined) expect(table(e.refs!.under![0])?.[e.refs!.under![1]], e.under).toBe(e.under);
      for (const [file, key] of e.refs!.words ?? []) expect(typeof table(file)?.[key], `${file} ${key}`).toBe('string');
    }
  });

  it('English: the entries are the index as built', () => {
    expect(DEEP.map(inLanguage)).toEqual(DEEP);
  });

  it.each(HUB_LANGUAGES.filter((l) => l.tag !== 'en').map((l) => l.tag))('%s: labels and sections are the translation, found by its words and still by the English name', (tag) => {
    const its = tablesOf(tag);
    installLanguage(tag, its, ['en', tag]);
    const list = DEEP.map(inLanguage);
    expect(list.map((e) => [e.page, e.kind, e.to])).toEqual(DEEP.map((e) => [e.page, e.kind, e.to]));
    let moved = 0;
    list.forEach((e, i) => {
      const en = DEEP[i]!;
      const [file, key] = en.refs!.label;
      expect(e.label, `${file} ${key}`).toBe(its[file]?.[key] ?? en.label);
      if (en.under !== undefined) expect(e.under).toBe(its[en.refs!.under![0]]?.[en.refs!.under![1]] ?? en.under);
      if (e.label !== en.label) moved++;
    });
    // Nearly every label is translated (a product name may read the same).
    expect(moved / list.length).toBeGreaterThan(0.8);
    const lock = DEEP.findIndex((e) => e.page === 'account' && e.kind === 'section' && e.to === '?section=passcode');
    const shown = list[lock]!;
    expect(shown.label).not.toBe('Passcode lock');
    expect(find(list, shown.label)[0]).toBe('account?section=passcode');
    expect(find(list, 'Passcode lock')).toContain('account?section=passcode');
  });

  it('a key the translation lacks stays English, and nothing else of the entry is lost', () => {
    const en = DEEP.find((e) => e.kind === 'setting' && e.refs?.under)!;
    installLanguage('fr', { [en.refs!.under![0]]: { [en.refs!.under![1]]: 'Titre' } }, ['en', 'fr']);
    const [file, key] = en.refs!.label;
    const sameFile = file === en.refs!.under![0] && key === en.refs!.under![1];
    expect(inLanguage(en)).toEqual({ ...en, under: 'Titre', label: sameFile ? 'Titre' : en.label, words: expect.stringContaining(en.words) as string });
  });
});
