// Vitest: the time in a description, as the model's answer gives it. Only the fixed forms count, only with words that stand in the
// description, and every rule is in UTC. Anything else asks the person.
import { describe, expect, it } from 'vitest';
import { readBody, readBodyOk, readText, timeIn } from './readTime';

const TEXT = 'Every hour, check my website. Mail me on Mondays at 1:30.';
const said = (o: Record<string, unknown>, ahead = 0) => timeIn(JSON.stringify(o), TEXT, ahead);

describe('the time read from a description', () => {
  it('every hour, every 15 minutes and every 6 hours are rules, with the words as the person wrote them', () => {
    expect(said({ repeat: 'hours', every: 1, words: 'every hour' })).toEqual({ k: 'rule', cron: '0 * * * *', words: 'Every hour' });
    expect(said({ repeat: 'minutes', every: 15, words: 'Every hour' })).toMatchObject({ cron: '*/15 * * * *' });
    expect(said({ repeat: 'hours', every: 6, words: 'Every hour' })).toMatchObject({ cron: '0 */6 * * *' });
  });
  it("a time of day is the person's own and is written in UTC, on the day it is there", () => {
    const monday = { repeat: 'weekly', days: ['mon'], time: '01:30', words: 'Mondays at 1:30' };
    expect(said(monday)).toMatchObject({ cron: '30 1 * * 1' });
    expect(said(monday, 480)).toMatchObject({ cron: '30 17 * * 0' });
    expect(said({ ...monday, time: '23:00' }, -300)).toMatchObject({ cron: '0 4 * * 2' });
    expect(said({ ...monday, days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] }, 330)).toMatchObject({ cron: '0 20 * * *' });
  });
  it('a day of the month that is another day in UTC, or that not every month has, asks', () => {
    const m = { repeat: 'monthly', day: 1, time: '08:00', words: 'Mondays' };
    expect(said(m)).toMatchObject({ cron: '0 8 1 * *' });
    expect(said(m, 600)).toEqual({ k: 'ask', words: 'Mondays' });
    expect(said({ ...m, day: 31 })).toEqual({ k: 'ask', words: 'Mondays' });
  });
  it('no time named is none; a time that fits no form asks with its words', () => {
    expect(said({ repeat: 'none' })).toEqual({ k: 'none' });
    expect(said({ repeat: 'other', words: 'on Mondays' })).toEqual({ k: 'ask', words: 'on Mondays' });
    expect(said({ repeat: 'minutes', every: 7, words: 'Every hour' })).toEqual({ k: 'ask', words: 'Every hour' });
  });
  it('words that do not stand in the description, another shape and no answer ask, and nothing is taken from them', () => {
    const unread = { k: 'ask', words: null };
    expect(said({ repeat: 'hours', every: 1, words: 'every night' })).toEqual(unread);
    expect(said({ repeat: 'hours', every: 1 })).toEqual(unread);
    expect(timeIn('Every hour.', TEXT, 0)).toEqual(unread);
    expect(timeIn(null, TEXT, 0)).toEqual(unread);
  });
  it('the route lets out only the body built here, and a cut answer is no answer', () => {
    const b = readBody('openai/gpt-5', TEXT);
    expect(readBodyOk(b)).toBe(true);
    expect(readBodyOk({ ...b, system: 'x' })).toBe(false);
    expect(readBodyOk({ ...b, tools: [] })).toBe(false);
    expect(readText({ status: 'ok', stop_reason: 'max_tokens', text: '{' })).toBeNull();
    expect(readText({ status: 'ok', stop_reason: 'end_turn', text: '{"repeat":"none"}' })).toBe('{"repeat":"none"}');
  });
});
