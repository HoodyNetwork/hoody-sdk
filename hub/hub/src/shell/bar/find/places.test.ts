// The places of a computer and a Bot are named, and found, in the language the Hub is shown in: the pages' own words.
import { afterEach, describe, expect, it } from 'vitest';
import { HUB_LANGUAGES, installLanguage, type LanguageTables } from '@kit/lang';
import { words } from '../../search/match';
import strings from '../strings.en.json';
import { saysPlace } from './find.pure';
import { askedComputer } from './named';
import { ON_TEXT, onWord, PLACE_TEXT, placeName, SAYS } from './Things';

const files = import.meta.glob<Record<string, string>>(['../../../pages/{ai,bots,computers}/strings.*.json'], { eager: true, import: 'default' });
const tag = (path: string) => /strings\.(.+)\.json$/.exec(path)![1]!;
const tables = (lang: string): LanguageTables => Object.fromEntries(Object.entries(files).filter(([path]) => tag(path) === lang).map(([path, table]) => [path.replace('../../../', '').replace(`.${lang}.json`, '.en.json'), table]));
const use = (lang: string) => installLanguage(lang, lang === 'en' ? null : tables(lang), HUB_LANGUAGES.map((l) => l.tag));
const OTHERS = HUB_LANGUAGES.map((l) => l.tag).filter((l) => l !== 'en');
const KEYS = Object.keys(PLACE_TEXT) as (keyof typeof PLACE_TEXT)[];

afterEach(() => use('en'));

it('the English names are the pages\' own', () => {
  const en = tables('en');
  for (const key of KEYS) expect([key, en[PLACE_TEXT[key][0]]?.[PLACE_TEXT[key][1]]]).toEqual([key, strings[key]]);
  expect(en[ON_TEXT[0]]?.[ON_TEXT[1]]).toBe('on {{computer}}');
});

describe.each(OTHERS)('%s', (lang) => {
  it('has a word for every place, found by it and by the English one', () => {
    use(lang);
    for (const key of KEYS) {
      const own = tables(lang)[PLACE_TEXT[key][0]]?.[PLACE_TEXT[key][1]];
      expect([key, typeof own]).toEqual([key, 'string']);
      const { name, also } = placeName(key);
      expect(name).toBe(own);
      const place = words(`${name} ${SAYS[key.split('.')[2]!]} ${also}`);
      for (const typed of [name, strings[key]]) expect([typed, saysPlace(words(`${typed} borealis`), ['borealis'], place)]).toEqual([typed, true]);
    }
  });
});

it.each([['de', 'Dateien auf quokka'], ['fr', 'fichiers sur quokka'], ['es', 'archivos en quokka'], ['it', 'file su quokka'], ['pt-BR', 'arquivos em quokka'], ['id', 'file di quokka'], ['ar', 'الملفات على quokka']])('%s: "%s" names a computer that is not listed', (lang, typed) => {
  use(lang);
  const places = new Set(words(KEYS.map((k) => Object.values(placeName(k)).join(' ')).join(' ')));
  expect(askedComputer(typed, [{ name: 'atlas' }], { on: new Set(words(onWord())), places, thing: () => false, called: () => false, any: () => false, together: () => false })?.missing).toBe('quokka');
});

it.each(['ja', 'ko', 'tr'])('%s has its "on" after the name: none before it', (lang) => {
  use(lang);
  expect(onWord()).toBe('');
});
