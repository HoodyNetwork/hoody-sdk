// Every question of every ready-made Bot has its help in asks.ts, and what the Bot gets is one plain line.
import { makeT } from '@kit';
import { installLanguage } from '@kit/lang';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ASKS, LONGEST, OTHER, alone, answersOf, freshSaid, nearLongest, sources, touched, zoneLine, zoneOrNull, type AllSaid, type Around } from './asks';
import raw from './catalogue.gen.json';
import { parseCatalogue } from './catalogue';
import arabic from './Ready.strings.ar.json';
import strings from './Ready.strings.en.json';
import type { T } from './words';

const BOTS = parseCatalogue(raw as unknown);
const bot = (slug: string) => {
  const found = BOTS.find((b) => b.slug === slug);
  if (!found) throw new Error(`no ${slug}`);
  return found;
};
const t = ((key: keyof typeof strings, values: Record<string, string> = {}) => strings[key].replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '')) as unknown as T;
const HOME = { id: 'c-1', name: 'atlas' };
const SHOP = { id: 'c-2', name: 'shop' };
const around = (over: Partial<Around> = {}): Around => ({ zone: 'Asia/Singapore', home: HOME.id, computers: [HOME, SHOP], ...over });
const sentBy = (slug: string, said: AllSaid = {}, over: Partial<Around> = {}) => answersOf(t, bot(slug), { ...freshSaid(bot(slug)), ...said }, around(over));

describe('the help at each question', () => {
  it('knows every question of the catalogue, and none that is gone', () => {
    expect(Object.keys(ASKS).sort()).toEqual(BOTS.flatMap((b) => b.ask.map((q) => `${b.slug}.${q.id}`)).sort());
  });
  it('shows an example wherever something is typed, and offers two to four answers wherever something is pressed', () => {
    for (const [at, help] of Object.entries(ASKS)) {
      if (help.other !== false) expect(help.example, at).toBeDefined();
      if (help.choices) expect(help.choices.length + (help.other === false ? 0 : 1), at).toBeLessThanOrEqual(4);
      if (help.hour?.town) expect(bot(at.split('.')[0] ?? '').ask.map((q) => q.id)).toContain(help.hour.town);
    }
  });
});

describe('what the Bot gets from a page in Arabic', () => {
  beforeEach(() => installLanguage('ar', {}, ['ar']));
  afterEach(() => installLanguage('en', null, []));
  const ar = makeT(arabic) as unknown as T;
  const MARKS = /[\u2066-\u2069]/;
  const inArabic = (slug: string, said: AllSaid, over: Partial<Around> = {}) => answersOf(ar, bot(slug), { ...freshSaid(bot(slug)), ...said }, around(over)).answers;

  it('the page itself draws the folder between invisible marks, and the Bot gets it as it was typed', () => {
    expect(ar('ask.source.sent', { folder: '/home/user/my-shop', computer: 'shop' })).toContain('\u2066/home/user/my-shop\u2069');
    const { source = '' } = inArabic('backup-keeper', { source: { text: '/home/user/my-shop' } });
    expect(source.split(' ')).toContain('/home/user/my-shop');
    expect(source).toContain('Asia/Singapore');
    expect(source).not.toMatch(MARKS);
  });
  // What a person types at any question, with everything in it that such a page sets apart; and the same copied from one.
  const TYPED = 'https://shop.example/menu /home/user/my-shop you@shop.example @shop 8 GB .env';
  const COPIED = '\u2066https://shop.example/menu\u2069 \u2066/home/user/my-shop\u2069 \u2066you@shop.example\u2069 \u2066@shop\u2069 \u20668 GB\u2069 \u2066.env\u2069';
  it.each(BOTS.flatMap((b) => b.ask.map((q) => [b.slug, q.id, q.type] as const)))('%s, %s: no invisible mark, typed, copied or pressed', (slug, id, type) => {
    const [typed, copied] = type === 'url' ? ['https://shop.example/menu', '\u2066https://shop.example/menu\u2069'] : [TYPED, COPIED];
    const own = (text: string) => ({ [id]: { text, ...(ASKS[`${slug}.${id}`]?.choices ? { pick: OTHER as typeof OTHER } : {}) } });
    for (const zone of ['Asia/Singapore', null]) {
      const sent = inArabic(slug, own(typed), { zone })[id] ?? '';
      expect(sent.startsWith(typed), sent).toBe(true);
      expect(sent).not.toMatch(MARKS);
      expect(inArabic(slug, own(copied), { zone })[id]).toBe(sent);
      for (const pick of ASKS[`${slug}.${id}`]?.choices ?? []) expect(inArabic(slug, { [id]: { text: '', pick } }, { zone })[id]).not.toMatch(MARKS);
    }
  });
  it('counts the answer as it is sent, without the marks', () => {
    const text = `/${'a'.repeat(430)}`;
    const said = { source: { text } };
    expect(nearLongest(ar, bot('backup-keeper'), 'source', said, around())).toBe(inArabic('backup-keeper', said).source?.length);
  });
});

