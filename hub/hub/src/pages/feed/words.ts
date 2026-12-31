// Which words a value of the Feed has on the screen: string keys and times, no React.
import { formatDateTime, formatTime, type StringKey, type Translate } from '@kit';
import type strings from './strings.en.json';
import type { Card, Feed, Made, Pays, PlaceState, Setup, Tone, Via } from './types';
import type { Day } from './away';
import type { Press } from './deck';

export type Key = StringKey<typeof strings>;

/** A Bot gets the answers and does the work itself, in the Feed's folder: then the Feed writes no drafts, and neither its limit nor its
 *  "paid by" covers that work. Without a Bot, or with the answers kept here, the Feed writes drafts. An older agent does not say. */
export const botWorks = (feed: Pick<Feed, 'bots' | 'settings'>): boolean => feed.bots.length > 0 && feed.settings.dispatch === 'auto';

export const TONE: Record<Tone, Key> = { lively: 'tone.lively', plain: 'tone.plain', warm: 'tone.warm', expert: 'tone.expert' };
export const VIA: Record<Via, Key> = { 'claude-code': 'via.claude', antigravity: 'via.antigravity', chatgpt: 'via.chatgpt', 'hoody-ai': 'via.hoody', key: 'via.key' };
export const SETUP: Record<Setup, Key> = { auto: 'set.setup.auto', thrifty: 'set.setup.thrifty', best: 'set.setup.best', own: 'set.setup.own' };
export const PAYS: Record<Pays, Key> = { plan: 'set.pays.plan', free: 'set.pays.free', key: 'set.pays.key' };
/** What nobody chose is "still open" here as everywhere. */
export const PLACE: Record<PlaceState, Key> = { open: 'map.open', decided: 'map.decided', made: 'map.made', for_you: 'map.forYou', ignored: 'map.ignored' };
/** The last answer with its day, and what is new since: a sentence each, for a day's name, a date and "yesterday" need other
 *  small words before them in most languages. */
export const LAST: Record<Day, Key> = { today: 'line.last.today', yesterday: 'line.last.yesterday', weekday: 'line.last.weekday', date: 'line.last.date' };
export const MADE: Record<Made['state'], Key> = { writing: 'made.writing', draft: 'made.draft', not_finished: 'made.notFinished', rejected: 'made.rejected', put_in: 'made.putIn' };

/** The six wishes; one press counts at once. The agent gets these English words in every language, so that it always reads the
 *  same wish. They are written out here and not read from the strings: the build gives a strings table in the chosen language.
 *  Do not change them with the label: a Feed keeps the words, and they are how a kept wish is known again. */
export const WISHES: readonly { key: Key; text: string }[] = ([
  ['improve.bigger', 'Bigger questions'],
  ['improve.fewer', 'Fewer small questions'],
  ['improve.ideas', 'More ideas'],
  ['improve.show', 'Show me more, ask less'],
  ['improve.shorter', 'Shorter'],
  ['improve.contradict', 'Contradict me'],
] as const).map(([key, text]) => ({ key, text }));

/** A kept wish as the person reads it: one of the six in their language, own words as they were written. */
export function wishShown(text: string, t: Translate<typeof strings>): string {
  const key = WISHES.find((w) => w.text === text)?.key;
  return key ? t(key) : text;
}

/** What a skip leaves behind, by the card: the agent's own words (led.ts). */
const SKIPPED: Partial<Record<Card['kind'], Key>> = { question: 'line.skip', result: 'line.skipDraft', idea: 'line.skipIdea', take: 'line.skipTake', for_you: 'line.skipForYou' };

/** The key of the line about a press; the values are the caller's. */
export function lineKey(press: Press, kind: Card['kind']): Key {
  switch (press.kind) {
    case 'choice': case 'own': return 'line.choice';
    case 'skip': return SKIPPED[kind] ?? 'line.skipPlain';
    case 'good': return 'line.good';
    case 'not_for_me': return 'line.notForMe';
    case 'take_all': return 'line.taken';
    case 'one_by_one': return 'line.oneByOne';
    case 'all_fine': return 'line.allFine';
    case 'repair': return 'line.repair';
    case 'already': return 'line.already';
    case 'quiet': return 'line.quiet';
    case 'never': return 'line.never';
    case 'ignore': case 'unsure': return 'line.skipPlain';
  }
}

/** What was pressed on a card one went back to. A skip has words of its own (Lines.tsx): it is no answer. */
export function backKey(press: Press | null): Key {
  if (press === null) return 'back.passed';
  switch (press.kind) {
    case 'choice': case 'own': return 'back.pressed';
    case 'good': return 'back.good';
    case 'not_for_me': return 'back.notForMe';
    default: return 'back.other';
  }
}

/** What was decided, where a line cuts it by itself: the agent's short form, but not one that is cut already. */
export const saidShort = ({ short, value }: { short: string; value: string }): string => (short === '' || short.endsWith('…') ? value : short);

/** One's own words as the agent keeps them: one line, one space between two words. */
export const oneLine = (text: string): string => text.trim().replace(/\s+/gu, ' ');

/** A sentence ends once: an answer that brings its own full stop, or ? or !, gets no second one behind it. */
export const oneStop = (sentence: string): string => sentence.replace(/([.!?…。！？؟।۔])[.。।۔]$/u, '$1');

/** The same inside a text of the agent, which joins answers with full stops of their own: "Fill it again.. Still open" loses
 *  one dot and no word. Three dots stay three. */
export const oneStopEach = (text: string): string => text.replace(/([^.])\.\.(?=\s|$)/gu, '$1.');

/** A source that is a phrase already ("In orders.csv: …", "On Tuesday Ana asked") says by itself where it is from. A name
 *  ("orders.csv, 140 orders") needs "From:" before it. */
export const saysWhere = (source: string): boolean => /^\p{Lu}[\p{L}’']*\s/u.test(source);

/** The keys of the answers in the order of their buttons: what 1 to 4 press. A notice has none: "Repair" sends a message to
 *  a Bot, and nothing that leaves the Feed is on a key. */
export function numbered(card: Card): Press[] {
  if (card.kind === 'notice') return [];
  if (card.can.includes('choice')) return card.choices.map((c) => ({ kind: 'choice', choice: c.id, value: c.text }));
  return (['good', 'not_for_me', 'take_all', 'one_by_one', 'all_fine'] as const).filter((k) => card.can.includes(k)).map((kind) => ({ kind }));
}

/** Until when something is used up: the time, and the day with it when that is not today. A week's limit ends days later. */
export const untilWhen = (until: number, now: number): string =>
  (new Date(until).toDateString() === new Date(now).toDateString() ? formatTime(until) : formatDateTime(until));

/** A heading whose numbers keep their word: "9 €" and "140 orders" never break apart. */
export const tied = (heading: string): string => heading.replace(/(\d) (?=[\p{L}\p{Sc}%])/gu, '$1\u00a0');

/** A made thing that can be opened: there is its text, or the reason why it is not finished. */
export const canOpen = (m: Made): boolean => m.state !== 'writing';

/** What still waits for the person, said behind its state: a draft they went past is not dealt with, and one they opened
 *  waits for their answer. An agent that does not say so gets the plain "new" until it is opened. */
export function waitsKey(m: Made): Key | null {
  if (m.state === 'draft' && m.judged !== undefined) return m.judged ? null : m.seen ? 'made.unsaid' : 'made.unseen';
  return m.seen || !canOpen(m) ? null : 'made.new';
}
