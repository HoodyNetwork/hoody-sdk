// What a short row (the bell's list) says under a notice's title (pure: no React, no I/O): which one it is about, and where the request
// came from. Only what the title does not say already, and only what the notice itself says: a name, an amount, what changed. A notice
// that says nothing more has nothing here, and its row shows the time alone.
import { holdsId, idsCut } from '@kit/controls/Link.pure';
import type { Notice } from './data';
import { RULES, tokenNameOf } from './events';
import { noticeLead, noticePlainText } from './logic';

export interface RowDetail {
  /** The names, amounts or words that tell this notice from others with its title. May be cut at its end where it is drawn. */
  what: string;
  /** The address a request came from, as the platform shortened it; '' when the notice does not say. */
  where: string;
}

/** So many of a row that stands for several. */
const MOST = 3;
const USD = String.raw`(\$[\d,]+\.\d{2})`;
/** The slice of a paid server, as its notices name it after the plan: `Your paid subserver "Standard" (Bright Lynx)`. */
const SLICE = /[Yy]our paid subserver(?: "[^"]*")? \(([^()]+)\)/;

/** The platform's sentences and the part of each that tells which one: its groups, in order (events.test.ts holds the titles,
 *  rowDetail.test.ts a real sentence for each). The first line whose title fits counts. */
