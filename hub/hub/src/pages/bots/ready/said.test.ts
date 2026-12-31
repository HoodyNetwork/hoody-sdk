// The words of the ready-made Bots in the Hub's languages: they stand for the catalogue's own texts, all of them and no
// others, and a translation keeps what a person would act on (an amount, a time, an address, a file).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HUB_LANGUAGES } from '@kit/lang';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from './Bots.strings.en.json';
import { HOODYS as REAL, type ReadyBot } from './catalogue';
import madeFrom from './said.from.json';
import { EARLIER_JOBS, SENTENCES, asksBeforeOf, exampleOf, jobShown, lineOf, notToLine, roleOf } from './said';
import { asLine, messageLines } from './words';

/** A short sum of an English text (32-bit FNV hash), as said.from.json holds it. */
const sumOf = (text: string): string => {
  let sum = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) sum = Math.imul(sum ^ byte, 0x01000193) >>> 0;
  return sum.toString(16).padStart(8, '0');
};
const TRANSLATIONS = HUB_LANGUAGES.map((l) => l.tag).filter((tag) => tag !== 'en');
type Words = Record<keyof typeof en, string>;
const read = (tag: string): Words => JSON.parse(readFileSync(join(import.meta.dirname, `Bots.strings.${tag}.json`), 'utf8')) as Words;
const bot = (slug: string): ReadyBot => {
  const found = REAL.find((b) => b.slug === slug);
  if (!found) throw new Error(`no ${slug}`);
  return found;
};
const EXAMPLES = REAL.map((b) => `${b.slug}.example` as keyof Words);

describe('the English words', () => {
  it('are the catalogue’s own, word for word: a text changed there needs its twelve languages again', () => {
    // Red at a `.role`: that Bot's job has changed. Write its old text into EARLIER_JOBS (said.ts) too: the Bots people added
    // before keep it, and would show it in English from then on.
    const ofBots = REAL.flatMap((b) => [[`${b.slug}.line`, b.line], [`${b.slug}.role`, b.role], [`${b.slug}.example`, b.example]] as const);
    const shared = REAL.flatMap((b) => [...b.toldNotTo, ...b.asksBefore]).map((text) => [SENTENCES[text] ?? `no words for: ${text}`, text] as const);
    expect(Object.fromEntries([...ofBots, ...shared])).toEqual(en);
  });
  it('hold no sentence that is gone from the catalogue', () => {
    expect(Object.keys(SENTENCES).sort()).toEqual([...new Set(REAL.flatMap((b) => [...b.toldNotTo, ...b.asksBefore]))].sort());
  });
  it('a Bot and a sentence without words here are shown as the catalogue has them', () => {
    const other: ReadyBot = { ...bot('site-guard'), slug: 'not-here', line: 'Does something new.', role: 'A new job.', example: 'Done. All is well.' };
    expect([lineOf(other), roleOf(other), exampleOf(other)]).toEqual(['Does something new.', 'A new job.', 'Done. All is well.']);
    expect([notToLine('do something new'), asksBeforeOf('do something new')]).toEqual(['Do something new', 'do something new']);
  });
});

/** What must read the same in every language: web addresses, files and paths, amounts (with the language's own decimal sign), times of the
 *  day. */
const facts = (text: string): string[] => (text.match(/https?:\/\/[\w./-]*[\w/]|\b[\w-]+\.(?:pdf|example)\b|\/var\/[\w/]+|\b\d+[.,]\d\d\b|\b\d?\d:\d\d\b|\b030\s23125\s042\b/g) ?? []).map((fact) => fact.replace(/\s/g, ' ').replace(/^(\d+),(\d\d)$/, '$1.$2')).sort();

describe.each(TRANSLATIONS)('the words in %s', (tag) => {
  const words = read(tag);
  it('are made from the English of today', () => {
    // Red: that English text has changed. Translate it anew here, then put its new sum beside this language in said.from.json.
    const from = Object.fromEntries(Object.entries(en).map(([key, text]) => [key, sumOf(text)]));
    expect((madeFrom as Record<string, Record<string, string>>)[tag]).toEqual(from);
  });
  it('keep every amount, time, address and file of an example', () => {
    for (const key of EXAMPLES) expect({ key, facts: facts(words[key]) }).toEqual({ key, facts: facts(en[key]) });
  });
  it('write an example one statement to a line, as many as in English, with nothing empty and no space at an end', () => {
    for (const key of EXAMPLES) {
      const lines = messageLines(words[key]).split('\n');
      expect(lines.length, key).toBe(messageLines(en[key]).split('\n').length);
      expect(lines.filter((line) => line === '' || line !== line.trim()), key).toEqual([]);
    }
  });
  it('start what it is told not to do in upper case already', () => {
    for (const [key, text] of Object.entries(words)) if (key.startsWith('not.')) expect(asLine(text)).toBe(text);
  });
});

it('an Arabic text holds a number of several groups together: an ordinary space inside it would turn the groups around', () => {
  for (const [key, text] of Object.entries(read('ar'))) expect({ key, parts: /\d \d/.exec(text)?.[0] }).toEqual({ key, parts: undefined });
});
it('an Arabic line starts with an Arabic word, so it is laid out from the right also where it names Mia or a website', () => {
  const words = read('ar');
  for (const key of EXAMPLES)
    for (const line of words[key].split('\n').filter((one) => !one.startsWith('https://'))) expect(/\p{L}/u.exec(line)?.[0], line).toMatch(/\p{Script=Arabic}/u);
});

describe('a page in German', () => {
  afterEach(() => { vi.doUnmock('./Bots.strings.en.json'); vi.resetModules(); });
  // The build lays the language over the English table (vite.config.mts hubLanguages); here it stands in its place.
  const german = async () => {
    const words = read('de');
    vi.resetModules();
    vi.doMock('./Bots.strings.en.json', () => ({ default: words }));
    return { words, said: await import('./said') };
  };
  it('says in German what a Bot does, writes, does not do and asks before', async () => {
    const { words, said } = await german();
    expect([said.lineOf(bot('site-guard')), said.roleOf(bot('site-guard')), said.exampleOf(bot('site-guard'))]).toEqual([words['site-guard.line'], words['site-guard.role'], words['site-guard.example']]);
    expect([said.notToLine('pay anything'), said.asksBeforeOf('every repair')]).toEqual([words['not.pay'], words['before.repair']]);
  });
  it('shows the job of a Bot the person has in German only while it is still word for word the original', async () => {
    const { words, said } = await german();
    const { role } = bot('page-watch');
    expect(said.jobShown(role)).toBe(words['page-watch.role']);
    for (const own of [`${role} And be kind.`, role.toLowerCase(), 'Answers my customers', '']) expect(said.jobShown(own)).toBe(own);
  });
});

it('in English the job of a Bot the person has is what it says', () => {
  for (const role of [bot('page-watch').role, 'Answers my customers', '']) expect(jobShown(role)).toBe(role);
});
it('an earlier job belongs to a Bot that is still here, and is none of today’s', () => {
  for (const [role, slug] of Object.entries(EARLIER_JOBS)) expect({ role, here: REAL.some((b) => b.slug === slug), today: REAL.some((b) => b.role === role) }).toEqual({ role, here: true, today: false });
});
