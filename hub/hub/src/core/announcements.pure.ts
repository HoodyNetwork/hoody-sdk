// announcements.pure.ts: the announcement bars' wire shape, read at the boundary (no React, no storage, no network).
//
// Contract:
//   - parseBars(v) reads `data.bars` of GET /notifications/summary: anything but an array (an older API sends none) is
//     no bars. Each item passes parseBar or is dropped on its own; an id that comes twice is dropped whole (two rows
//     that disagree about one announcement are unknown). The result is sorted (sortAnnouncements) and capped at
//     MAX_BARS.
//   - parseBar checks every field the shell reads: the id, the kind, the display, the text (bar_text, else the title:
//     one line of plain text, controls and direction overrides removed, at most TEXT_MAX code points), dismissible,
//     the auto-close values in the API's ranges, the revision and this account's views of it, the times. A
//     contradiction (a non-dismissible good news or notice, a non-dismissible bar that closes by itself) is unknown:
//     dropped. A link that fails safeAnnouncementLink is dropped and the bar stays, its words alone.
//   - Order (the API's): incident that cannot be closed, incident, maintenance that cannot be closed, maintenance, good
//     news, notice; then the newest start (starts_at, else created_at) first; then the id, descending.
//   - safeAnnouncementLink: a Hub path whose first segment is on ANNOUNCEMENT_HUB_PATHS (no `//`, `.` or `..` segment
//     raw or escaped, escaped `/`, backslash or control in the path; its query and its `#section` anchor kept), or an
//     https address on exactly one of the platform's web hosts, announcementWebHosts (no user, password or port).
//     Never a wildcard: other names under the platform's domains may be people's own computers and Bots. Outside those
//     hosts: a page of the public SDK repository (isAnnouncementSdkRepositoryLink), and nothing else on that host; and
//     Hoody's official pages on X, Telegram and GitHub (ANNOUNCEMENT_OFFICIAL_PAGES), each exactly as listed. The
//     whole link is printable ASCII, at most 512 characters (the API's rule: the Hub never opens what the API would
//     refuse). The API refuses any other link when the announcement is written; this is the Hub's own check of what it
//     is handed, and the only check of an address written inside a notice's text.
import { isoTime } from './shape';

export type BarKind = 'incident' | 'maintenance' | 'good_news' | 'notice';
export type BarDisplay = 'bar' | 'both';
export type AnnouncementLink = { readonly kind: 'hub'; readonly path: string } | { readonly kind: 'web'; readonly href: string };

export interface Announcement {
  readonly id: string;
  readonly kind: BarKind;
  /** 'both': the announcement is also in the inbox. */
  readonly display: BarDisplay;
  /** One line of plain text (bar_text, else the title). */
  readonly text: string;
  readonly dismissible: boolean;
  /** Visible seconds before it closes by itself (15..300), or null. */
  readonly autoCloseSeconds: number | null;
  /** Page loads it is shown on before it closes by itself (1..10), or null. */
  readonly autoCloseViews: number | null;
  readonly link: AnnouncementLink | null;
  /** The link's words (one line), or null for the shell's own ("Learn more"). Null whenever link is. */
  readonly linkLabel: string | null;
  /** The revision: an edit that shows it again to people who closed it raises it. */
  readonly rev: number;
  /** This account's views of this revision, as the API counted them. */
  readonly views: number;
  readonly startsAt: string | null;
  readonly expiresAt: string | null;
  readonly createdAt: string;
}

export const BAR_KINDS: readonly BarKind[] = ['incident', 'maintenance', 'good_news', 'notice'];
/** The API sends at most this many; the Hub keeps no more. */
export const MAX_BARS = 10;
/** The longest text the Hub draws, in code points (the API allows 200). */
export const TEXT_MAX = 300;
/** The longest link label, in code points (the API allows 40). */
export const LINK_LABEL_MAX = 60;
/** The longest link, in characters (the API's ANNOUNCEMENT_LINK_MAX). */
const LINK_MAX = 512;
const HUB_LINK_MAX = 200;

/** The Hub pages a link may open (its first path segment), as the API's announcement link rule lists them. */
export const ANNOUNCEMENT_HUB_PATHS: readonly string[] = Object.freeze([
  'home', 'computers', 'servers', 'plans', 'billing', 'notifications', 'support', 'account', 'guide', 'referrals', 'bots', 'ai', 'keys',
]);
/** The web hosts a link may open, exactly (never a name under them). */
export const ANNOUNCEMENT_WEB_HOSTS: readonly string[] = Object.freeze([
  'hoody.com', 'www.hoody.com', 'docs.hoody.com', 'status.hoody.com', 'blog.hoody.com', 'sdk.hoody.com',
]);

