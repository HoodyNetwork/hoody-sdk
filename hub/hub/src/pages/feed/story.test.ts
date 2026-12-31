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
const cli: Topic = { kind: 'folder', name: 'my-cli', path: '/home/user/my-cli', at: day(1) };
const texts = (q: { choices: { text: string }[] }): string[] => q.choices.map((c) => c.text);

describe('the first question', () => {
  it('asks openly even when there is nothing to suggest', () => {
    expect(aboutOf([], t, clock)).toEqual({ title: en.aboutNobody, choices: [] });
    expect(aboutOf([], t, clock, 'Ada').title).toBe('What should Ada work on?');
  });
  it('a chat keeps its whole title and an example has no second line', () => {
    const q = aboutOf([{ kind: 'chat', name: 'Build the docs', at: day(1) }, { kind: 'example', name: en.docs, id: 'docs' }], t, clock);
    expect(texts(q)).toEqual(['Build the docs', en.docs]);
    expect(q.choices.map((c) => c.sub)).toEqual(['Asked yesterday', '']);
    for (const choice of q.choices) expect(needOf(choice, t).title).toBe(en.needOwn);
  });
  it.each([[0, 'Asked today'], [3, 'Asked on Wednesday'], [16, 'Asked on December 10']] as const)('dates a chat from %i days ago', (days, sub) => {
    expect(aboutOf([{ kind: 'chat', name: 'A', at: day(days) }], t, clock).choices[0]!.sub).toBe(sub);
  });
  it.each([
    [day(0), 'Folder, last chat today'], [day(1), 'Folder, last chat yesterday'], [day(3), 'Folder, last chat on Wednesday'],
    [day(16), 'Folder, last chat on December 10'],
  ] as const)('a folder says when it was last used (%s)', (at, says) => { expect(aboutOf([{ ...cli, at }], t, clock).choices[0]!.sub).toBe(says); });
});

describe('the second and the third', () => {
  it('a thing of one’s own: what for, and until when', () => {
    const about = aboutOf([cli], t, clock).choices[0]!;
    expect(needOf(about, t).title).toBe('What do you need for my-cli?');
    expect(texts(needOf(about, t))).toEqual([en['need.page'], en['need.message'], en['need.plan']]);
    expect(texts(lastOf(about.id, t, clock))).toEqual(['By Friday, January 1, 2027', 'By Friday, January 15, 2027',en['when.never']]);
  });
  it('one’s own words: the same without repeating them', () => {
    expect(needOf(null, t).title).toBe(en.needOwn);
    expect(lastOf(undefined, t, clock).title).toBe(en.when);
  });
  it.each(['ship', 'tool', 'issues'] as const)('the example %s goes on with its own', (id) => {
    expect(needOf({ id, text: en[id] }, t).title).toBe(en[`${id}.need`]);
    expect(lastOf(id, t, clock).title).toBe(id === 'ship' ? en.when : en[`${id}.last`]);
  });
  // A Friday the next day or the day after is no help: then the one after it.
  it.each([[21, 25], [22, 25], [23, 32], [24, 32], [25, 32], [26, 32], [27, 32], [28, 32]])('on December %i the first Friday offered is day %i of that month', (from, friday) => {
    // A day of the next year has its year.
    const words = (d: number): string => new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', ...(d > 31 ? { year: 'numeric' } : {}) }).format(new Date(2026, 11, d));
    for (const hour of [0, 12, 23]) {
      const said = texts(lastOf(undefined, t, { now: new Date(2026, 11, from, hour, 45).getTime(), locale: 'en' }));
      expect(said.slice(0, 2)).toEqual([friday, friday + 14].map((d) => `By ${words(d)}`));
    }
  });
  it('the day is said in the language of the page', () => {
    expect(texts(lastOf(undefined, say(de), { now: NOW, locale: 'de' }))[0]).toBe('Bis Freitag, 1. Januar 2027');
  });
});

describe('the draft and the goal', () => {
  it('what the answers can write holds every line that three taps can bring', () => {
    const offered = aboutOf([cli, { kind: 'example', name: en.tool, id: 'tool' }], t, clock).choices;
    const ways = waysOf(offered, t, clock);
    expect(ways.map(([title]) => title)).toEqual(offered.map((c) => [c.text]));
    for (const [i, about] of offered.entries()) {
      expect(ways[i]!.slice(1)).toEqual([texts(needOf(about, t)), texts(lastOf(about.id, t, clock))]);
      expect(ways[i]!.flat()).toHaveLength(7);
    }
  });
  it('each answer is one line of the goal, exactly as it was pressed, and comes back as a line of the draft', () => {
    const goal = goalOf([en.issues, en['issues.need.b'], en['issues.last.b']]);
    expect(goal).toBe('Clean up my open issues\nDuplicates first\nAsk me before closing one');
    expect(linesOf(goal, en.issues)).toEqual(['Duplicates first', 'Ask me before closing one']);
  });
  it('an answer of several lines stays one, and empty ones are left out', () => {
    expect(goalOf(['  Birthday cards\n for the choir ', '', ' ', 'No hurry'])).toBe('Birthday cards for the choir\nNo hurry');
  });
  it('a goal that does not begin with the name keeps its first line', () => {
    expect(linesOf('Bring January to life', 'My CLI')).toEqual(['Bring January to life']);
    expect(linesOf('', 'My CLI')).toEqual([]);
  });
  it.each([
    [en.tool, 'tool'], [en.issues, 'issues'], [en['need.page'], 'page'], [en['need.message'], 'message'], [en['need.plan'], 'plan'], [en.ship, 'ship'],['Something else', 'plan'],
  ] as const)('what comes next fits what is written (%s)', (words, kind) => {
    expect(placesOf(`${words}\nNo hurry`, t)).toEqual([en[`${kind}.a`], en[`${kind}.b`], en[`${kind}.c`]]);
  });
  it.each([['de', de], ['ja', ja]] as const)('the same in another language (%s)', (_, words) => {
    expect(placesOf(goalOf([words.tool, words['tool.need.a']]), say(words))).toEqual([words['tool.a'], words['tool.b'], words['tool.c']]);
  });
});
