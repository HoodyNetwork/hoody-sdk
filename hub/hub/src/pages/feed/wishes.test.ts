// The six ready-made wishes: the agent always gets the same English words, and the person reads them in their own language.
import { describe, expect, it } from 'vitest';
import type { Translate } from '@kit';
import { WISHES, wishShown } from './words';
import type strings from './strings.en.json';
import de from './strings.de.json';
import ja from './strings.ja.json';

const tOf = (texts: Record<string, string | undefined>): Translate<typeof strings> => (key) => texts[key] ?? `missing: ${key}`;

describe('a ready-made wish', () => {
  it('is sent in these words, whatever the language of the page and whatever its label says', () => {
    expect(WISHES.map((w) => [w.key, w.text])).toEqual([
      ['improve.bigger', 'Bigger questions'],
      ['improve.fewer', 'Fewer small questions'],
      ['improve.ideas', 'More ideas'],
      ['improve.show', 'Show me more, ask less'],
      ['improve.shorter', 'Shorter'],
      ['improve.contradict', 'Contradict me'],
    ]);
  });
  it.each([['de', de], ['ja', ja]] as [string, Record<string, string>][])('is shown in the language of the page: %s', (_, texts) => {
    const t = tOf(texts);
    for (const { key, text } of WISHES) {
      expect(wishShown(text, t)).toBe(texts[key]);
      expect(wishShown(text, t)).not.toBe(text);
    }
  });
  it('own words stay as they were written', () => {
    for (const own of ['Ask me about the shop', 'bigger questions please', 'Größere Fragen', '']) expect(wishShown(own, tOf(de))).toBe(own);
  });
});
