// How the Add drawer asks each question of a ready-made Bot, so nobody faces an empty box: the question in the person's
// language, an example, and for a question with a few usual answers those answers to press. The questions themselves come
// from the catalogue; one this table does not know is asked in the catalogue's own words (asks.test.ts fails then).
// The Bot gets one plain line per question (answersOf).
import { unisolateShown } from '@kit';
import { webUrl, withoutDirectionSigns } from './add.logic';
import type { ReadyBot } from './catalogue';
import { whole, type T } from './words';

type Key = Parameters<T>[0];
type Question = ReadyBot['ask'][number];

export interface AskHelp {
  /** The question. */
  readonly label: Key;
  /** An example, under the box. With `choices` it stands under the box of "Something else". */
  readonly example?: Key;
  /** Usual answers to press; the first one is chosen already. */
  readonly choices?: readonly [Key, ...Key[]];
  /** With `choices`: false where these are all the answers there are. */
  readonly other?: false;
  /** The answer holds an hour, so the person's time zone goes with it. `town`: the question whose answer names a town,
   *  which counts instead. `never`: the choice without an hour. */
  readonly hour?: { readonly town?: string; readonly never?: Key };
  /** A few sentences: a larger box. */
  readonly long?: true;
  /** A folder on another computer, copied every night: the computer is picked, the folder is typed, and the person's time
   *  zone goes with them. */
  readonly folder?: true;
}

const WEEKLY = { choices: ['ask.week.no', 'ask.week.mon', 'ask.week.sun'], example: 'ask.week.eg', hour: { never: 'ask.week.no' } } as const satisfies Partial<AskHelp>;

/** By the Bot's slug and the question's id. */
export const ASKS: Readonly<Record<string, AskHelp>> = {
  'backup-keeper.source': { label: 'ask.source', example: 'ask.source.eg', folder: true },
  'daily-desk.time': { label: 'ask.when', choices: ['ask.when.daily', 'ask.when.weekdays', 'ask.when.mondays'], example: 'ask.when.eg', hour: {} },
  'daily-desk.pace': { label: 'ask.pace', choices: ['ask.pace.always', 'ask.pace.changed'], other: false },
  'invoice-desk.country': { label: 'ask.country', example: 'ask.country.eg' },
  'meeting-notes.meeting': { label: 'ask.meeting', example: 'ask.meeting.eg' },
  'meeting-notes.weekly': { label: 'ask.tasks', ...WEEKLY },
  'morning-brief.sources': { label: 'ask.sources', example: 'ask.sources.eg' },
  'morning-brief.time': { label: 'ask.when', choices: ['ask.when.daily', 'ask.when.weekdays'], example: 'ask.when.eg', hour: { town: 'place' } },
  'morning-brief.place': { label: 'ask.place', example: 'ask.place.eg' },
  'page-watch.address': { label: 'ask.page', example: 'add.urlHint' },
  'page-watch.value': { label: 'ask.value', example: 'ask.value.eg' },
  'school-digest.who': { label: 'ask.who', example: 'ask.who.eg' },
  'school-digest.page': { label: 'ask.news', example: 'ask.news.eg' },
  'school-digest.time': { label: 'ask.write', choices: ['ask.write.morning', 'ask.write.evening'], example: 'ask.write.eg', hour: {} },
  'second-brain.subjects': { label: 'ask.subjects', example: 'ask.subjects.eg' },
  'second-brain.weekly': { label: 'ask.earlier', ...WEEKLY },
  'site-guard.address': { label: 'ask.site', example: 'add.urlHint' },
  'website-builder.about': { label: 'ask.about', example: 'ask.about.eg', long: true },
  'website-builder.old': { label: 'ask.old', example: 'add.urlHint' },
};

export const helpFor = (slug: string, question: string): AskHelp | undefined => ASKS[`${slug}.${question}`];

/** The question as the page of the Bot and the form say it. */
export function questionText(t: T, slug: string, q: Question): string {
  const help = helpFor(slug, q.id);
  return help ? t(help.label) : whole(q.text);
}

export const OTHER = 'other';
/** What the form holds for one question. `pick`: the pressed answer, OTHER for the person's own words (`text`), undefined
 *  where there is nothing to press. `computer`: where the folder is, once picked. */
export interface Said {
  readonly text: string;
  readonly pick?: Key | typeof OTHER;
  readonly computer?: string;
}
export type AllSaid = Readonly<Record<string, Said>>;

/** A fresh form: the usual answers are pressed already. */
export const freshSaid = (bot: ReadyBot): AllSaid =>
  Object.fromEntries(bot.ask.map((q): [string, Said] => {
    const first = helpFor(bot.slug, q.id)?.choices?.[0];
    return [q.id, first ? { text: '', pick: first } : { text: '' }];
  }));

/** Whether the person has answered or changed anything. */
export function touched(bot: ReadyBot, all: AllSaid): boolean {
  const fresh = freshSaid(bot);
  return bot.ask.some(({ id }) => (all[id]?.text ?? '') !== '' || all[id]?.computer !== undefined || all[id]?.pick !== fresh[id]?.pick);
}

/** The longest answer the call takes (ANSWER_MAX in templates.helper.ts). */
export const LONGEST = 500;

/** A time zone by its name; null where it says nothing about the person: a terminal on a server runs in UTC, so there the
 *  Bot asks. */
