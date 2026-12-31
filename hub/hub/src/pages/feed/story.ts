// The three questions of a new Feed, and what each answer writes. The words that are pressed are the words of the draft, and the
// draft is what the Bots get as the Feed's goal: nothing is added that nobody sees.
// Only three examples have special follow-up questions.
import { formatDay } from '@kit/pure';
import { dayName, dayOf } from './away';
import type strings from './parts/First.strings.en.json';
import type { Topic } from './topics';

export type StoryKey = keyof typeof strings;
type Say = (key: StoryKey, vars?: Record<string, string>) => string;

const SPECIAL = ['ship', 'tool', 'issues'] as const;
type Example = (typeof SPECIAL)[number];
const FORMS = ['page', 'message', 'plan'] as const;

export interface Choice { id: string; text: string; sub: string; topic?: Topic }
export interface Question { title: string; choices: Choice[] }

export interface Clock { now: number; locale: string }

const LETTERS = ['a', 'b', 'c'] as const;
/** A Friday that is nearer than this is no help. */
const FRIDAY_AWAY = 3;

function subOf(topic: Topic, t: Say, { now, locale }: Clock): string {
  if (topic.kind === 'example' || topic.at === null) return '';
  const day = dayOf(topic.at, now);
  return t(`${topic.kind}.${day}`, { day: dayName(topic.at, day, now, locale) });
}

export function aboutOf(topics: readonly Topic[], t: Say, clock: Clock, bot?: string): Question {
  const title = bot ? t('about', { bot }) : t('aboutNobody');
  const choices = topics.map((topic): Choice => {
    if (topic.kind === 'example') return { id: topic.id, text: topic.name, sub: '' };
    const id = topic.kind === 'folder' ? `folder:${topic.path}` : `chat:${topic.name}`;
    return { id, text: topic.name, sub: subOf(topic, t, clock), topic };
  });
  return { title, choices };
}

const exampleOf = (id: string | undefined): Example | undefined => SPECIAL.find((e) => e === id);

/** The second question: what one needs for a thing of one's own, or what matters in an example. */
export function needOf(about: Pick<Choice, 'id' | 'text' | 'topic'> | null, t: Say): Question {
  const example = exampleOf(about?.id);
  if (example) return { title: t(`${example}.need`), choices: LETTERS.map((l) => ({ id: l, text: t(`${example}.need.${l}`), sub: '' })) };
  return { title: about?.topic?.kind === 'folder' ? t('need', { name: about.text }) : t('needOwn'), choices: FORMS.map((f) => ({ id: f, text: t(`need.${f}`), sub: '' })) };
}

/** The Fridays one can say: the next one that leaves some days, and the one two weeks later. */
function fridays({ now, locale }: Clock): string[] {
  const day = new Date(now);
  const ahead = (5 - day.getDay() + 7) % 7;
  const first = ahead < FRIDAY_AWAY ? ahead + 7 : ahead;
  // Days of the calendar: one of them has 23 or 25 hours when the clocks change.
  return [first, first + 14].map((n) => formatDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() + n), { weekday: 'long', day: 'numeric', month: 'long' }, { now, locale }));
}

/** The third question: two of the examples have their own, everything else is asked for the day. */
export function lastOf(about: string | undefined, t: Say, clock: Clock): Question {
  const example = exampleOf(about);
  if (example === 'tool' || example === 'issues') return { title: t(`${example}.last`), choices: LETTERS.map((l) => ({ id: l, text: t(`${example}.last.${l}`), sub: '' })) };
  return { title: t('when'), choices: [...fridays(clock).map((date, i) => ({ id: `by-${i}`, text: t('when.by', { date }), sub: '' })), { id: 'never', text: t('when.never'), sub: '' }] };
}

/** What comes up next in a draft of this kind. Read from the words themselves, so it is the same when the page is opened again. */
export function placesOf(words: string, t: Say): string[] {
  const kind = SPECIAL.find((e) => words.includes(t(e))) ?? FORMS.find((f) => words.includes(t(`need.${f}`))) ?? 'plan';
  return LETTERS.map((l) => t(`${kind}.${l}`));
}

/** Everything the three answers can write: for each first answer, what can stand in each line of the draft. */
export const waysOf = (abouts: readonly Pick<Choice, 'id' | 'text' | 'topic'>[], t: Say, clock: Clock): string[][][] =>
  abouts.map((about) => [[about.text], ...[needOf(about, t), lastOf(about.id, t, clock)].map((q) => q.choices.map((c) => c.text))]);

/** The lines of a draft as a Feed's goal: each answer is one line of it, and the agent keeps them. */
export const goalOf = (lines: readonly string[]): string => lines.map((l) => l.trim().replace(/\s+/gu, ' ')).filter(Boolean).join('\n');

/** A goal as the lines of its draft, without the one that only says the name again. */
export function linesOf(goal: string, name: string): string[] {
  const lines = goal.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines[0] === name ? lines.slice(1) : lines;
}