/** The public SDK repository: the one place outside the platform's own hosts a link may open (the API's rule). */
export const ANNOUNCEMENT_SDK_REPOSITORY_URL = 'https://github.com/HoodyNetwork/hoody-sdk';
/** The longest SDK repository link, as the API keeps it. */
const SDK_LINK_MAX = 512;

/**
 * Whether `url` is the public SDK repository or a page inside it (its releases, a file, a section anchor): the API's
 * own rule, kept in step with it. The address must start with the repository's exact address (so the owner and the
 * name keep their case), go on only with `/`, `?` or `#`, hold printable ASCII with no backslash, no empty, `.` or `..`
 * path segment, raw or escaped, and no escaped `/`; and what the browser would open must be the same host and the same
 * path as written. Nothing else on that host passes: another repository, a name that only starts the same, a user,
 * a password or a port.
 */
export function isAnnouncementSdkRepositoryLink(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > SDK_LINK_MAX) return false;
  if (!/^[\x21-\x7e]+$/.test(url) || url.includes('\\')) return false;
  if (!url.startsWith(ANNOUNCEMENT_SDK_REPOSITORY_URL)) return false;
  const rest = url.slice(ANNOUNCEMENT_SDK_REPOSITORY_URL.length);
  const next = rest.charAt(0);
  if (rest !== '' && next !== '/' && next !== '?' && next !== '#') return false;
  const path = rest.split(/[?#]/)[0] ?? '';
  if (path.includes('//')) return false;
  if (path.split('/').some((seg) => seg === '.' || seg === '..' || /%2e/i.test(seg) || /%2f/i.test(seg))) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.hostname !== 'github.com') return false;
  if (u.username !== '' || u.password !== '' || u.port !== '') return false;
  return u.pathname === `${new URL(ANNOUNCEMENT_SDK_REPOSITORY_URL).pathname}${path}`;
}

/** The sites with an official Hoody page a notice may link to. Their names are brand names: never translated. */
export type OfficialSite = 'X' | 'Telegram' | 'GitHub';
/** One official page: its exact address, and what may follow it (null: nothing). */
export interface OfficialPage {
  readonly site: OfficialSite;
  readonly base: string;
  readonly extra: RegExp | null;
}

/**
 * Hoody's official pages outside the platform, exactly as the API lists them (one case table is run through this file
 * and through the API's own rule, so the two stay in step). X: the account page only (a status address shows any
 * account's post under ours). Telegram: the public chat, or one of its posts (a post number stays inside that chat).
 * GitHub: the organisation page only (its SDK repository has its own rule above, and the two never overlap).
 */
export const ANNOUNCEMENT_OFFICIAL_PAGES: readonly OfficialPage[] = Object.freeze([
  Object.freeze({ site: 'X', base: 'https://x.com/Hoody_AI', extra: null }),
  Object.freeze({ site: 'Telegram', base: 'https://t.me/hoody', extra: /^\/[1-9][0-9]{0,9}$/ }),
  Object.freeze({ site: 'GitHub', base: 'https://github.com/HoodyNetwork', extra: null }),
]);

/**
 * The official site `url` is a page of, or null. The address is compared as written, before any parsing, case kept:
 * printable ASCII with no backslash, at most 512 characters, exactly a listed base or that base followed by its allowed
 * extra. So a trailing `/`, a query, a fragment, a port, a user, another case, `www.` or `mobile.`, `twitter.com`,
 * `telegram.me`, `t.me/s/...` and every other spelling are refused. Then the URL parser must read back the same: https,
 * the base's host, no user, password, port, query or fragment, and the path as written.
 */
export function officialPageSite(url: unknown): OfficialSite | null {
  if (typeof url !== 'string' || url.length === 0 || url.length > LINK_MAX) return null;
  if (!/^[\x21-\x7e]+$/.test(url) || url.includes('\\')) return null;
  const page = ANNOUNCEMENT_OFFICIAL_PAGES.find((p) => url === p.base || (p.extra !== null && url.startsWith(p.base) && p.extra.test(url.slice(p.base.length))));
  if (!page) return null;
  let u: URL;
  let b: URL;
  try {
    u = new URL(url);
    b = new URL(page.base);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.hostname !== b.hostname) return null;
  if (u.username !== '' || u.password !== '' || u.port !== '' || u.search !== '' || u.hash !== '') return null;
  return u.pathname === url.slice(`https://${b.hostname}`.length) ? page.site : null;
}