export const zoneOrNull = (name: string | undefined): string | null => (!name || /^(?:etc\/.*|utc|gmt|universal|zulu)$/i.test(name) ? null : name);
export const ownZone = (): string | null => zoneOrNull(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** What the form knows beside the answers. `home`: the computer the Bot will live on. `computers`: those a Bot can use now. */
export interface Around {
  readonly zone: string | null;
  readonly home: string | undefined;
  readonly computers: readonly { readonly id: string; readonly name: string }[];
}

/** The computers a folder can be copied from (every one but the Bot's own) and the picked one. The only one is picked
 *  already. */
export function sources(said: Said | undefined, around: Around): { ids: readonly string[]; picked: string | undefined } {
  const ids = around.computers.filter((c) => c.id !== around.home).map((c) => c.id);
  const picked = said?.computer !== undefined && ids.includes(said.computer) ? said.computer : undefined;
  return { ids, picked: picked ?? (ids.length === 1 ? ids[0] : undefined) };
}

/** Whether the Bot copies from another computer and there is none it could copy from now. */
export const alone = (bot: ReadyBot, around: Around): boolean =>
  around.home !== undefined && bot.ask.some((q) => helpFor(bot.slug, q.id)?.folder) && sources(undefined, around).ids.length === 0;

/** A computer as the line names it: by its name, and by its id too where two share a name. */
function computerWords(computers: Around['computers'], id: string): string {
  const name = computers.find((c) => c.id === id)?.name ?? id;
  return computers.filter((c) => c.name === name).length > 1 ? `${name}, ${id}` : name;
}

const townGiven = (help: AskHelp, all: AllSaid): boolean => help.hour?.town !== undefined && (all[help.hour.town]?.text ?? '').trim() !== '';
const noHour = (help: AskHelp, said: Said | undefined): boolean => !help.hour || (help.hour.never !== undefined && said?.pick === help.hour.never);

/** Whose time zone counts, said at a question about an hour. */
export function zoneLine(t: T, help: AskHelp, said: Said | undefined, all: AllSaid, zone: string | null): string | undefined {
  if (help.folder && zone !== null) return t('ask.source.night', { zone });
  if (!help.folder && noHour(help, said)) return undefined;
  if (zone === null) return townGiven(help, all) ? undefined : t('ask.zone.asked');
  return t(help.hour?.town ? 'ask.zone.town' : 'ask.zone', { zone });
}

/** One answer as one plain line; '' when there is none. An Arabic page draws a path, an address or a size between two
 *  invisible marks (kit/strings.ts): they are taken out again. Other signs of that kind are taken out of a folder and of
 *  a web address only (withoutDirectionSigns): in a sentence a person may need them. */
const lineOf = (t: T, help: AskHelp | undefined, said: Said | undefined, all: AllSaid, around: Around): string =>
  unisolateShown(shownLine(t, help, said, all, around));

function shownLine(t: T, help: AskHelp | undefined, said: Said | undefined, all: AllSaid, around: Around): string {
  // A line break could make an answer look like a message of its own, so the call refuses it: here it becomes a space.
  const typed = (said?.text ?? '').replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').trim();
  const line = said?.pick !== undefined && said.pick !== OTHER ? t(said.pick) : help?.folder ? withoutDirectionSigns(typed) : typed;
  if (line === '' || !help) return line;
  const { zone } = around;
  if (help.folder) {
    const from = sources(said, around).picked;
    const source = from === undefined ? line : t('ask.source.sent', { folder: line, computer: computerWords(around.computers, from) });
    return zone === null || line.includes(zone) ? source : t('ask.source.zoned', { source, zone });
  }
  return zone === null || noHour(help, said) || townGiven(help, all) || line.includes(zone) ? line : t('ask.zoned', { when: line, zone });
}

/** How long an answer is as it is sent (a web address with its https://), once that comes near the longest one; undefined before. */
export function nearLongest(t: T, bot: ReadyBot, question: string, all: AllSaid, around: Around): number | undefined {
  const line = lineOf(t, helpFor(bot.slug, question), all[question], all, around);
  const isAddress = bot.ask.some((q) => q.id === question && q.type === 'url');
  const { length } = (isAddress ? webUrl(line) : null) ?? line;
  return length > LONGEST * 0.8 ? length : undefined;
}

/** Where the computer of a folder question has its own error and focus. */
export const computerPart = (question: string): string => `${question}.computer`;

/** The answers as they are sent, and what is wrong with them, in the form's order: the needed questions first. */
export function answersOf(t: T, bot: ReadyBot, all: AllSaid, around: Around): { answers: Record<string, string>; wrong: Record<string, string> } {
  const answers: Record<string, string> = {};
  const wrong: Record<string, string> = {};
  for (const q of [...bot.ask.filter((x) => x.required), ...bot.ask.filter((x) => !x.required)]) {
    const help = helpFor(bot.slug, q.id);
    const line = lineOf(t, help, all[q.id], all, around);
    const address = q.type === 'url' && line !== '' ? webUrl(line) : line;
    if (help?.folder) {
      const from = sources(all[q.id], around);
      if (from.ids.length > 0 && from.picked === undefined) wrong[computerPart(q.id)] = t('add.err.computer');
    }
    if (line === '' && q.required) wrong[q.id] = t('add.err.missing');
    else if (address === null) wrong[q.id] = t('add.err.url');
    else if (address.length > LONGEST) wrong[q.id] = t('add.err.long');
    answers[q.id] = address ?? line;
  }
  return { answers, wrong };
}
