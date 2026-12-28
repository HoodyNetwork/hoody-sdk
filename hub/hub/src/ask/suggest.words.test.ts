// The words behind the quick panel's ideas, in every language: a message a person would write, in one or two sentences,
// short enough to read before sending. An open idea (OPEN_SUGGESTIONS) starts the sentence and leaves the rest to the
// person, so nobody pays for an answer that only asks back; every other one is whole and can be sent as it stands.
// None says that something failed or is there: it asks, so "nothing" is a good answer on an empty computer.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unfinishedStart } from '@kit';
import { describe, expect, it } from 'vitest';
import { HUB_LANGUAGES } from '../kit/lang';
import { OPEN_SUGGESTIONS, SUGGESTION_KEYS, type SKey } from './suggest';

const table = (tag: string): Record<string, string> => JSON.parse(readFileSync(join(import.meta.dirname, `strings.${tag}.json`), 'utf8')) as Record<string, string>;
const TAGS = HUB_LANGUAGES.map((l) => l.tag);
const words = (tag: string, id: SKey): string => table(tag)[`ask.s.${id}.p`] ?? '';
const label = (tag: string, id: SKey): string => table(tag)[`ask.s.${id}.l`] ?? '';
/** Sentences as the language itself counts them. */
const sentences = (tag: string, text: string): string[] => [...new Intl.Segmenter(tag, { granularity: 'sentence' }).segment(text)].map((s) => s.segment.trim()).filter(Boolean);
const ENDS = /[.?!。？！؟]$/u;
const ASKS = /[?？؟]$/u;

describe('the words behind the quick panel’s ideas', () => {
  it('every idea of the table has a label and words, and no words are left without an idea', () => {
    const en = table('en');
    expect(Object.keys(en).filter((k) => /^ask\.s\..+\.p$/.test(k)).sort()).toEqual(SUGGESTION_KEYS.map((id) => `ask.s.${id}.p`).sort());
    for (const id of SUGGESTION_KEYS) expect(en[`ask.s.${id}.l`], id).toBeTruthy();
  });

  it.each(TAGS)('%s: one or two sentences, at most 200 characters', (tag) => {
    for (const id of SUGGESTION_KEYS) {
      const text = words(tag, id);
      expect(text.length, `${tag} ${id}`).toBeGreaterThan(0);
      expect(text.length, `${tag} ${id}: ${text}`).toBeLessThanOrEqual(200);
      expect(sentences(tag, text).length, `${tag} ${id}: ${text}`).toBeLessThanOrEqual(2);
      expect(text, `${tag} ${id}`).not.toContain('\n');
    }
  });

  it.each(TAGS)('%s: an idea about trouble or a next run asks whether there is one, in its label and in its words', (tag) => {
    for (const id of ['appsFail', 'scrFail', 'logErr', 'logRepeat', 'schFail', 'schNext'] as const) {
      expect(label(tag, id), `${tag} ${id} label`).toMatch(ASKS);
      expect(sentences(tag, words(tag, id))[0], `${tag} ${id}`).toMatch(ASKS);
      // What follows is for the case that there is one; it stands in a sentence of its own.
      expect(sentences(tag, words(tag, id)), `${tag} ${id}`).toHaveLength(2);
    }
  });

  it.each(TAGS)('%s: a whole message ends its sentence; an open one does not, and its label shows that it goes on', (tag) => {
    for (const id of SUGGESTION_KEYS) {
      const text = words(tag, id);
      if (OPEN_SUGGESTIONS.includes(id)) {
        expect(text.trimEnd(), `${tag} ${id}: ${text}`).not.toMatch(ENDS);
        expect(label(tag, id), `${tag} ${id} label`).toMatch(/(?:…|\.\.\.)$/);
        // A space to type after, or (Japanese and Chinese, which set none) the sentence's own last character.
        if (tag !== 'ja' && tag !== 'zh-Hans') expect(text, `${tag} ${id}`).toMatch(/ $/);
      } else {
        expect(text, `${tag} ${id}: ${text}`).toMatch(ENDS);
        expect(label(tag, id), `${tag} ${id} label`).not.toMatch(/(?:…|\.\.\.)$/);
      }
    }
  });

  it.each(TAGS)('%s: an open idea is unfinished until a word was added, at its end, before it or in it', (tag) => {
    for (const id of OPEN_SUGGESTIONS) {
      const text = words(tag, id), starts = OPEN_SUGGESTIONS.map((x) => words(tag, x));
      for (const same of [text, text.trimEnd(), `${text}…`, `${text}  \n`, `  ${text}?`]) expect(unfinishedStart(same, starts), `${tag} ${id}: ${JSON.stringify(same)}`).toBe(true);
      const half = Math.floor(text.length / 2);
      for (const more of [`${text}7`, `${text}テスト`, `7 ${text}`, `${text.slice(0, half)} 7 ${text.slice(half)}`]) expect(unfinishedStart(more, starts), `${tag} ${id}: ${JSON.stringify(more)}`).toBe(false);
    }
    for (const id of SUGGESTION_KEYS) if (!OPEN_SUGGESTIONS.includes(id)) expect(unfinishedStart(words(tag, id), OPEN_SUGGESTIONS.map((x) => words(tag, x))), `${tag} ${id}`).toBe(false);
    expect(table(tag)['ask.unfinished'], tag).toBeTruthy();
  });

  it('writing a script starts the sentence: the person says what it does, no turn is spent on asking', () => {
    expect(OPEN_SUGGESTIONS).toEqual(['scrWrite', 'notesFind']);
    expect(words('en', 'scrWrite')).toBe('Write me a small script that ');
  });

  it('a second press is no second job: the website idea takes the one that is there', () => {
    expect(words('en', 'site')).toBe('Build me a small one-page website on this computer and give me its link. If you already built one here, give me that link instead.');
  });
});
