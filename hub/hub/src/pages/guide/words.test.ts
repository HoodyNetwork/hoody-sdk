// Vitest: where the Guide names something of another page, it uses the name that page shows, in every language.
import { describe, expect, it } from 'vitest';

type Table = Record<string, string>;
const tables = import.meta.glob<Table>(['./strings.*.json', '../computers/strings.*.json', '../home/strings.*.json'], { import: 'default', eager: true });
const table = (folder: string, lang: string): Table => tables[`${folder}/strings.${lang}.json`]!;
const langs = Object.keys(tables).flatMap((f) => /^\.\/strings\.(.+)\.json$/.exec(f)?.[1] ?? []);

describe('names the Guide borrows', () => {
  it('reads every language', () => {
    expect(langs.length).toBeGreaterThanOrEqual(12);
  });

  it.each(langs)("%s: who can open an address is set in the computer's Permissions tab, by its name on screen", (lang) => {
    expect(table('.', lang)['links.http']).toContain(table('../computers', lang)['tab.permissions']);
  });

  it.each(langs)('%s: the way back to the Welcome has the words Home uses', (lang) => {
    expect(table('.', lang)['welcome.again']).toBe(table('../home', lang)['intro.reopen']);
  });
});