describe('an address or a folder copied with invisible signs around it', () => {
  // Those a page, a chat or a list of files puts there to steer the writing direction, before and behind it.
  const SIGNS = ['\u061c', '\u200e', '\u200f', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069'];
  const around2 = (text: string) => SIGNS.flatMap((s) => [`${s}${text}`, `${text}${s}`, `${s} ${text} ${s}`]);
  it('the web address is taken and sent as it is seen', () => {
    for (const text of [...around2('https://shop.example/a'), ...around2('shop.example/a')]) {
      expect(sentBy('site-guard', { address: { text } }), JSON.stringify(text)).toEqual({ answers: { address: 'https://shop.example/a' }, wrong: {} });
    }
  });
  it('the folder is sent as it is seen, and signs alone are no folder', () => {
    const plain = sentBy('backup-keeper', { source: { text: '~/bots/chief' } });
    expect(plain.answers.source).toContain('~/bots/chief');
    for (const text of around2('~/bots/chief')) expect(sentBy('backup-keeper', { source: { text } }), JSON.stringify(text)).toEqual(plain);
    expect(sentBy('backup-keeper', { source: { text: '\u200e\u2069' } }).wrong.source).toBe(strings['add.err.missing']);
  });
  it('a sentence keeps the signs the person’s own writing needs', () => {
    const text = 'גן\u200f (בוקר)';
    expect(sentBy('school-digest', { who: { text } }).answers.who).toBe(text);
  });
});

describe('what the Bot gets', () => {
  it('Daily Desk can be added without a word: the usual answers, with the person’s time zone at the hour', () => {
    expect(sentBy('daily-desk')).toEqual({ answers: { time: 'Every day at 8:00 (my time zone: Asia/Singapore)', pace: 'Every time' }, wrong: {} });
  });
  it('sends no time zone that says nothing, and none twice', () => {
    expect(sentBy('daily-desk', {}, { zone: null }).answers.time).toBe('Every day at 8:00');
    expect(sentBy('daily-desk', { time: { text: '7:30, Asia/Singapore', pick: OTHER } }).answers.time).toBe('7:30, Asia/Singapore');
    expect([zoneOrNull('UTC'), zoneOrNull('Etc/UTC'), zoneOrNull(undefined), zoneOrNull('Europe/Lisbon')]).toEqual([null, null, null, 'Europe/Lisbon']);
  });
  it('lets the town of Morning Brief count instead', () => {
    const said = { sources: { text: 'bbc.com' }, place: { text: 'Lisbon' } };
    expect(sentBy('morning-brief', said).answers).toEqual({ sources: 'bbc.com', time: 'Every day at 8:00', place: 'Lisbon' });
    expect(sentBy('morning-brief', { ...said, place: { text: ' ' } }).answers.time).toBe('Every day at 8:00 (my time zone: Asia/Singapore)');
  });
  it('says No to the weekly line without an hour, and nothing about a time zone there', () => {
    const notes = bot('meeting-notes');
    expect(sentBy('meeting-notes', { meeting: { text: 'team' } }).answers).toEqual({ meeting: 'team', weekly: 'No' });
    const help = ASKS['meeting-notes.weekly'];
    if (!help) throw new Error('no help');
    expect(zoneLine(t, help, freshSaid(notes).weekly, {}, 'Asia/Singapore')).toBeUndefined();
    expect(zoneLine(t, help, { text: '', pick: 'ask.week.mon' }, {}, 'Asia/Singapore')).toBe('Counted in your time zone, Asia/Singapore.');
    expect(zoneLine(t, help, { text: '', pick: 'ask.week.mon' }, {}, null)).toBe('The Bot asks in its chat which time zone counts.');
  });
  it('names Backup Keeper’s folder and computer in one line, and never offers the computer the Bot lives on', () => {
    const source = { source: { text: '/home/user/my-shop' } };
    expect(sentBy('backup-keeper', source)).toEqual({ answers: { source: '/home/user/my-shop (on the computer shop). My time zone: Asia/Singapore' }, wrong: {} });
    expect(sentBy('backup-keeper', source, { zone: null }).answers.source).toBe('/home/user/my-shop (on the computer shop)');
    expect(sources({ text: '', computer: HOME.id }, around({ computers: [HOME, SHOP, { id: 'c-3', name: 'shop' }] }))).toEqual({ ids: ['c-2', 'c-3'], picked: undefined });
    const three = { computers: [HOME, SHOP, { id: 'c-3', name: 'shop' }] };
    expect(sentBy('backup-keeper', source, three).wrong).toEqual({ 'source.computer': strings['add.err.computer'] });
    expect(sentBy('backup-keeper', { source: { ...source.source, computer: 'c-3' } }, three).answers.source).toBe('/home/user/my-shop (on the computer shop, c-3). My time zone: Asia/Singapore');
    // Nothing to copy from now: said above the box, and the box keeps what is typed.
    expect(sentBy('backup-keeper', source, { computers: [HOME] })).toEqual({ answers: { source: '/home/user/my-shop. My time zone: Asia/Singapore' }, wrong: {} });
    const keeper = bot('backup-keeper');
    expect([alone(keeper, around()), alone(keeper, around({ computers: [HOME] })), alone(keeper, around({ home: undefined })), alone(bot('daily-desk'), around({ computers: [HOME] }))]).toEqual([false, true, false, false]);
  });
  it('says every night’s time zone at Backup Keeper’s folder', () => {
    const help = ASKS['backup-keeper.source'];
    if (!help) throw new Error('no help');
    expect(zoneLine(t, help, { text: '' }, {}, 'Asia/Singapore')).toBe('It copies every night, in your time zone, Asia/Singapore.');
    expect(zoneLine(t, help, { text: '' }, {}, null)).toBe('The Bot asks in its chat which time zone counts.');
  });
  it('counts an answer as it is sent, and only near the longest', () => {
    const near = (text: string) => nearLongest(t, bot('backup-keeper'), 'source', { source: { text } }, around());
    const tail = ' (on the computer shop). My time zone: Asia/Singapore'.length;
    expect(near('/home/user/my-shop')).toBeUndefined();
    expect(near('a'.repeat(400 - tail))).toBeUndefined();
    expect(near('a'.repeat(401 - tail))).toBe(401);
    expect(near('a'.repeat(600))).toBe(600 + tail);
  });
  it('counts a web address with the https:// that is put before it, so the box and Add agree', () => {
    const typed = `shop.example/${'a'.repeat(482)}`;
    const count = (text: string) => nearLongest(t, bot('site-guard'), 'address', { address: { text } }, around());
    expect(typed.length).toBe(495);
    expect([count(typed), count(`https://${typed}`)]).toEqual([503, 503]);
    expect(sentBy('site-guard', { address: { text: typed } }).wrong).toEqual({ address: strings['add.err.long'] });
    expect(count(typed.slice(0, 492))).toBe(LONGEST);
    expect(sentBy('site-guard', { address: { text: typed.slice(0, 492) } }).wrong).toEqual({});
    // No address yet: counted as it stands.
    expect(count('a '.repeat(230))).toBe(459);
  });
  it('makes one line of a few sentences, and says when they are too long', () => {
    expect(sentBy('website-builder', { about: { text: ' A bakery.\n\nOpening hours. ' }, old: { text: 'old.example' } }).answers).toEqual({ about: 'A bakery. Opening hours.', old: 'https://old.example' });
    expect(sentBy('website-builder', { about: { text: 'a'.repeat(LONGEST) } }).wrong).toEqual({});
    expect(sentBy('website-builder', { about: { text: 'a'.repeat(LONGEST + 1) } }).wrong).toEqual({ about: strings['add.err.long'] });
  });
  it('asks for what is needed, the needed questions first', () => {
    expect(Object.keys(sentBy('morning-brief', { time: { text: '', pick: OTHER } }).wrong)).toEqual(['sources', 'time']);
    expect(sentBy('site-guard', { address: { text: 'my shop' } }).wrong).toEqual({ address: strings['add.err.url'] });
    expect(sentBy('second-brain').wrong).toEqual({});
  });
  it('counts as changed only what the person changed', () => {
    const desk = bot('daily-desk');
    expect(touched(desk, freshSaid(desk))).toBe(false);
    expect(touched(desk, { ...freshSaid(desk), pace: { text: '', pick: 'ask.pace.changed' } })).toBe(true);
  });
});
