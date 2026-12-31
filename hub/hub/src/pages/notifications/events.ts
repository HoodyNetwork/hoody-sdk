// What a notice is about, and where it leads (pure: no React, no I/O).
// A notice carries a title, a sentence, a `type` and a `severity`, and nothing that names its subject. This file reads
// what the platform writes today: each title it sends is listed once in RULES with its kind, whether it needs the
// person, and the Hub page that holds the thing. A title the table does not know falls back on the notice's `type`
// and `severity`, so a new notice still files somewhere sensible and never loses its words.
// The table is the page's one copy: events.test.ts pins every title the platform sends against it.
import type { Notice } from './data';

/** The kinds the feed shows and filters by. */
export type KindId = 'computers' | 'servers' | 'billing' | 'security' | 'support' | 'projects' | 'account' | 'news' | 'other';

export const KINDS: readonly KindId[] = ['computers', 'servers', 'billing', 'security', 'support', 'projects', 'account', 'news', 'other'];

/** Where a notice's action goes: a place in the Hub, or the notice's own link ('link', and 'link2' its second). */
export type ActionId =
  | 'computers'
  | 'projects'
  | 'servers'
  | 'viewStatus'
  | 'reservations'
  | 'subscriptions'
  | 'wallet'
  | 'funds'
  | 'notices'
  | 'keys'
  | 'revoke'
  | 'account'
  | 'sessions'
  | 'support'
  | 'link'
  | 'link2';

/** How loudly a notice speaks. 'needs': it waits for the person, so it sits in the first group with its level;
 *  'shown': it keeps its level beside the title but files by its time; 'quiet': no level at all. */
export type Level = 'needs' | 'shown' | 'quiet';

export interface NoticeEvent {
  kind: KindId;
  level: Level;
  /** A sign-in, key or account change the person should recognise as their own. */
  security: boolean;
  /** The one action of the row and the detail's accent button. */
  primary?: ActionId;
  /** A second, quieter action in the detail. */
  secondary?: ActionId;
  /** Several of these in a row say one thing ("5 API tokens created"): the feed may show them as one line. */
  folds: boolean;
}

interface Rule {
  /** The title as the platform writes it: whole, or a pattern for a title that holds a name. */
  match: string | RegExp;
  /** One title, two sentences: this rule is for the notices whose sentence reads so (it stands before the general one). */
  says?: RegExp;
  kind: KindId;
  /** Default 'quiet'. 'bySeverity': 'needs' when the platform marked it a warning or an error, else quiet. */
  level?: Level | 'bySeverity';
  security?: true;
  primary?: ActionId;
  secondary?: ActionId;
  folds?: true;
}

