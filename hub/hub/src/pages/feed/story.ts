// The three questions of a new Feed, and what each answer writes. The words that are pressed are the words of the draft, and the
// draft is what the Bots get as the Feed's goal: nothing is added that nobody sees.
// The first question offers what is really there (topics.ts). Where that is less than three things, small examples fill up; each
// goes on with its own two questions. Pure: words come in through `t`, the clock and the language are handed in.
import { dayName, dayOf } from './away';
import type strings from './parts/First.strings.en.json';
import type { Topic } from './topics';

export type StoryKey = keyof typeof strings;
type Say = (key: StoryKey, vars?: Record<string, string>) => string;

const EXAMPLES = ['menu', 'stall', 'move'] as const;
type Example = (typeof EXAMPLES)[number];
const FORMS = ['page', 'message', 'plan'] as const;

export interface Choice { id: string; text: string; sub: string; topic?: Topic }
export interface Question { title: string; choices: Choice[] }

export interface Clock { now: number; locale: string }

const LETTERS = ['a', 'b', 'c'] as const;
/** A Friday that is nearer than this is no help. */
const FRIDAY_AWAY = 3;

function subOf(topic: Topic, t: Say, { now, locale }: Clock): string {
  if (topic.kind !== 'folder') return t(topic.kind);
  if (topic.at === null) return t('folder');
  const day = dayOf(topic.at, now);
  return t(`folder.${day}`, { day: dayName(topic.at, day, now, locale) });
}

/** What the new Feed is about: real things first, small examples for the room that is left. */
export function aboutOf(topics: readonly Topic[], t: Say, clock: Clock): Question {
  const real = topics.map((topic): Choice => ({ id: `${topic.kind}:${topic.kind === 'folder' ? topic.path : topic.name}`, text: topic.name, sub: subOf(topic, t, clock), topic }));
  const examples = EXAMPLES.map((e): Choice => ({ id: e, text: t(e), sub: t(`${e}.sub`) }));
  return { title: t(real.length > 0 ? 'about' : 'aboutExamples'), choices: [...real, ...examples].slice(0, 3) };
}

const exampleOf = (id: string | undefined): Example | undefined => EXAMPLES.find((e) => e === id);

/** The second question: what one needs for a thing of one's own, or what matters in an example. */
export function needOf(about: Pick<Choice, 'id' | 'text'> | null, t: Say): Question {
  const example = exampleOf(about?.id);
  if (example) return { title: t(`${example}.need`), choices: LETTERS.map((l) => ({ id: l, text: t(`${example}.need.${l}`), sub: '' })) };
  return { title: about ? t('need', { name: about.text }) : t('needOwn'), choices: FORMS.map((f) => ({ id: f, text: t(`need.${f}`), sub: '' })) };
}

/** The Fridays one can say: the next one that leaves some days, and the one two weeks later. */
function fridays({ now, locale }: Clock): string[] {
  const day = new Date(now);
  const ahead = (5 - day.getDay() + 7) % 7;
  const first = ahead < FRIDAY_AWAY ? ahead + 7 : ahead;
  const words = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  // Days of the calendar: one of them has 23 or 25 hours when the clocks change.
  return [first, first + 14].map((n) => words.format(new Date(day.getFullYear(), day.getMonth(), day.getDate() + n)));
}

/** The third question: a number or a price in two of the examples, else the day. */
export function lastOf(about: string | undefined, t: Say, clock: Clock): Question {
  const example = exampleOf(about);
  if (example === 'menu' || example === 'stall') return { title: t(`${example}.last`), choices: LETTERS.map((l) => ({ id: l, text: t(`${example}.last.${l}`), sub: '' })) };
  return { title: t('when'), choices: [...fridays(clock).map((date, i) => ({ id: `by-${i}`, text: t('when.by', { date }), sub: '' })), { id: 'never', text: t('when.never'), sub: '' }] };
}

/** What comes up next in a draft of this kind. Read from the words themselves, so it is the same when the page is opened again. */
export function placesOf(words: string, t: Say): string[] {
  const kind = EXAMPLES.find((e) => words.includes(t(e))) ?? FORMS.find((f) => words.includes(t(`need.${f}`))) ?? 'plan';
  return LETTERS.map((l) => t(kind === 'move' ? `plan.${l}` : `${kind}.${l}`));
}

/** Everything the three answers can write: for each first answer, what can stand in each line of the draft. */
export const waysOf = (abouts: readonly Pick<Choice, 'id' | 'text'>[], t: Say, clock: Clock): string[][][] =>
  abouts.map((about) => [[about.text], ...[needOf(about, t), lastOf(about.id, t, clock)].map((q) => q.choices.map((c) => c.text))]);

/** The lines of a draft as a Feed's goal: each answer is one line of it, and the agent keeps them. */
export const goalOf = (lines: readonly string[]): string => lines.map((l) => l.trim().replace(/\s+/gu, ' ')).filter(Boolean).join('\n');

/** A goal as the lines of its draft, without the one that only says the name again. */
export function linesOf(goal: string, name: string): string[] {
  const lines = goal.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines[0] === name ? lines.slice(1) : lines;
}