const WHICH: readonly [title: string | RegExp, ...says: RegExp[]][] = [
  // Computers and storage shares.
  [/^Computer '.*' is now running$/, /^Your computer '.*' in project '(.+)' has successfully started/],
  ['Computer failed', /^(.+?) entered FAILED state/],
  ['Computer no longer available', /^The server running (.+) was (?:reinstalled|removed),/],
  ['Computers Expired', /^Server (.+?) terminated\./],
  [/^Storage Share (?:Expiring Soon|Expired)$/, /^Your storage share from (.+?) (?:will expire on|has expired) /],
  // Servers: orders and rentals.
  [/^Your server order is (?:running late$|late:)/, /^(.+?) was due by /],
  ['Your server reservation was refunded', /^(.+?): /, new RegExp(USD)],
  ['Server reserved', /^You reserved (.+?) for \d/],
  ['Server released', /^The hold on (.+?) ended, /],
  ['Your server is ready', /^(.+?) is now active\./],
  ['Server rental expiring soon', /^Your rental of (.+?) ends /],
  ['Server hold period ending: data will be deleted', /^The hold period on (.+?) ends /],
  ['Server in hold: action required', /^Your rental of (.+?) ended\./],
  ['Some computers have not started again yet', /^Your rental of (.+?) was extended/],
  ['Server rental confirmed', /^(.+?)\. Rented /],
  ['Server rental extended', /^(.+?): rental /],
  ['Server assigned to your account', /^(.+?) has been assigned to you/],
  ['Free server assigned', /^(.+?) is ready\./],
  // Paid servers and the wallet.
  [/^Paid (?:sub)?server renewed$/, /^Your paid (?:sub)?server (?:on )?(.+?) was renewed /, new RegExp(`${USD} was charged`)],
  ['Payment received', new RegExp(`${USD} was added to your wallet`)],
  ['Your paid subserver is ready', /^Your paid subserver (.+?) is ready/, new RegExp(`${USD} was charged`)],
  ['Paid subserver running again', /^Your paid subserver (.+?) is running again/, new RegExp(`${USD} was charged`)],
  ['Paid subserver upgraded', /^Your paid subserver (?:(.+?) )?now runs on (.+?)\. \$/],
  ['Your paid subserver could not be set up', /^We could not set up your paid subserver (.+?)\. Nothing/],
  ['Paid subserver charge refunded', new RegExp(USD)],
  // Their title has the plan's name already: the server it is, and the amount where one is asked for.
  [/(?: renews soon|: renewal needs attention)$/, SLICE, new RegExp(`${USD} (?:will be charged|renewal)`)],
  [/(?: stopped: | ended: auto-renew was off$| will be deleted | was permanently deleted$|, computers stop in 1 day$)/, SLICE],
  // Sign-in and account.
  ['Email change requested', /email address to (\S+) was requested/],
  ['Email address changed', /email address was changed to (\S+)\. /],
  ['New sign-in method linked', /^An? (.+?) login was /],
  // Projects.
  ['Added to project', /^You've been added to project "(.+)" with (\w+) access/],
  ['Project access updated', /^Your access on project "(.+)" changed/, / changed: (\w+ → \w+)\.$/],
  ['Removed from project', /^Your access to project "(.+)" was revoked/],
  ['New access to your project', /^In your project "(.+?)":/],
  // Domains.
  [/^(?:Domain |WHOIS privacy |A transfer code )/, /\b(?:of|for) ((?:[^\s".,()]+\.)+[^\s".,()]+)/],
];

/** The names Hoody Agent gives its keys carry its realm's and its own number, which say nothing to a person: "hoody-agent".
 *  A person's own name stays whole ("backup realm deadbeef"). */
const plainName = (name: string): string => name.replace(/^(hoody-agent)(?: (?:realm|supervisor) [0-9a-f]{8,}…?)+(?= |$)/i, '$1').trim();

/** Always the sentence's last words: a name in the middle of it that reads the same is not the place.
 *  The platform writes "192.0.2.x", or the first half of a long address with its size: "2001:db8:1c1b:77e0::/64" (the size is left out). */
const CAME_FROM = / Request came from ([0-9A-Fa-fx.:]{3,45})(?:\/\d{1,3})?\.$/;

/** Words that say nothing new beside a title. */
const PLAIN = new Set(['your', 'yours', 'been', 'have', 'with', 'from', 'this', 'that', 'received', 'just']);
const words = (text: string): string[] => (text.toLowerCase().match(/[\p{L}\p{N}$-]{4,}/gu) ?? []).filter((w) => !PLAIN.has(w));

/** For a title nobody listed above (news, and whatever the platform writes next): the first words of the notice, without the part that
 *  repeats the title ("Hoody CLI 1.0.2 is out: ..."); '' when hardly anything is left. What is left of a sentence begins with a capital;
 *  a whole one stays as it was written, since it may begin with a computer's name ("atlas stopped after ..."). */
function newWords(title: string, message: string): string {
  const first = noticeLead(message);
  const same = first.toLowerCase().startsWith(title.toLowerCase());
  const rest = same ? first.slice(title.length).replace(/^(?: (?:is|are) (?:out|here|ready|available|live)(?![\p{L}\p{N}]))?[\s:,.!–-]*/u, '') : first;
  const known = new Set(words(title));
  const sentence = rest.split(/(?<=[.!?])\s/u)[0] ?? '';
  if (new Set(words(sentence).filter((w) => !known.has(w))).size < 3) return '';
  return rest === first ? rest : rest.charAt(0).toUpperCase() + rest.slice(1);
}

function whatOf(n: Notice, message: string): string {
  if (n.from) return n.from.name;
  if (n.global) return newWords(n.title, n.message);
  if (n.title.startsWith('API token ')) return plainName(tokenNameOf(message) ?? '');
  const fits = (title: string | RegExp): boolean => (typeof title === 'string' ? title === n.title : title.test(n.title));
  const line = WHICH.find(([title]) => fits(title));
  if (line) return line.slice(1).flatMap((says) => (says as RegExp).exec(message)?.slice(1) ?? []).filter(Boolean).join(' · ');
  // A title the page knows and no line above reads: its sentence only says the title again ("Two-factor authentication is now active").
  return RULES.some((r) => fits(r.match)) ? '' : newWords(n.title, n.message);
}

/** The one this notice is about, in its own words and never cut: to compare with, not to show. */
export const subjectOf = (n: Notice): string => whatOf(n, noticePlainText(n.message).trim());

/** A link hides its whole text when an id stands in it, and the row is a link: each id is cut to its first and last four characters. Words
 *  that still hold one are left out, so the row's title stays. */
const shown = (text: string): string => {
  const cut = idsCut(text);
  return holdsId(cut) ? '' : cut;
};

/** `members`: every notice the row stands for, newest first (one, or a fold of feed.ts). */
export function rowDetail(members: readonly Notice[]): RowDetail {
  const said = members.map((n) => noticePlainText(n.message).trim());
  const each = [...new Set(members.map((n, i) => whatOf(n, said[i] ?? '')).filter(Boolean))];
  // The address is the platform's own line: never read from a program's words, nor from news.
  const places = new Set(members.map((n, i) => (n.from || n.global ? '' : (CAME_FROM.exec(said[i] ?? '')?.[1] ?? ''))));
  return {
    what: shown([...each.slice(0, MOST), ...(each.length > MOST ? ['…'] : [])].join(', ')),
    where: places.size === 1 ? ([...places][0] ?? '') : '',
  };
}