/** Whether `url` is one of Hoody's official pages (officialPageSite). */
export function isAnnouncementOfficialPageLink(url: unknown): url is string {
  return officialPageSite(url) !== null;
}

/** The platform this build is made for. Unless it is the production platform, it gets its home, docs and status hosts
 *  written relative to its name. */
const BUILD_PLATFORM_DOMAIN = 'hoody.com';

/**
 * The web hosts a link may open on a platform (the domain of the page's realm API, api.<platform>), as the API's
 * announcement link rule lists them: ANNOUNCEMENT_WEB_HOSTS, and on the second platform also its own home, docs and
 * status hosts. A first-match chain, production first, the second platform's hosts written relative to it: never a
 * list of platforms.
 */
export function announcementWebHosts(platform: string): readonly string[] {
  if (platform === 'hoody.com') return ANNOUNCEMENT_WEB_HOSTS;
  if (platform === BUILD_PLATFORM_DOMAIN) return Object.freeze([...ANNOUNCEMENT_WEB_HOSTS, platform, 'docs.' + platform, 'status.' + platform]);
  return ANNOUNCEMENT_WEB_HOSTS;
}

// C0 and C1 controls, zero-width and direction marks, embeddings, overrides and isolates, the byte order mark.
const UNSEEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const codePoints = (s: string): number => [...s].length;

/** One line of plain text, or null when nothing is left or it is longer than max code points. */
export const oneLineText = (v: unknown, max: number): string | null => oneLine(v, max);
function oneLine(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(UNSEEN, ' ').replace(/\s+/g, ' ').trim();
  return t && codePoints(t) <= max ? t : null;
}

/** null, or a whole number in [lo, hi]; undefined when it is neither (malformed). */
function rangeOrNull(v: unknown, lo: number, hi: number): number | null | undefined {
  if (v === null || v === undefined) return null;
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined;
}

/** null, or an API date-time; undefined when it is neither. */
function timeOrNull(v: unknown): string | null | undefined {
  if (v === null || v === undefined) return null;
  return isoTime(v) !== undefined ? (v as string) : undefined;
}

/** A link the bar may draw, or null (see the contract). */
export function safeAnnouncementLink(url: unknown, hosts: readonly string[] = ANNOUNCEMENT_WEB_HOSTS): AnnouncementLink | null {
  if (typeof url !== 'string' || url.length === 0 || url.length > LINK_MAX) return null;
  // Printable ASCII only, no backslash (the API's rule): no space, control, invisible or look-alike character.
  if (!/^[\x21-\x7e]+$/.test(url) || url.includes('\\')) return null;
  if (url.charAt(0) === '/') {
    // No `//` anywhere in a Hub path, its query and anchor included (the API refuses it there too).
    if (url.includes('//') || url.length > HUB_LINK_MAX) return null;
    let u: URL;
    try {
      u = new URL(url, 'https://hub.invalid');
    } catch {
      return null;
    }
    if (u.origin !== 'https://hub.invalid') return null;
    // The path as sent (before its query and its section anchor): no dot segments, raw or escaped, so the address
    // opened is the address checked. A '#section' after it is kept: the Hub's pages open at their section anchors.
    const raw = url.split(/[?#]/)[0] ?? '';
    if (raw.split('/').some((seg) => seg === '.' || seg === '..' || /%2e/i.test(seg) || /%2f/i.test(seg))) return null;
    const first = raw.slice(1).split('/')[0] ?? '';
    if (!ANNOUNCEMENT_HUB_PATHS.includes(first)) return null;
    return Object.freeze({ kind: 'hub', path: raw + u.search + u.hash });
  }
  // Written `https://` and then the host, as the API wants it: the parser also reads `https:/host` and `https:host`.
  if (!/^https:\/\/[A-Za-z0-9]/i.test(url)) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username !== '' || u.password !== '' || u.port !== '') return null;
  if (!hosts.includes(u.hostname) && !isAnnouncementSdkRepositoryLink(url) && !isAnnouncementOfficialPageLink(url)) return null;
  return Object.freeze({ kind: 'web', href: u.href });
}

/** One bar as the shell draws it, or null when anything it reads does not check (see the contract). */
export function parseBar(w: unknown, hosts: readonly string[] = ANNOUNCEMENT_WEB_HOSTS): Announcement | null {
  if (!isObj(w)) return null;
  const id = w.id;
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  const kind = w.bar_kind;
  if (typeof kind !== 'string' || !(BAR_KINDS as readonly string[]).includes(kind)) return null;
  const display = w.display;
  if (display !== 'bar' && display !== 'both') return null;
  // bar_text when it has words, else the title; neither is no bar.
  const text = (w.bar_text === null || w.bar_text === undefined ? null : oneLine(w.bar_text, TEXT_MAX)) ?? oneLine(w.title, TEXT_MAX);
  if (text === null) return null;
  if (typeof w.dismissible !== 'boolean') return null;
  const seconds = rangeOrNull(w.auto_close_after_seconds, 15, 300);
  const views = rangeOrNull(w.auto_close_after_views, 1, 10);
  if (seconds === undefined || views === undefined) return null;
  // A bar nobody may close is only ever an incident or maintenance, and never closes by itself.
  if (!w.dismissible && (kind === 'good_news' || kind === 'notice' || seconds !== null || views !== null)) return null;
  const rev = w.bar_rev;
  if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 1) return null;
  const seen = w.bar_views === undefined ? 0 : w.bar_views;
  if (typeof seen !== 'number' || !Number.isSafeInteger(seen) || seen < 0) return null;
  const startsAt = timeOrNull(w.starts_at);
  const expiresAt = timeOrNull(w.expires_at);
  if (startsAt === undefined || expiresAt === undefined || isoTime(w.created_at) === undefined) return null;
  const link = safeAnnouncementLink(w.link_url, hosts);
  const label = link ? oneLine(w.link_label, LINK_LABEL_MAX) : null;
  return Object.freeze({
    id,
    kind: kind as BarKind,
    display,
    text,
    dismissible: w.dismissible,
    autoCloseSeconds: seconds,
    autoCloseViews: views,
    link,
    linkLabel: label,
    rev,
    views: seen,
    startsAt,
    expiresAt,
    createdAt: w.created_at as string,
  });
}

