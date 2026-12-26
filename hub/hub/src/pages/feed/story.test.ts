// The three questions of a new Feed and the draft they write: the words that are pressed are the words of the draft and of the goal.
import { describe, expect, it } from 'vitest';
import en from './parts/First.strings.en.json';
import de from './parts/First.strings.de.json';
import ja from './parts/First.strings.ja.json';
import { aboutOf, goalOf, lastOf, linesOf, needOf, placesOf, waysOf, type Clock, type StoryKey } from './story';
import type { Topic } from './topics';

const say = (words: Record<StoryKey, string>) => (key: StoryKey, vars: Record<string, string> = {}): string => words[key].replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
const t = say(en);
/** Saturday, 26 December 2026, noon on this computer's clock. */
const NOW = new Date(2026, 11, 26, 12).getTime();
const clock: Clock = { now: NOW, locale: 'en' };
const day = (back: number): number => new Date(2026, 11, 26 - back, 9).getTime();
const shop: Topic = { kind: 'folder', name: 'candle-shop', path: '/home/user/candle-shop', at: day(1) };
const texts = (q: { choices: { text: string }[] }): string[] => q.choices.map((c) => c.text);

describe('the first question', () => {
  it('on an empty computer: three small examples', () => {
    const q = aboutOf([], t, clock);
    expect(q.title).toBe(en.aboutExamples);
    expect(texts(q)).toEqual([en.menu, en.stall, en.move]);
    expect(q.choices.every((c) => c.topic === undefined && c.sub !== '')).toBe(true);
  });
  it('real things come first, and examples fill the rest', () => {
    const q = aboutOf([shop, { kind: 'address', name: 'candles.hoody.link' }], t, clock);
    expect(q.title).toBe(en.about);
    expect(texts(q)).toEqual(['candle-shop', 'candles.hoody.link', en.menu]);
    expect(q.choices.map((c) => c.sub)).toEqual([en['folder.yesterday'], en.address, en['menu.sub']]);
    expect(q.choices[0]!.topic).toBe(shop);
  });
  it.each([
    [day(0), 'Folder, last chat today'], [day(1), 'Folder, last chat yesterday'], [day(3), 'Folder, last chat on Wednesday'],
    [day(16), 'Folder, last chat on December 10'], [null, 'Folder on this computer'],
  ])('a folder says when it was last used (%s)', (at, says) => { expect(aboutOf([{ ...shop, at }], t, clock).choices[0]!.sub).toBe(says); });
  it('two things with the same name are two answers', () => {
    const q = aboutOf([shop, { ...shop, path: '/srv/candle-shop' }], t, clock);
    expect(new Set(q.choices.map((c) => c.id)).size).toBe(3);
  });
});

describe('the second and the third', () => {
  it('a thing of one’s own: what for, and until when', () => {
    const about = aboutOf([shop], t, clock).choices[0]!;
    expect(needOf(about, t).title).toBe('What do you need for candle-shop?');
    expect(texts(needOf(about, t))).toEqual([en['need.page'], en['need.message'], en['need.plan']]);
    expect(texts(lastOf(about.id, t, clock))).toEqual(['By Friday, January 1', 'By Friday, January 15', en['when.never']]);
  });
  it('one’s own words: the same without repeating them', () => {
    expect(needOf(null, t).title).toBe(en.needOwn);
    expect(lastOf(undefined, t, clock).title).toBe(en.when);
  });
  it.each(['menu', 'stall', 'move'] as const)('the example %s goes on with its own', (id) => {
    expect(needOf({ id, text: en[id] }, t).title).toBe(en[`${id}.need`]);
    expect(lastOf(id, t, clock).title).toBe(id === 'move' ? en.when : en[`${id}.last`]);
  });
  // A Friday the next day or the day after is no help: then the one after it.
  it.each([[21, 25], [22, 25], [23, 32], [24, 32], [25, 32], [26, 32], [27, 32], [28, 32]])('on December %i the first Friday offered is day %i of that month', (from, friday) => {
    const words = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' });
    for (const hour of [0, 12, 23]) {
      const said = texts(lastOf(undefined, t, { now: new Date(2026, 11, from, hour, 45).getTime(), locale: 'en' }));
      expect(said.slice(0, 2)).toEqual([friday, friday + 14].map((d) => `By ${words.format(new Date(2026, 11, d))}`));
    }
  });
  it('the day is said in the language of the page', () => {
    expect(texts(lastOf(undefined, say(de), { now: NOW, locale: 'de' }))[0]).toBe('Bis Freitag, 1. Januar');
  });
});

describe('the draft and the goal', () => {
  it('what the answers can write holds every line that three taps can bring', () => {
    const offered = aboutOf([], t, clock).choices;
    const ways = waysOf(offered, t, clock);
    expect(ways.map(([title]) => title)).toEqual(offered.map((c) => [c.text]));
    for (const [i, about] of offered.entries()) {
      expect(ways[i]!.slice(1)).toEqual([texts(needOf(about, t)), texts(lastOf(about.id, t, clock))]);
      expect(ways[i]!.flat()).toHaveLength(7);
    }
  });
  it('each answer is one line of the goal, exactly as it was pressed, and comes back as a line of the draft', () => {
    const goal = goalOf([en.stall, en['stall.need.b'], en['stall.last.b']]);
    expect(goal).toBe('A page for my flower stall\nWhat is fresh today\n$9 a bunch');
    expect(linesOf(goal, en.stall)).toEqual(['What is fresh today', '$9 a bunch']);
  });
  it('an answer of several lines stays one, and empty ones are left out', () => {
    expect(goalOf(['  Birthday cards\n for the choir ', '', ' ', 'No hurry'])).toBe('Birthday cards for the choir\nNo hurry');
  });
  it('a goal that does not begin with the name keeps its first line', () => {
    expect(linesOf('Bring January to life', 'Candle shop')).toEqual(['Bring January to life']);
    expect(linesOf('', 'Candle shop')).toEqual([]);
  });
  it.each([
    [en.menu, 'menu'], [en.stall, 'stall'], [en['need.page'], 'page'], [en['need.message'], 'message'], [en['need.plan'], 'plan'], [en.move, 'plan'], ['Something else', 'plan'],
  ] as const)('what comes next fits what is written (%s)', (words, kind) => {
    expect(placesOf(`${words}\nNo hurry`, t)).toEqual([en[`${kind}.a`], en[`${kind}.b`], en[`${kind}.c`]]);
  });
  it.each([['de', de], ['ja', ja]] as const)('the same in another language (%s)', (_, words) => {
    expect(placesOf(goalOf([words.stall, words['stall.need.a']]), say(words))).toEqual([words['stall.a'], words['stall.b'], words['stall.c']]);
  });
});
