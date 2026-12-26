// The words the list, the page of one Bot and the search share: a kind's name, a permission, how often it looks.
import type { IconName, useStrings } from '@kit';
import { hubDir } from '@kit/pure';
import { KINDS, type Kind, type KnownPermission, type ReadyBot } from './catalogue';
import type ownStrings from './Pages.strings.en.json';
import type strings from './Ready.strings.en.json';

export type T = ReturnType<typeof useStrings<typeof strings>>;
/** The words of the list and of a Bot's page (Pages.strings). */
export type Own = ReturnType<typeof useStrings<typeof ownStrings>>;

export const kindName = (t: T, kind: Kind): string => t(`kind.${kind}`);

export const KIND_ICON: Readonly<Record<Kind, IconName>> = {
  websites_and_projects: 'globe', office_and_papers: 'file', everyday_life: 'sun', keeping_watch: 'eye', other: 'bot',
};
/** The groups of the list, in their order. */
export const KIND_ORDER: readonly Kind[] = [...KINDS, 'other'];

/** Each ready-made Bot's own sign where its picture (parts/BotMark) is not drawn, in the terminal: it says what that Bot
 *  does, and no two are alike. A Bot without one takes its kind's. */
const BOT_ICON: Readonly<Record<string, IconName>> = {
  'hoody/site-guard': 'globe', 'hoody/page-watch': 'eye', 'hoody/backup-keeper': 'copy', 'hoody/server-caretaker': 'server',
  'hoody/morning-brief': 'sun', 'hoody/daily-desk': 'inbox',
  'hoody/invoice-desk': 'wallet', 'hoody/meeting-notes': 'notes', 'hoody/school-digest': 'mail', 'hoody/second-brain': 'search', 'hoody/website-builder': 'pane-split', 'hoody/fork-and-improve': 'github',
};
export const botIcon = (bot: ReadyBot): IconName => (Object.hasOwn(BOT_ICON, bot.id) ? BOT_ICON[bot.id]! : KIND_ICON[bot.kind]);

export const PERMISSION_ICON: Readonly<Record<KnownPermission, IconName>> = {
  reads_public_pages: 'globe', reads_your_calendar_link: 'calendar', reads_this_computer: 'computer', reads_a_folder_on_another_computer: 'server', reads_papers_you_give_it: 'file', own_folder: 'files', runs_on_a_timer: 'clock',
  reads_your_database: 'database', installs_reading_programs: 'download', reads_results_of_your_bots: 'bot', asks_programs_for_their_version: 'info', runs_your_project: 'play', tries_your_website: 'eye', puts_a_page_online: 'share', keeps_what_visitors_enter: 'pen',
};

/** What a Bot can look at by itself, without a person handing it anything. */
const LOOKS_AT: ReadonlySet<KnownPermission> = new Set([
  'reads_public_pages', 'reads_your_calendar_link', 'reads_this_computer', 'reads_a_folder_on_another_computer', 'reads_your_database', 'reads_results_of_your_bots', 'runs_your_project', 'tries_your_website',
]);
/** Whether its AI works on what the person hands it (papers, notes, an order), not on something it watches: it takes
 *  papers, it makes a page or a project for them, or it has nothing to look at. Such a Bot also speaks up by itself (a
 *  reminder): its program finds what is due without AI, then wakes the Bot, and the Bot writes that message with AI. */
export const worksWhenAsked = (bot: ReadyBot): boolean =>
  bot.permissions.some((p) => p.known === 'reads_papers_you_give_it' || p.known === 'puts_a_page_online') || bot.permissions.every((p) => p.known !== null && !LOOKS_AT.has(p.known));

/** How a Bot works for a person, read from its data: it watches and speaks up, it writes at a fixed time, or it waits for
 *  work. A Bot's page tells its steps by it. */
export const WAYS = ['watch', 'daily', 'asked'] as const;
export type Way = (typeof WAYS)[number];
export const wayOf = (bot: ReadyBot): Way =>
  bot.aiWhenQuiet === 'once_a_day' || bot.aiWhenQuiet === 'once_a_week' ? 'daily' : bot.aiWhenQuiet === 'none' && worksWhenAsked(bot) ? 'asked' : 'watch';

/** When it uses AI, in a few words: that is what it costs. */
export const quietLine = (t: T, own: Own, bot: ReadyBot): string => (wayOf(bot) === 'asked' ? own('quiet.asked') : t(`quiet.${bot.aiWhenQuiet}`));

/** Whether it is of use only beside other ready-made Bots. */
export const needsOthers = (bot: ReadyBot): boolean => bot.permissions.some((p) => p.known === 'reads_results_of_your_bots');

/** The Bots to begin with, one per way, in the order they are offered: each needs one computer, no sign-in and no other Bot
 *  (list.look.test.tsx holds that). */
export const FIRST: ReadonlySet<string> = new Set(['hoody/website-builder', 'hoody/site-guard', 'hoody/morning-brief']);
export const firstBots = (bots: readonly ReadyBot[]): ReadyBot[] => [...FIRST].flatMap((id) => bots.filter((b) => b.id === id));

/** Where a Bot stands in its group: the one to begin with first, one that is of no use alone last. */
const place = (bot: ReadyBot): number => (FIRST.has(bot.id) ? 0 : needsOthers(bot) ? 2 : 1);
/** The list's own order while nothing is searched: group by group. */
export const inOrder = (bots: readonly ReadyBot[]): ReadyBot[] =>
  [...bots].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || place(a) - place(b));

/** The example message, one sentence to a line, as such a message is read. Its words stay as they are. "no. 17" is no end.
 *  A translated message (said.ts) has its line breaks already: where a sentence ends is not seen the same way in every script. */
export const messageLines = (text: string): string => (text.includes('\n') ? text : text.replace(/(?<=[.?!]"?)(?<!\bno\.) (?=[\p{Lu}\d"/]|https?:)/gu, '\n'));

/** A sentence of the catalogue as a line of its own: its first letter in upper case, the rest as written. */
export const asLine = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A text of the catalogue, or a path, beside a language that runs right to left: kept in its own direction, so its full
 *  stop and its slashes stay where they were written. */
export const whole = (text: string): string => (hubDir() === 'rtl' ? `\u2068${text}\u2069` : text);

export const permissionLine = (t: T, p: ReadyBot['permissions'][number]): string => (p.known ? t(`perm.${p.known}`) : whole(asLine(p.sentence)));

/** How often its programs look, one sentence per different interval, the shortest first. */
export function looksLines(t: T, bot: ReadyBot): string[] {
  const minutes = [...new Set(bot.timers.map((x) => x.everyMinutes))].sort((a, b) => a - b);
  if (minutes.length === 0) return [t('every.never')];
  return minutes.map((n) => (n % 1440 === 0 ? t('every.days', { count: n / 1440 }) : n % 60 === 0 ? t('every.hours', { count: n / 60 }) : t('every.minutes', { count: n })));
}
