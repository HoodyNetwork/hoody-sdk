// Vitest: the names a new Bot is offered (botNames.ts), the whole list against its rules.
import { describe, expect, it } from 'vitest';
import { BOT_NAMES, suggestBotName } from './botNames';
import { nameWords } from './names';
import { fixtureWorld } from './world';

const ids = BOT_NAMES.map((n) => n.toLowerCase());

describe('the names for a new Bot', () => {
  it('about 600 single words, 3 to 9 letters, A to Z, the first one large, none twice', () => {
    expect(BOT_NAMES.length).toBeGreaterThanOrEqual(550);
    expect(BOT_NAMES.filter((n) => !/^[A-Z][a-z]{2,8}$/.test(n))).toEqual([]);
    expect(ids.filter((n, i) => ids.indexOf(n) !== i)).toEqual([]);
  });

  it('none is a word of a computer\'s name, nor a name of the sample Bots, computers, servers or projects', () => {
    const theirs = new Set([...nameWords.adjectives, ...nameWords.colors, ...nameWords.animals, ...fixtureWorld.names.flatMap((n) => n.toLowerCase().split(/[^a-z]+/))]);
    expect(ids.filter((n) => theirs.has(n))).toEqual([]);
  });

  it('never one that is taken, nor the one shown now', () => {
    const first = suggestBotName([], '', () => 0);
    expect(first).toBe(BOT_NAMES[0]);
    expect(suggestBotName([first.toLowerCase()], '', () => 0)).toBe(BOT_NAMES[1]);
    expect(suggestBotName([], first, () => 0)).toBe(BOT_NAMES[1]);
    const left = 'rocket';
    expect(suggestBotName(ids.filter((n) => n !== left))).toBe('Rocket');
  });

  it('all taken: a second word, never a digit; nothing free or no random source: no name', () => {
    expect(suggestBotName(ids, '', () => 0)).toBe(`${BOT_NAMES[0]} Two`);
    const two = ids.map((n) => `${n}-two`);
    expect(suggestBotName([...ids, ...two], '', () => 0)).toBe(`${BOT_NAMES[0]} Three`);
    const all = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'].flatMap((w) => ids.map((n) => `${n}-${w}`));
    expect(suggestBotName([...ids, ...all], '', () => 0)).toBe('');
    expect(suggestBotName([], '', () => -1)).toBe('');
  });
});
