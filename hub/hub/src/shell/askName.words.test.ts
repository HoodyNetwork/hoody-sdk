// The worded AI button draws two words, "AI" and "Waiting for you". Its name holds both as they are read on it, in
// every language (Label in Name): the same words in the same order, only punctuation and capitals may differ.
import { describe, expect, it } from 'vitest';

const files = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });
const spoken = (words: string) => words.toLocaleLowerCase('en').replace(/\p{P}/gu, '').replace(/\s+/g, ' ').trim();

describe('the AI button that waits', () => {
  it('is checked in all twelve languages', () => {
    expect(Object.keys(files)).toHaveLength(12);
  });
  it.each(Object.entries(files))('%s: its name holds the words drawn on it', (_file, t) => {
    expect(spoken(t['top.askWaiting'] ?? '')).toBe(spoken(`${t['top.ask'] ?? ''} ${t['nav.waiting'] ?? ''}`));
  });
});