/** Where a bar stands in the stack: lower first. */
export function barRank(a: Pick<Announcement, 'kind' | 'dismissible'>): number {
  switch (a.kind) {
    case 'incident':
      return a.dismissible ? 1 : 0;
    case 'maintenance':
      return a.dismissible ? 3 : 2;
    case 'good_news':
      return 4;
    default:
      return 5;
  }
}

const startOf = (a: Announcement): number => isoTime(a.startsAt ?? a.createdAt) ?? 0;

/** The stack's order (see the contract); a new array. */
export function sortAnnouncements(list: readonly Announcement[]): Announcement[] {
  return [...list].sort((x, y) => barRank(x) - barRank(y) || startOf(y) - startOf(x) || (x.id < y.id ? 1 : x.id > y.id ? -1 : 0));
}

/** Whether a bar is inside its window at `now` (ms): started (or no start) and not yet ended (or no end). */
export function liveAt(a: Pick<Announcement, 'startsAt' | 'expiresAt'>, now: number): boolean {
  const s = a.startsAt === null ? undefined : isoTime(a.startsAt);
  const e = a.expiresAt === null ? undefined : isoTime(a.expiresAt);
  return (s === undefined || s <= now) && (e === undefined || e > now);
}

/** `data.bars` of the summary as the shell draws it (see the contract). */
export function parseBars(v: unknown, hosts: readonly string[] = ANNOUNCEMENT_WEB_HOSTS): readonly Announcement[] {
  if (!Array.isArray(v)) return Object.freeze([]);
  const parsed = v.map((w) => parseBar(w, hosts));
  const count = new Map<string, number>();
  for (const w of v) if (isObj(w) && typeof w.id === 'string') count.set(w.id, (count.get(w.id) ?? 0) + 1);
  const ok = parsed.filter((a): a is Announcement => a !== null && count.get(a.id) === 1);
  return Object.freeze(sortAnnouncements(ok).slice(0, MAX_BARS));
}

/** A parsed bar back in the summary's wire shape (the summary cache other tabs read). parseBar(barWire(a)) equals a. */
export function barWire(a: Announcement): Record<string, unknown> {
  return {
    id: a.id,
    bar_kind: a.kind,
    display: a.display,
    title: a.text,
    bar_text: a.text,
    dismissible: a.dismissible,
    auto_close_after_seconds: a.autoCloseSeconds,
    auto_close_after_views: a.autoCloseViews,
    link_url: a.link ? (a.link.kind === 'hub' ? a.link.path : a.link.href) : null,
    link_label: a.linkLabel,
    bar_rev: a.rev,
    bar_views: a.views,
    starts_at: a.startsAt,
    expires_at: a.expiresAt,
    created_at: a.createdAt,
  };
}