/** Every title the platform sends today, first match wins. */
export const RULES: readonly Rule[] = [
  // Computers and storage shares.
  { match: /^Computer '.*' is now running$/, kind: 'computers', primary: 'computers', folds: true },
  // No way to the logs from here: a notice does not name its computer in a form the Hub can open, and the Logs page
  // would show whichever computer is chosen in the shell.
  { match: 'Computer failed', kind: 'computers', level: 'needs', primary: 'computers' },
  { match: 'Computer no longer available', kind: 'computers', level: 'shown', primary: 'projects' },
  { match: 'Computers Expired', kind: 'computers', level: 'shown', primary: 'projects' },
  { match: 'Storage Share Expiring Soon', kind: 'computers', level: 'shown', primary: 'computers' },
  { match: 'Storage Share Expired', kind: 'computers' },
  // Support.
  { match: 'Support reply', kind: 'support', primary: 'support' },
  // Servers: orders, rentals, the free server.
  { match: 'Your server order is running late', kind: 'servers', level: 'shown', primary: 'reservations' },
  { match: 'Your server reservation was refunded', kind: 'servers', primary: 'wallet' },
  { match: 'Your server is ready', kind: 'servers', primary: 'servers' },
  { match: 'Server rental expiring soon', kind: 'servers', level: 'needs', primary: 'servers' },
  { match: 'Server hold period ending: data will be deleted', kind: 'servers', level: 'needs', primary: 'servers' },
  { match: 'Server in hold: action required', kind: 'servers', level: 'needs', primary: 'servers' },
  { match: 'Server rental confirmed', kind: 'servers', primary: 'servers' },
  { match: 'Server rental extended', kind: 'servers', primary: 'servers' },
  { match: 'Server assigned to your account', kind: 'servers', primary: 'servers' },
  { match: 'Your free server is ready', kind: 'servers', primary: 'servers' },
  { match: 'Free server assigned', kind: 'servers', primary: 'servers' },
  { match: 'Your Free plan check is open', kind: 'servers', primary: 'viewStatus' },
  { match: 'Your check is complete', kind: 'servers', primary: 'viewStatus' },
  { match: 'Check passed', kind: 'servers', primary: 'viewStatus' },
  { match: 'Our team is taking a look', kind: 'servers', primary: 'viewStatus' },
  { match: 'Claim your free server', kind: 'servers', primary: 'viewStatus' },
  { match: 'Complete the check for your free server', kind: 'servers', primary: 'viewStatus' },
  { match: 'Notice about one of your servers', kind: 'servers', level: 'needs', primary: 'notices' },
  { match: 'Notice about your email', kind: 'account', level: 'needs', primary: 'notices' },
  // Paid servers and the wallet.
  { match: /^Paid (sub)?server renewed$/, kind: 'billing', primary: 'subscriptions', folds: true },
  { match: 'Payment received', kind: 'billing', primary: 'wallet', folds: true },
  // The same title for two things: auto-renew is off on a wallet that could pay (turn it on: no money is asked for),
  // or the wallet cannot cover the renewal (add funds).
  { match: /: renewal needs attention$/, says: /^Auto-renew is off:/, kind: 'billing', level: 'needs', primary: 'subscriptions' },
  { match: /: renewal needs attention$/, kind: 'billing', level: 'needs', primary: 'funds', secondary: 'subscriptions' },
  { match: / renews soon$/, kind: 'billing', level: 'bySeverity', primary: 'subscriptions' },
  { match: / (stopped: renewal not paid|stopped: the paid .+ ended|ended: auto-renew was off)$/, kind: 'billing', level: 'needs', primary: 'subscriptions', secondary: 'wallet' },
  { match: / will be deleted /, kind: 'billing', level: 'needs', primary: 'subscriptions', secondary: 'wallet' },
  { match: / was permanently deleted$/, kind: 'billing' },
  // Keys and tokens.
  { match: 'API token created', kind: 'security', security: true, primary: 'keys', secondary: 'revoke', folds: true },
  { match: 'API token copied', kind: 'security', security: true, primary: 'keys', secondary: 'revoke', folds: true },
  { match: 'API token settings changed', kind: 'security', security: true, primary: 'keys', secondary: 'revoke', folds: true },
  { match: 'API token scope expanded', kind: 'security', security: true, primary: 'keys', secondary: 'revoke', folds: true },
  // Sign-in and account security.
  { match: 'Email change requested', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: 'Email address changed', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: 'Email change undone', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: 'Two-factor authentication removed', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: 'New sign-in method linked', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: 'Password changed', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: 'Two-factor authentication enabled', kind: 'security', security: true, primary: 'account' },
  { match: 'Two-factor authentication disabled', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: '2FA backup codes regenerated', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  { match: 'Token gate enabled', kind: 'security', security: true, primary: 'account' },
  { match: 'Token gate disabled', kind: 'security', security: true, primary: 'account', secondary: 'sessions' },
  // The account's standing.
  { match: 'Account banned', kind: 'account', level: 'shown', primary: 'support' },
  { match: 'Account reinstated', kind: 'account' },
  { match: 'Email verified', kind: 'account', security: true, primary: 'support' },
  // Projects.
  { match: 'Added to project', kind: 'projects', primary: 'projects' },
  { match: 'Project access updated', kind: 'projects', primary: 'projects' },
  { match: 'Removed from project', kind: 'projects' },
];

const matches = (r: Rule, title: string, message: string): boolean =>
  (typeof r.match === 'string' ? r.match === title : r.match.test(title)) && (r.says === undefined || r.says.test(message));
const marked = (n: Pick<Notice, 'severity'>): boolean => n.severity === 'WARNING' || n.severity === 'ERROR';

/** What a notice is about and where it leads (see the file header). */
export function eventOf(n: Pick<Notice, 'title' | 'type' | 'severity' | 'global' | 'link' | 'secondaryLink' | 'from'> & { message?: string }): NoticeEvent {
  const ev = baseEventOf(n);
  // The notice's own second link (only ever beside its own first, core notificationRow) is its quieter action.
  return n.link && n.secondaryLink ? { ...ev, secondary: 'link2' } : ev;
}

function baseEventOf(n: Pick<Notice, 'title' | 'type' | 'severity' | 'global' | 'link' | 'from'> & { message?: string }): NoticeEvent {
  // A program on a computer chose these words: they are never read as the platform's own ("Computer failed").
  if (n.from) return { kind: 'computers', level: 'quiet', security: false, primary: 'computers', folds: true };
  // News first: a notice written for every account is from Hoody, whatever its title says.
  const rule = n.global ? undefined : RULES.find((r) => matches(r, n.title, n.message ?? ''));
  if (rule) {
    const level: Level = rule.level === 'bySeverity' ? (marked(n) ? 'needs' : 'quiet') : (rule.level ?? 'quiet');
    return {
      kind: rule.kind,
      level,
      security: rule.security === true,
      // The notice's own link, when it carries one, is its action: never two ways to the same place.
      ...(n.link ? { primary: 'link' as const } : rule.primary ? { primary: rule.primary } : {}),
      ...(rule.secondary ? { secondary: rule.secondary } : {}),
      folds: rule.folds === true,
    };
  }
  const own = n.link ? { primary: 'link' as const } : {};
  // A notice written for every account is from Hoody. One the platform marked a warning or an error (an incident, a
  // planned stop) keeps its level beside its title; it files by its time, since nothing in it waits for this person.
  if (n.global) return { kind: 'news', level: marked(n) ? 'shown' : 'quiet', security: false, ...own, folds: false };
  // Unknown titles file by the notice's type. A plain announcement is from Hoody; one the platform marked a warning is
  // about the account.
  if (n.type === 'MAINTENANCE') return { kind: 'news', level: marked(n) ? 'shown' : 'quiet', security: false, ...own, folds: false };
  if (n.type === 'ANNOUNCEMENT' && !marked(n)) return { kind: 'news', level: 'quiet', security: false, ...own, folds: false };
  if (n.type === 'ANNOUNCEMENT') return { kind: 'account', level: 'shown', security: false, ...(n.link ? own : { primary: 'account' as const }), folds: false };
  if (n.type === 'STATUS_UPDATE') return { kind: 'computers', level: marked(n) ? 'needs' : 'quiet', security: false, ...(n.link ? own : { primary: 'computers' as const }), folds: false };
  if (n.type === 'BILLING') return { kind: 'billing', level: marked(n) ? 'needs' : 'quiet', security: false, ...(n.link ? own : { primary: 'subscriptions' as const }), folds: false };
  return { kind: 'other', level: marked(n) ? 'shown' : 'quiet', security: false, ...own, folds: false };
}

/** The Hub page an action opens (the id its link is asked by), or null for the notice's own links. */
export const ACTION_PAGE: Readonly<Record<ActionId, string | null>> = {
  computers: 'computers',
  projects: 'computers',
  servers: 'computers',
  viewStatus: 'home',
  reservations: 'billing',
  subscriptions: 'billing',
  wallet: 'billing',
  funds: 'billing',
  notices: 'notifications',
  keys: 'keys',
  revoke: 'keys',
  account: 'account',
  sessions: 'account',
  support: 'support',
  link: null,
  link2: null,
};

/** The token's name as a token notice writes it (`API token "ci-deploy" ...`, `... a new token "ci-deploy"`), or null.
 *  The newest name in the sentence: a copy notice names the new token last. */
export function tokenNameOf(message: string): string | null {
  const all = [...message.matchAll(/\btoken "([^"\n]{1,120})"/gi)];
  const last = all[all.length - 1]?.[1];
  return last === undefined || last.trim() === '' ? null : last;
}
