// Fake-API states of the notifications page for hub:dev, hub:shots, tests and specs: core-format rules over
// the page's routes (data.ts). The fake server remembers acknowledgements within one boot (an acknowledged
// notice moves to the Archive), as the real one does. Each state also carries the fixture browser ("browser",
// read by fixtureSource) for Get notified, and the abuse notices about the account's servers (the Notices view): every
// state answers them as `notices` (a normal list), and the notices-* states change only them.
import { answers, versionRoute, botsListRoute, defineFixtures, fixtureBars, fixtureSession, fixtureWorld, manyNames, notificationSummaryRoute, reply, type FixtureRule } from '@core';
import { abuseRoutes } from './abuse';
import { computerNoticeRoutes } from './computerNotices';
import { routes, type BrowserOverride, type Notice, type NoticeType, type Severity } from './data';

const NOW = Date.UTC(2026, 9, 23, 3, 0);
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

interface Template {
  title: (name: string) => string;
  message: (name: string, server: string) => string;
  severity: Severity;
  type?: NoticeType;
}

// Notices are built from the fixture world: its computers and servers, then generated names for the long tail.
const TEMPLATES: readonly Template[] = [
  {
    title: (n) => `Computer ${n} stopped`,
    message: (n) => `${n} stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.`,
    severity: 'ERROR',
    type: 'STATUS_UPDATE',
  },
  {
    title: (n) => `Payment received for ${n}`,
    message: (n) => `Your payment for ${n} was received. Your wallet balance is now $34.50.`,
    severity: 'SUCCESS',
    type: 'BILLING',
  },
  {
    title: (n) => `Server ${n} rental ends in 3 days`,
    message: (n) => `Your rental of ${n} ends on Oct 26. Extend it from Market to keep your computers running.`,
    severity: 'WARNING',
    type: 'BILLING',
  },
  {
    title: (n) => `Computer ${n} is running`,
    message: (n) => `${n} finished being created and is running.`,
    severity: 'SUCCESS',
    type: 'STATUS_UPDATE',
  },
  {
    title: (n) => `Planned maintenance for ${n}`,
    message: (n) => `The server for ${n} restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.`,
    severity: 'INFO',
    type: 'MAINTENANCE',
  },
  {
    title: (n) => `Renewal coming up for ${n}`,
    message: (n) => `Your paid server for ${n} renews in 5 days for $12.00.`,
    severity: 'INFO',
    type: 'BILLING',
  },
  {
    title: (n) => `Storage share ${n} expires tomorrow`,
    message: (n) => `The share "${n}" expires tomorrow.`,
    severity: 'WARNING',
    type: 'STATUS_UPDATE',
  },
  {
    title: (n) => `Hoody news: ${n}`,
    // The one announcement carries both formatting marks (bold, a bare https link): the inbox renders them, the list does not.
    message: () => 'Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.',
    severity: 'INFO',
  },
];

const SERVERS = fixtureWorld.servers.map((v) => v.name);
const NAMES = [...fixtureWorld.computers.map((c) => c.name), ...manyNames(80, 7)];

function make(n: number, offset: number, read: boolean): Notice[] {
  // Wire-shaped below (wire()); Notice here is the row the page shows.
  return Array.from({ length: n }, (_, i) => {
    const k = i + offset;
    const t = TEMPLATES[k % TEMPLATES.length] as Template;
    const name = NAMES[k] as string;
    return {
      id: `${(0x4e0000 + k).toString(16).padStart(6, '0')}${'0'.repeat(18)}`,
      title: t.title(name),
      message: t.message(name, SERVERS[k % SERVERS.length] as string),
      severity: t.severity,
      type: t.type,
      at: ago(4 + k * 53),
      read,
    };
  });
}

const unread = make(26, 0, false);
const archive = make(40, 30, true);

// ---- the feed: notices as the platform words them today (state `feed`) ----
// Their titles are the platform's own (events.ts lists them), so each one shows its kind, its level only where that
// matters, and where it leads; the three token notices fold into one row. Times are relative to the moment the
// fixtures load (the frozen clock in golden frames), so "Today" and "Earlier this week" hold whenever they are drawn.
const FEED_NOW = Date.now();
/** The oldest of the rows meant for "Today", in minutes. */
const TODAY_SPAN = 100;
// Loaded in the first minutes of a day, the "Today" rows keep their order and move closer to now, so they are still
// today's.
const todayScale = Math.min(1, (FEED_NOW - new Date(FEED_NOW).setHours(0, 0, 0, 0)) / ((TODAY_SPAN + 1) * 60_000));
const feedAgo = (min: number) => new Date(FEED_NOW - (min <= TODAY_SPAN ? min * todayScale : min) * 60_000).toISOString();
const DAY = 24 * 60;
/** What a row carries on the wire beyond the fields every notice has (a notice for everyone, the notice's own link). */
const wireExtra = new Map<string, Record<string, unknown>>();
const FAILED = fixtureWorld.computers.find((c) => c.status === 'failed') ?? fixtureWorld.computers[0];
const STARTED = fixtureWorld.computers.find((c) => c.status === 'creating') ?? fixtureWorld.computers[0];
const projectOf = (id: string | undefined) => fixtureWorld.projects.find((p) => p.id === id)?.name ?? fixtureWorld.projects[0]?.name ?? '';

interface FeedSeed {
  title: string;
  message: string;
  severity: Severity;
  type: NoticeType;
  /** Minutes before FEED_NOW. */
  min: number;
  extra?: Record<string, unknown>;
}
function feedRows(seeds: readonly FeedSeed[], offset: number, read: boolean): Notice[] {
  return seeds.map((x, i) => {
    const id = `${(0x5e0000 + offset + i).toString(16).padStart(6, '0')}${'0'.repeat(18)}`;
    if (x.extra) wireExtra.set(id, x.extra);
    return { id, title: x.title, message: x.message, severity: x.severity, type: x.type, at: feedAgo(x.min), read };
  });
}
/** The names of the three key notices, newest first. */
export const KEY_NAMES = ['ci-deploy', 'home-server', 'old-backup-script'] as const;
/** How the platform ends a notice about a key, a sign-in or the account: where the request came from. */
const FROM = ' Request came from 192.0.2.x.';
const tokenCreated = (alias: string, min: number): FeedSeed => ({
  title: 'API token created',
  message: `A new API token "${alias}" was created on your account. If you didn't make this change, revoke it right away under Keys and tokens in the Hub.${FROM}`,
  severity: 'INFO',
  type: 'ANNOUNCEMENT',
  min,
});
const NEWS_MESSAGE = [
  'Hoody SDK and CLI 1.0.2 is out: the TypeScript SDK, the **hoody** command and the Hub in one package.',
  '',
  '- The SDK for TypeScript and JavaScript.',
  '- The **hoody** command for your terminal.',
  '- The Hub, opened from your terminal.',
  '',
  'Update with your package manager, then read what changed.',
].join('\n');
const feedUnread = feedRows(
  [
    { title: 'Computer failed', message: `${FAILED?.name} on ${FAILED?.server_name} entered FAILED state (host reported error). Try restarting it from Computers in the Hub.`, severity: 'ERROR', type: 'STATUS_UPDATE', min: 14 },
    // The platform's own words; the open notice itself stands under Server notices.
    { title: 'Notice about one of your servers', message: 'You received a notice about one of your servers. Open Notifications in your Hub to read it and reply.', severity: 'WARNING', type: 'ANNOUNCEMENT', min: 95 },
    {
      title: 'Hoody SDK and CLI 1.0.2',
      message: NEWS_MESSAGE,
      severity: 'INFO',
      type: 'ANNOUNCEMENT',
      min: 22,
      extra: { is_global: true, display: 'inbox', link_url: 'https://github.com/HoodyNetwork/hoody-sdk/releases', link_label: 'Release notes' },
    },
    ...KEY_NAMES.map((name, i) => tokenCreated(name, 26 + i * 2)),
    { title: 'Two-factor authentication enabled', message: 'Two-factor authentication is now active on your account.', severity: 'SUCCESS', type: 'ANNOUNCEMENT', min: 41 },
    {
      title: 'Payment received',
      message: 'Your payment of $50.00 was added to your wallet. Your balance is now $84.50.',
      severity: 'SUCCESS',
      type: 'BILLING',
      min: 1 * DAY + 180,
      extra: { link_url: '/billing?view=wallet', link_label: 'Open wallet' },
    },
    { title: 'Support reply', message: 'You have a new reply in a support ticket. Sign in to read it.', severity: 'INFO', type: 'STATUS_UPDATE', min: 2 * DAY },
    { title: 'Paid server renewed', message: `Your paid server on ${fixtureWorld.servers[0]?.name} was renewed for 1 month. $12.00 was charged to your wallet.`, severity: 'SUCCESS', type: 'BILLING', min: 3 * DAY },
    {
      title: `Computer '${STARTED?.name}' is now running`,
      message: `Your computer '${STARTED?.name}' in project '${projectOf(STARTED?.project_id)}' has successfully started and is now running.`,
      severity: 'SUCCESS',
      type: 'STATUS_UPDATE',
      min: 4 * DAY,
    },
    { title: 'Added to project', message: `You've been added to project "${fixtureWorld.projects[1]?.name}" with editor access.`, severity: 'INFO', type: 'ANNOUNCEMENT', min: 12 * DAY },
  ],
  0,
  false,
);
/** The feed state's notices by what they show (shots.ts and tests address them). */
export const FEED = {
  failed: feedUnread[0]?.id ?? '',
  news: feedUnread[2]?.id ?? '',
  token: feedUnread[3]?.id ?? '',
} as const;
// What the platform tells every account while something is wrong: marked an error, news all the same. Its sentence
// holds one address the Hub may open and one it may not.
const incidentUnread = feedRows(
  [
    {
      title: 'Network incident in Frankfurt',
      message: 'Computers on fra-7 may be unreachable. We are working on it.\n\nFollow it on https://status.hoody.com/incidents (unverified address: https://status.hoody.com.example.org/incidents).',
      severity: 'ERROR',
      type: 'STATUS_UPDATE',
      min: 12,
      extra: { is_global: true, display: 'both' },
    },
  ],
  0x200,
  false,
);
const needsUnread = feedRows(
  [
    { title: 'Computer atlas stopped', message: 'atlas stopped after running out of memory.', severity: 'ERROR', type: 'STATUS_UPDATE', min: 9 },
    { title: 'Computer borealis stopped', message: 'borealis stopped after running out of memory.', severity: 'ERROR', type: 'STATUS_UPDATE', min: 30 },
  ],
  0x280,
  false,
);
export const INCIDENT = incidentUnread[0]?.id ?? '';
// A notice whose sentence holds an address on the same site as the notice's own link, to another page of it: the two
// controls that open them must not share a name.
const twoLinksUnread = feedRows(
  [
    {
      title: 'Notification settings moved',
      message: 'Choose what reaches you on https://hoody.com/notifications.',
      severity: 'INFO',
      type: 'ANNOUNCEMENT',
      min: 5,
      extra: { is_global: true, display: 'inbox', link_url: 'https://hoody.com/support' },
    },
  ],
  0x300,
  false,
);
export const TWO_LINKS = twoLinksUnread[0]?.id ?? '';
// Hoody's campaign notices (state `campaign`): a picture with its dark variant and two official links (X, then
// Telegram); a picture with no dark variant and a link with no words of its own (named "Hoody on GitHub"); a picture
// that never loads (its words show); and news with no picture (the drawn banner, as before). The picture ids pick the
// fixture drawings (core noticeImage.ts: `dd` the dark one, `ee` none that loads, any other the light one).
const pictureId = (lead: string) => lead + '0'.repeat(64 - lead.length);
export const CAMPAIGN_PICTURES = { light: pictureId('a1'), dark: pictureId('dd1'), other: pictureId('a2'), broken: pictureId('ee1') } as const;
const CAMPAIGN_ALT = 'Hoody is on X: follow @Hoody_AI for new releases and server stock';
const campaignUnread = feedRows(
  [
    {
      title: 'Hoody is on X',
      message: [
        'Follow **@Hoody_AI** for new releases, fresh server stock and soft-launch deals: https://x.com/Hoody_AI.',
        '',
        'Prefer chat? Our Telegram has the same news (https://t.me/hoody).',
      ].join('\n'),
      severity: 'INFO',
      type: 'ANNOUNCEMENT',
      min: 6,
      extra: {
        is_global: true,
        display: 'both',
        link_url: 'https://x.com/Hoody_AI',
        link_label: 'Follow @Hoody_AI',
        secondary_link_url: 'https://t.me/hoody',
        secondary_link_label: 'Join us on Telegram',
        image: { id: CAMPAIGN_PICTURES.light, dark_id: CAMPAIGN_PICTURES.dark, alt: CAMPAIGN_ALT, width: 1500, height: 500 },
      },
    },
    {
      title: 'The Hoody SDK is open source',
      message: 'The SDK, the **hoody** command and the Hub are open source. Read the code, open an issue or follow what we build next.',
      severity: 'INFO',
      type: 'ANNOUNCEMENT',
      min: 30,
      extra: {
        is_global: true,
        display: 'inbox',
        link_url: 'https://github.com/HoodyNetwork',
        image: { id: CAMPAIGN_PICTURES.other, dark_id: null, alt: 'The Hoody SDK, CLI and Hub on GitHub', width: 1500, height: 500 },
      },
    },
    {
      title: 'Server stock update on Telegram',
      message: 'New servers in Frankfurt and Amsterdam this week. The full list is in our announcement: https://t.me/hoody/5',
      severity: 'INFO',
      type: 'ANNOUNCEMENT',
      min: 50,
      extra: {
        is_global: true,
        display: 'inbox',
        link_url: 'https://t.me/hoody/5',
        image: { id: CAMPAIGN_PICTURES.broken, dark_id: null, alt: 'A map of the new server locations', width: 1200, height: 600 },
      },
    },
    {
      title: 'Hoody SDK and CLI 1.0.2',
      message: NEWS_MESSAGE,
      severity: 'INFO',
      type: 'ANNOUNCEMENT',
      min: 70,
      extra: { is_global: true, display: 'inbox', link_url: 'https://github.com/HoodyNetwork/hoody-sdk/releases', link_label: 'Release notes' },
    },
  ],
  0x400,
  false,
);
/** The campaign notice is also a good-news bar ("both"): the bar keeps one link and never a picture. */
const CAMPAIGN_BAR = {
  id: campaignUnread[0]?.id ?? '',
  bar_kind: 'good_news',
  display: 'both',
  title: 'Hoody is on X',
  bar_text: 'Hoody is on X: follow @Hoody_AI for new releases and server stock.',
  dismissible: true,
  auto_close_after_seconds: null,
  auto_close_after_views: null,
  link_url: 'https://x.com/Hoody_AI',
  link_label: 'Follow @Hoody_AI',
  bar_rev: 1,
  bar_views: 0,
  starts_at: null,
  expires_at: null,
  created_at: campaignUnread[0]?.at ?? '',
};
/** The campaign state's notices by what they show (shots.ts and tests address them). */
export const CAMPAIGN = {
  both: campaignUnread[0]?.id ?? '',
  noDark: campaignUnread[1]?.id ?? '',
  broken: campaignUnread[2]?.id ?? '',
  plain: campaignUnread[3]?.id ?? '',
} as const;
const feedArchive = feedRows(
  [
    { title: 'Support reply', message: 'You have a new reply in a support ticket. Sign in to read it.', severity: 'INFO', type: 'STATUS_UPDATE', min: 20 * DAY },
    // News whose link has no words of its own: the Hub names it by where it goes.
    {
      title: 'Hoody SDK and CLI 1.0.1',
      message: 'Hoody SDK and CLI 1.0.1 is out. It starts faster and fixes the sign-in from a terminal.',
      severity: 'INFO',
      type: 'ANNOUNCEMENT',
      min: 24 * DAY,
      extra: { is_global: true, display: 'inbox', link_url: 'https://github.com/HoodyNetwork/hoody-sdk' },
    },
    { title: 'Password changed', message: `Your account password was just changed. If you didn't make this change, sign in and revoke active sessions immediately.${FROM}`, severity: 'WARNING', type: 'ANNOUNCEMENT', min: 26 * DAY },
    { title: 'Computer failed', message: `${FAILED?.name} on ${FAILED?.server_name} entered FAILED state (host reported error). Try restarting it from Computers in the Hub.`, severity: 'ERROR', type: 'STATUS_UPDATE', min: 31 * DAY },
  ],
  40,
  true,
);

// ---- what an Inbox can hold, for looking at it: one notice, sixty, long names, everything read, several that wait ----
const security = (title: string, message: string, min: number, severity: Severity = 'WARNING', from = FROM): FeedSeed => ({ title, message: message + from, severity, type: 'ANNOUNCEMENT', min });
const paid = (usd: string, left: string, min: number): FeedSeed => ({ title: 'Payment received', message: `Your payment of ${usd} was added to your wallet. Your balance is now ${left}.`, severity: 'SUCCESS', type: 'BILLING', min });
const renewed = (server: string, usd: string, min: number): FeedSeed => ({ title: 'Paid server renewed', message: `Your paid server on ${server} was renewed for 1 month. ${usd} was charged to your wallet.`, severity: 'SUCCESS', type: 'BILLING', min });
const runs = (name: string, project: string, min: number): FeedSeed => ({ title: `Computer '${name}' is now running`, message: `Your computer '${name}' in project '${project}' has successfully started and is now running.`, severity: 'SUCCESS', type: 'STATUS_UPDATE', min });
const failed = (name: string, server: string, min: number): FeedSeed => ({ title: 'Computer failed', message: `${name} on ${server} entered FAILED state (host reported error). Try restarting it from Computers in the Hub.`, severity: 'ERROR', type: 'STATUS_UPDATE', min });
const joined = (project: string, role: string, min: number): FeedSeed => ({ title: 'Added to project', message: `You've been added to project "${project}" with ${role} access.`, severity: 'INFO', type: 'ANNOUNCEMENT', min });
const answered = (min: number): FeedSeed => ({ title: 'Support reply', message: 'You have a new reply in a support ticket. Sign in to read it.', severity: 'INFO', type: 'STATUS_UPDATE', min });

const oneUnread = feedRows([tokenCreated('deploy-from-ci', 18)], 0x500, false);

/** Sixty of every kind over two months: half of them unread, days of one notice and days of many. */
const SIXTY_NAMES = manyNames(60, 11);
const sixty = (i: number): FeedSeed => {
  const name = SIXTY_NAMES[i] as string, server = SERVERS[i % SERVERS.length] as string;
  const min = i < 7 ? 6 + i * 13 : i < 22 ? 1 * DAY + i * 290 : 8 * DAY + i * 1210;
  const kinds: readonly FeedSeed[] = [
    tokenCreated(name, min),
    runs(name, 'Night build', min),
    paid(`$${20 + i}.00`, `$${84 + i}.50`, min),
    { title: 'API token settings changed', message: `The settings of API token "${name}" were changed: it now expires on 3 Mar 2027.${FROM}`, severity: 'INFO', type: 'ANNOUNCEMENT', min },
    renewed(server, '$12.00', min),
    joined(`Team ${name}`, 'viewer', min),
    answered(min),
    security('New sign-in method linked', "A Google login was just linked to your account. If you didn't link this, contact Support.", min),
    runs(`${name}-worker`, 'Model training', min),
    tokenCreated(`${name}-read-only`, min),
  ];
  return kinds[i % kinds.length] as FeedSeed;
};
const sixtyUnread = feedRows(Array.from({ length: 30 }, (_, i) => sixty(i)), 0x540, false);
const sixtyArchive = feedRows(Array.from({ length: 30 }, (_, i) => sixty(i + 30)), 0x580, true);

const LONG = 'nightly-integration-runner-for-the-very-long-branch-name-release-2027-01-hotfix';
const longUnread = feedRows(
  [
    failed(LONG, 'Bright Lynx of the North Atlantic Ridge', 7),
    tokenCreated(`hoody-agent realm 4f9d2c7ab1e0 supervisor 77c1e0ab42d9 ${LONG}`, 12),
    runs(`${LONG}-2`, 'Research and development of long project names, second half', 25),
    security('Email change requested', "A change of your account's email address to a-very-long-address-nobody-types-by-hand@department.research.example.com was requested. It takes effect only once it is confirmed.", 44, 'WARNING', ' Request came from 2001:0db8:1c1b:77e0::/64.'),
    renewed('Bright Lynx of the North Atlantic Ridge, second rack', '$1,284.00', 1 * DAY + 200),
    joined('Research and development of long project names, second half', 'administrator', 2 * DAY),
    { title: 'The Hub now shows every notice in one list with a reading pane beside it, and the same signs as the bell', message: 'Every notice stands in one list now. The one you choose is read beside it.', severity: 'INFO', type: 'ANNOUNCEMENT', min: 3 * DAY, extra: { is_global: true, display: 'inbox' } },
  ],
  0x5c0,
  false,
);

const allRead = feedRows(
  [
    tokenCreated('deploy-from-ci', 35),
    paid('$50.00', '$84.50', 80),
    { title: 'Two-factor authentication enabled', message: 'Two-factor authentication is now active on your account.', severity: 'SUCCESS', type: 'ANNOUNCEMENT', min: 1 * DAY + 90 },
    runs('atlas', 'Night build', 2 * DAY),
    renewed(SERVERS[0] as string, '$12.00', 3 * DAY),
    { title: 'Hoody SDK and CLI 1.0.2', message: NEWS_MESSAGE, severity: 'INFO', type: 'ANNOUNCEMENT', min: 5 * DAY, extra: { is_global: true, display: 'inbox', link_url: 'https://github.com/HoodyNetwork/hoody-sdk/releases', link_label: 'Release notes' } },
    answered(9 * DAY),
    security('Password changed', "Your account password was just changed. If you didn't make this change, sign in and revoke active sessions immediately.", 14 * DAY),
    failed('borealis', SERVERS[1] as string, 20 * DAY),
    joined('Night build', 'editor', 26 * DAY),
  ],
  0x600,
  true,
);

const waitUnread = feedRows(
  [
    { title: 'Paid subserver "Plus": renewal needs attention', message: 'Your paid subserver "Plus" (Bright Lynx) renews on 3 Jan 2027, 10:00 UTC, and your wallet does not cover the $12.00 renewal. Add funds to keep it.', severity: 'WARNING', type: 'BILLING', min: 11 },
    failed('atlas', SERVERS[0] as string, 32),
    { title: 'Notice about one of your servers', message: 'You received a notice about one of your servers. Open Notifications in your Hub to read it and reply.', severity: 'WARNING', type: 'ANNOUNCEMENT', min: 64 },
    { title: 'Server rental expiring soon', message: `Your rental of ${SERVERS[1]} ends on 4 Jan 2027, 09:00 UTC. Extend it to keep your computers running.`, severity: 'WARNING', type: 'BILLING', min: 1 * DAY + 60 },
    { title: 'Server hold period ending: data will be deleted', message: `The hold period on ${SERVERS[2] ?? SERVERS[0]} ends on 2 Jan 2027, 09:00 UTC. After that its computers and their files are deleted.`, severity: 'ERROR', type: 'BILLING', min: 1 * DAY + 400 },
    tokenCreated('deploy-from-ci', 21),
    tokenCreated('grafana-read-only', 23),
    paid('$50.00', '$84.50', 90),
    runs('borealis', 'Night build', 2 * DAY),
    answered(3 * DAY),
  ],
  0x640,
  false,
);
/** The notices of these states by what they show (shots.ts addresses them). */
export const HOLDS = { one: oneUnread[0]?.id ?? '', long: longUnread[1]?.id ?? '', waits: waitUnread[5]?.id ?? '' } as const;

// The fake server's memory of acknowledgements for this session (tests reset it with resetFixtureServer).
const acked = new Set<string>();
/** Every mark-read the fixture server answered done, in order (tests count re-sends). */
const ackSends: string[] = [];
/** Tests only: the ids of the mark-reads answered done since the last reset. */
export const doneAckSends = (): readonly string[] => ackSends;
/** How many marks the lost states received (each one a send the page made). */
let lostSends = 0;
export const lostAckSends = (): number => lostSends;
let allAcked = false;
let listDown = false;
/** 'ack-first-pending': the first mark-read may have gone through, later ones are done. */
let firstAckSeen = false;
/** Test seam: the list (every read-back) answers 500 while down. */
export function setListDown(v: boolean): void {
  listDown = v;
}
/** While held, every list read waits (a read-back in flight); holdList() returns the release. */
let listHold: Promise<void> | null = null;
/** Test seam: hold every list read until the returned function is called. */
export function holdList(): () => void {
  let release = () => {};
  listHold = new Promise((r) => (release = r));
  return () => {
    listHold = null;
    release();
  };
}
/** Each fixture boot starts from the server's first state: no acknowledgement, and the notices with no reply received
 *  (a reply one boot stored showed as an earlier message in the next: the reply shot's wider frame had it twice). */
export function resetFixtureServer(): void {
  resetAbuseFixtures();
  listDown = false;
  listHold = null;
  firstAckSeen = false;
  ackSends.length = 0;
  lostSends = 0;
  acked.clear();
  allAcked = false;
}

const wire = (n: Notice, read = n.read) => ({ id: n.id, title: n.title, message: n.message, severity: n.severity, type: n.type, created_at: n.at, is_read: read, ...wireExtra.get(n.id) });
const isAcked = (n: Notice) => allAcked || acked.has(n.id);

/** The list route over these boxes; `total` overrides the unread count (capped); `bars` are the summary's live
 *  announcement bars. Without them the summary carries the bars the address asks for (`?announce=`, core's
 *  fixtureBars; none without it): this page's rules answer the summary before core's own in the whole-Hub run, so
 *  the shell's announcement states draw on every page. */
function list(u: readonly Notice[], a: readonly Notice[], total?: number, given: readonly Record<string, unknown>[] = []): FixtureRule[] {
  const unreadNow = () => u.filter((n) => !isAcked(n));
  const unreadCount = () => (total !== undefined ? total - (u.length - unreadNow().length) : unreadNow().length);
  return [
    reply(routes.list, async (req) => {
      // The answer is the server as it stood when the read was sent; a held read lands later with it.
      const down = listDown;
      const rows = req.query.unread_only === 'true' ? unreadNow().map((n) => wire(n)) : [...u.filter(isAcked).map((n) => wire(n, true)), ...a.map((n) => wire(n))];
      const all = req.query.unread_only === 'true' ? unreadCount() : rows.length;
      if (listHold) await listHold;
      if (down) return { status: 500, body: { error: 'SERVER_ERROR' } };
      return { status: 200, body: { data: rows, pagination: { total: all, totalPages: 1 } } };
    }),
    // The bell and the sidebar count read the same inbox, so every count on screen agrees.
    reply(notificationSummaryRoute, () => {
      const first = unreadNow()[0];
      const n = unreadCount();
      const bars = given.length ? given : fixtureBars();
      return {
        status: 200,
        body: { data: { unread_count: Math.min(n, 99), is_capped: n > 99, unread_cap: 99, latest_id: first?.id ?? null, latest_created_at: first?.at ?? null, poll_interval_seconds: 300, ...(bars.length ? { bars } : {}) } },
      };
    }),
  ];
}

const ackedId = (path: string): string | undefined => {
  const id = /\/notifications\/([^/]+)\/read/.exec(path)?.[1];
  return id ? decodeURIComponent(id) : undefined;
};
/** The server applies each mark, then answers `answer` ('done': 200). A 5xx after applying is what "may have
 * gone through" means: a fresh list shows the effect and proves it (logic.ts markReadProves). */
const acks = (answer: 'done' | ReturnType<typeof answers.pending5xx>): FixtureRule[] => [
  reply(routes.markRead, (req) => {
    const id = ackedId(req.path);
    if (id) {
      acked.add(id);
      if (answer === 'done') ackSends.push(id);
    }
    return answer === 'done' ? { status: 200, body: { ok: true } } : answer;
  }),
  reply(routes.markAllRead, () => {
    allAcked = true;
    return answer === 'done' ? { status: 200, body: { ok: true } } : answer;
  }),
];
/** Each mark is lost on the way (nothing applied) yet answers 502: no fresh list can prove it. */
const lostAcks = (delayMs?: number): FixtureRule[] => [
  reply(routes.markRead, () => ((lostSends += 1), answers.pending5xx(502, delayMs))),
  reply(routes.markAllRead, () => ((lostSends += 1), answers.pending5xx(502, delayMs))),
];
/** The refusals: nothing applied. */
const refusedAcks = (status: number, code: string): FixtureRule[] => [reply(routes.markRead, answers.refused(status, code)), reply(routes.markAllRead, answers.refused(status, code))];

// ---- abuse notices (wire-shaped: the owner answer of the API, nothing more) ----
interface WireMessage {
  /** Its place in the notice's thread, from 1. */
  seq: number;
  author_kind: 'admin' | 'owner';
  body: string;
  created_at: string;
}
interface WireNotice {
  id: string;
  title: string;
  subject_kind?: 'server' | 'mail';
  server_label: string | null;
  status: 'open' | 'resolved';
  restriction: 'active' | 'lifted' | null;
  created_at: string | null;
  updated_at: string | null;
  resolved_at: string | null;
  message: string;
  messages: WireMessage[];
}
const abuseId = (k: number) => `${(0xab0000 + k).toString(16).padStart(6, '0')}${'0'.repeat(18)}`;
/** The open notice whose suspension is still active (the first row, newest update). */
export const NOTICE_OPEN = abuseId(0);
/** An open notice with no suspension linked. */
export const NOTICE_PLAIN = abuseId(1);
/** A resolved notice (it takes no reply). */
export const NOTICE_RESOLVED = abuseId(2);
/** An open notice whose server name the API no longer has (`server_label: null`). */
export const NOTICE_UNNAMED = abuseId(7);
/** An open notice about the account's email, which is paused. */
export const NOTICE_MAIL = abuseId(8);
/** In 'notices-many' only: the oldest of 130 notices, still open, past the API's first page of 100. */
export const NOTICE_OLDEST = abuseId(129);
export const NOTICE_OLDEST_TITLE = 'Cryptocurrency mining reported from your server';
const ABUSE_TITLES = [
  'Outgoing spam reported from your server',
  'Port scanning reported from your server',
  'Copyright complaint about content on your server',
  'Phishing page reported on your server',
];
function abuseNotices(n: number): WireNotice[] {
  return Array.from({ length: n }, (_, k) => {
    const server = SERVERS[k % SERVERS.length] as string;
    const resolved = k === 2 || (k > 3 && k % 5 === 0);
    const created = ago(60 * 24 * (k + 1));
    const updated = ago(30 + k * 97);
    return {
      id: abuseId(k),
      title: ABUSE_TITLES[k % ABUSE_TITLES.length] as string,
      // One row whose server name the API no longer has.
      server_label: k === 7 || k === 8 ? null : server,
      // One about the account's email: no server, and its restriction is a pause of the email.
      ...(k === 8 ? { subject_kind: 'mail' as const, title: 'Reports of unwanted email from your account' } : {}),
      status: resolved ? 'resolved' : 'open',
      restriction: k === 0 || k === 8 ? 'active' : k === 2 ? 'lifted' : null,
      // The unnamed row also has no recorded send time (the API declares both nullable).
      created_at: k === 7 ? null : created,
      updated_at: updated,
      resolved_at: resolved ? updated : null,
      message: `We received a report about ${server}. Please check what runs on it and reply here with what you found and what you changed.`,
      messages:
        k === 0
          ? [
              { seq: 1, author_kind: 'owner', body: 'Thanks, I am looking into it now.', created_at: ago(200) },
              { seq: 2, author_kind: 'admin', body: 'Thank you. Tell us when the mail queue is clean.', created_at: ago(60) },
            ]
          : [],
    };
  });
}
/** Every reply the fixture server received, in order (tests count sends; a send is never repeated). */
export const abuseReplies: { id: string; body: string }[] = [];
/** The fake server's notices for this boot (a stored reply shows on the next read). */
let abuseStore: WireNotice[] = abuseNotices(40);
/** 'notices-many' only: 90 older notices after the 40, the oldest open with its own title. */
const olderNotices = (): WireNotice[] => abuseNotices(130).slice(40).map((n) => (n.id === NOTICE_OLDEST ? { ...n, title: NOTICE_OLDEST_TITLE, status: 'open', resolved_at: null } : n));
let abuseOlder: WireNotice[] = olderNotices();
const noticeOf = (path: string): WireNotice | undefined => {
  const id = /\/abuse-notices\/([^/]+)/.exec(path)?.[1];
  return id ? [...abuseStore, ...abuseOlder].find((x) => x.id === decodeURIComponent(id)) : undefined;
};
/** Test seam: the notice's owner replies brought up to `count` (earlier ones, already stored), so a test can reach
 *  the reply limit without sending them all. resetAbuseFixtures undoes it. */
export function fillOwnerRepliesForTests(id: string, count: number): void {
  const n = abuseStore.find((x) => x.id === id);
  if (!n) throw new Error(`no fixture notice ${id}`);
  while (n.messages.filter((m) => m.author_kind === 'owner').length < count) {
    n.messages.push({ seq: n.messages.length + 1, author_kind: 'owner', body: 'An earlier reply.', created_at: ago(300) });
  }
}
const listRow = ({ message: _u, messages: _m, ...row }: WireNotice) => row;
/** Reads per notice id since boot (a state can answer later reads of one notice otherwise). */
const abuseGets = new Map<string, number>();
interface ReadOpts {
  /** From this read of a notice on (1-based), the get answers another notice: a wrong answer Check again must not trust. */
  readonly wrongFrom?: number;
  /** From this read of a notice on, the get answers that late (ms). */
  readonly slowFrom?: number;
  /** Every read of a notice fails this way: a 500, no answer, or a 200 of the wrong shape. */
  readonly getFails?: '500' | 'lost' | 'malformed';
  /** The list page this way: a 500, or a 200 of the wrong shape. */
  readonly pageFails?: { readonly page: number; readonly how: '500' | 'malformed' };
}
const abuseReads = (rows: () => WireNotice[], o: ReadOpts = {}): FixtureRule[] => [
  // Paged as the API pages (page, limit ≤ 100, has_more).
  reply(abuseRoutes.list, (req) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    if (o.pageFails?.page === page) {
      if (o.pageFails.how === '500') return answers.refused(500, 'SERVER_ERROR');
      return { status: 200, body: { statusCode: 200, data: [{ id: 'not-a-notice' }], pagination: { page, limit, total: 1, has_more: false } } };
    }
    const all = [...rows()].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
    const data = all.slice((page - 1) * limit, page * limit).map(listRow);
    return { status: 200, body: { statusCode: 200, message: 'Abuse notices', data, pagination: { page, limit, total: all.length, has_more: page * limit < all.length } } };
  }),
  reply(abuseRoutes.get, (req) => {
    if (o.getFails === '500') return answers.refused(500, 'SERVER_ERROR');
    if (o.getFails === 'lost') return answers.lost();
    if (o.getFails === 'malformed') return { status: 200, body: { statusCode: 200, data: { id: 'not-a-notice' } } };
    const n = noticeOf(req.path);
    if (!n) return answers.refused(404, 'ABUSE_NOTICE_NOT_FOUND');
    const k = (abuseGets.get(n.id) ?? 0) + 1;
    abuseGets.set(n.id, k);
    const shown = o.wrongFrom !== undefined && k >= o.wrongFrom ? (abuseStore.find((x) => x.id !== n.id) ?? n) : n;
    const delayMs = o.slowFrom !== undefined && k >= o.slowFrom ? 1500 : undefined;
    return { status: 200, body: { statusCode: 200, message: 'Abuse notice', data: shown }, delayMs };
  }),
];
type ReplyAnswer = 'done' | 'lost' | 'slow' | 'badOk' | 'adminOk' | 'okNot201' | ReturnType<typeof answers.pending5xx>;
/** The server stores the reply, then answers `answer`: 'done' 201; 'slow' the 201 after 1.5 s; 'badOk' a 201 without the
 *  message; 'adminOk' a 201 naming another author; 'okNot201' a 200 with a well-shaped message; 'lost' no answer (nothing stored); a 5xx after storing. */
const abuseReply = (answer: ReplyAnswer): FixtureRule =>
  reply(abuseRoutes.reply, (req) => {
    const n = noticeOf(req.path);
    const body = String((req.body as { body?: unknown } | null)?.body ?? '');
    abuseReplies.push({ id: n?.id ?? '', body });
    if (!n) return answers.refused(404, 'ABUSE_NOTICE_NOT_FOUND');
    if (n.status === 'resolved') return answers.refused(409, 'ABUSE_NOTICE_RESOLVED');
    const message: WireMessage = { seq: n.messages.length + 1, author_kind: 'owner', body, created_at: ago(0) };
    if (answer === 'lost') return answers.lost();
    n.messages.push(message);
    const ok = (m: unknown, delayMs?: number) => ({ status: 201, body: { statusCode: 201, message: 'Reply sent', data: m }, delayMs });
    if (answer === 'done') return ok({ message });
    if (answer === 'slow') return ok({ message }, 1500);
    if (answer === 'badOk') return ok({});
    if (answer === 'adminOk') return ok({ message: { ...message, author_kind: 'admin' } });
    if (answer === 'okNot201') return { status: 200, body: { statusCode: 200, message: 'Reply sent', data: { message } } };
    return answer;
  });
/** Test seam: the fixture server's notices as at boot, no replies received. */
export function resetAbuseFixtures(): void {
  abuseStore = abuseNotices(40);
  abuseOlder = olderNotices();
  abuseReplies.length = 0;
  abuseGets.clear();
}
const abuse = (): FixtureRule[] => [...abuseReads(() => abuseStore), abuseReply('done')];

const ENV_OK = {
  hasNotification: true,
  secure: true,
  ua: 'Mozilla/5.0 (Macintosh) Chrome/130',
  platform: 'MacIntel',
  touch: 0,
  standalone: false,
};
const browser = (o: Partial<BrowserOverride['env']>, alerts: BrowserOverride['alerts'] = null, broken = false): { data: BrowserOverride } => ({
  data: { env: { ...ENV_OK, permission: 'default', ...o }, alerts, broken },
});

/** What programs reported on two computers; every other computer refuses the call, which the page never mentions. */
const reported = (): FixtureRule[] => {
  const at = (h: number) => Date.now() - h * 3_600_000;
  const on: Record<string, { id: number; display_id: string; appname: string; summary: string; body: string; timestamp: number; urgency: string }[]> = {
    atlas: [
      { id: 12, display_id: '1', appname: 'my-cli', summary: 'Build finished', body: 'my-cli 2.2.0 was built in 48 seconds.', timestamp: at(1), urgency: 'NORMAL' },
      { id: 11, display_id: '1', appname: 'restic', summary: 'Backup is late', body: 'The last copy is 3 days old.', timestamp: at(30), urgency: 'CRITICAL' },
    ],
    borealis: [{ id: 4, display_id: '1', appname: 'Chromium', summary: 'Download complete', body: 'my-app-staging.log, 18 MB', timestamp: at(5), urgency: 'LOW' }],
  };
  const nameOf = (id?: string) => fixtureWorld.computers.find((c) => c.id === id)?.name ?? '';
  return [
    reply(computerNoticeRoutes.list, (req) => {
      const rows = on[nameOf(req.target?.container.id)];
      return rows ? answers.ok({ success: true, data: { displays: 'all', notifications: rows, count: rows.length, next_cursor: null, has_more: false } }) : answers.refused(403, 'FORBIDDEN');
    }),
    reply(computerNoticeRoutes.dismiss, (req) => {
      const name = nameOf(req.target?.container.id);
      const ids = (req.body as { notificationIds: number[] }).notificationIds;
      on[name] = (on[name] ?? []).filter((r) => !ids.includes(r.id));
      return answers.ok({ success: true, message: `${ids.length} notification(s) dismissed` });
    }),
  ];
};

/** A state: its rules, plus the fixture browser for fixtureSource (keyed on the same array). */
const state = (rules: FixtureRule[], b: { data: BrowserOverride } = browser({}), notices: FixtureRule[] = abuse()): FixtureRule[] =>
  Object.assign([...rules, ...notices, ...reported()], { browser: b });
/** One computer's Bots with a report nobody has looked at; every other computer has no Bots. */
const reportHome = fixtureWorld.computers.find((c) => c.name === 'atlas')?.id;
const reportBots = reply(botsListRoute, (req) => answers.ok({
  items: req.target?.container.id !== reportHome ? [] : [
    { name: 'Digest', title: 'Morning summary', first_line: 'Three deploys went out and one invoice is still open.', failed: false, h: 2 },
    { name: 'Notes', title: 'Notes of the week', first_line: 'Five meetings were filed.', failed: false, h: 9 },
    { name: 'Scout', title: 'Nightly deploy check', first_line: 'The app did not answer, so the check could not run.', failed: true, h: 5 },
  ].map(({ name, title, first_line, failed, h }, i) => {
    const at = new Date(Date.now() - h * 3_600_000).toISOString();
    return { id: name.toLowerCase(), uid: `u-${i}`, realm: 'global', name, pending_gate: null, channels: [], last_activity: at, unseen_report: { seq: 8, at, title, first_line, failed } };
  }),
}));
const normal = () => [...list(unread, archive), ...acks('done')];

export default defineFixtures({
  default: 'feed',
  states: {
    many: state(normal()),
    // The platform's own notices: what needs the person, news from Hoody with its link, a fold of three alike.
    // One open and one resolved: a person seldom has more. The forty stand in the other states.
    feed: state([...list(feedUnread, feedArchive), ...acks('done')], browser({}), [...abuseReads(() => abuseStore.slice(1, 3)), abuseReply('done')]),
    empty: state([...list([], []), ...acks('done')]),
    // One notice alone; sixty; very long names of a key, a computer, a project and an address; everything read; several that wait.
    one: state([...list(oneUnread, []), ...acks('done'), reply(computerNoticeRoutes.list, answers.ok({ success: true, data: { displays: 'all', notifications: [], count: 0, next_cursor: null, has_more: false } }))]),
    sixty: state([...list(sixtyUnread, sixtyArchive), ...acks('done')]),
    'long-names': state([...list(longUnread, feedArchive), ...acks('done')]),
    'all-read': state([...list([], allRead), ...acks('done')]),
    'many-wait': state([...list(waitUnread, feedArchive), ...acks('done')]),
    // Three Bots whose scheduled runs ended while nobody looked, one of them failed, above the notices.
    'bot-reports': state([...list(feedUnread, feedArchive), ...acks('done'), reportBots, reply(versionRoute, answers.ok({ capabilities: [{ name: 'bot_unseen_report', supported: true, available: true }] }))]),
    'caught-up': state([...list([], archive), ...acks('done')]),
    // Unread notices and nothing read yet: the archive is empty.
    'no-archive': state([...list(feedUnread.slice(0, 2), []), ...acks('done')]),
    // One notice for every account, marked an error.
    incident: state([...list(incidentUnread, []), ...acks('done')]),
    // Every notice is unread and needs the person: the list has that one group.
    needsOnly: state([...list(needsUnread, []), ...acks('done')]),
    // A sentence address and the notice's own link, both on hoody.com.
    'two-links': state([...list(twoLinksUnread, []), ...acks('done')]),
    // Hoody's campaign notices: pictures (light and dark, light only, one that never loads), official links.
    campaign: state([...list(campaignUnread, feedArchive, undefined, [CAMPAIGN_BAR]), ...acks('done')]),
    capped: state([...list(unread, archive, 312), ...acks('done')]),
    loading: state([reply(routes.list, answers.slow({ data: [] }, 600_000)), ...acks('done')]),
    error: state([reply(routes.list, answers.refused(500, 'SERVER_ERROR')), ...acks('done')]),
    // A shared-access (token) session: core refuses the list unsent (TOKEN_SESSION_REFUSED).
    'access-key': state([fixtureSession({ kind: 'token', caps: [] }), ...normal()]),
    'ack-pending': state([...list(unread, archive), ...acks(answers.pending5xx())]),
    // The acks may have gone through, and the next list read fails until a test calls setListDown(false).
    'ack-pending-unreadable': state([
      ...list(unread, archive),
      reply(routes.markRead, (req) => {
        const id = ackedId(req.path);
        if (id) acked.add(id);
        listDown = true;
        return answers.pending5xx();
      }),
      reply(routes.markAllRead, () => ((allAcked = true), (listDown = true), answers.pending5xx())),
    ]),
    // The first notice's mark-read is lost yet answers 502 (its row stays, locked); every later one is done.
    'ack-first-pending': state([
      ...list(unread, archive),
      reply(routes.markRead, (req) => {
        if (!firstAckSeen) {
          firstAckSeen = true;
          return answers.pending5xx();
        }
        const id = ackedId(req.path);
        if (id) acked.add(id);
        return { status: 200, body: { ok: true } };
      }),
      ...acks('done').slice(1),
    ]),
    // Each mark-read answers after 400 ms (a second press lands while the first is in flight).
    'ack-slow': state([
      ...list(unread, archive),
      reply(routes.markRead, (req) => {
        const id = ackedId(req.path);
        if (id) acked.add(id);
        return answers.slow({ ok: true }, 400);
      }),
      ...acks('done').slice(1),
    ]),
    // The first mark-read may have gone through; every later one is refused (a newer failure beside an older pending).
    'ack-pending-then-failed': state([
      ...list(unread, archive),
      reply(routes.markRead, (req) => {
        if (!firstAckSeen) {
          firstAckSeen = true;
          const id = ackedId(req.path);
          if (id) acked.add(id);
          return answers.pending5xx();
        }
        return answers.refused(409, 'ACK_FAILED');
      }),
      ...acks('done').slice(1),
    ]),
    // Each mark-read is lost yet answers 502 after 400 ms (the page can be left while it is in flight).
    'ack-slow-pending': state([...list(unread, archive), ...lostAcks(400)]),
    // Each mark-read is lost on the way yet answers 502: no read can prove it, so it stays held (never resent).
    'ack-lost': state([...list(unread, archive), ...lostAcks()]),
    'ack-failed': state([...list(unread, archive), ...refusedAcks(409, 'ACK_FAILED')]),
    // The browser states of "Get notified".
    'browser-ask': state(normal()),
    'browser-off': state(normal(), browser({ permission: 'granted' }, 'off')),
    'browser-on': state(normal(), browser({ permission: 'granted' }, 'on')),
    'browser-blocked': state(normal(), browser({ permission: 'denied' })),
    'browser-broken': state(normal(), browser({ permission: 'granted', ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile' }, 'on', true)),
    'browser-ios': state(
      normal(),
      browser({
        hasNotification: false,
        permission: undefined,
        ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5) Safari/604',
        platform: 'iPhone',
        touch: 5,
      }),
    ),
    'browser-insecure': state(normal(), browser({ secure: false, permission: undefined })),
    // The Notices view: no notice, a list that cannot be read, and a reply whose outcome is unknown (stored, then a
    // 502; or lost on the way), or refused (the notice is resolved meanwhile: every reply answers 409).
    'notices-empty': state(normal(), browser({}), [...abuseReads(() => []), abuseReply('done')]),
    'notices-error': state(normal(), browser({}), [reply(abuseRoutes.list, answers.refused(500, 'SERVER_ERROR')), reply(abuseRoutes.get, answers.refused(500, 'SERVER_ERROR'))]),
    'notices-loading': state(normal(), browser({}), [reply(abuseRoutes.list, answers.slow({ data: [] }, 600_000))]),
    'notice-reply-unknown': state(normal(), browser({}), [...abuseReads(() => abuseStore), abuseReply(answers.pending5xx())]),
    'notice-reply-lost': state(normal(), browser({}), [...abuseReads(() => abuseStore), abuseReply('lost')]),
    'notice-reply-slow': state(normal(), browser({}), [...abuseReads(() => abuseStore), abuseReply('slow')]),
    'notice-reply-bad-ok': state(normal(), browser({}), [...abuseReads(() => abuseStore), abuseReply('badOk')]),
    'notice-reply-not-201': state(normal(), browser({}), [...abuseReads(() => abuseStore), abuseReply('okNot201')]),
    'notice-reply-admin-ok': state(normal(), browser({}), [...abuseReads(() => abuseStore), abuseReply('adminOk')]),
    'notice-check-wrong': state(normal(), browser({}), [...abuseReads(() => abuseStore, { wrongFrom: 1 }), abuseReply(answers.pending5xx())]),
    'notice-check-slow': state(normal(), browser({}), [...abuseReads(() => abuseStore, { slowFrom: 3 }), abuseReply(answers.pending5xx())]),
    // More than one page (130 notices): every page is read; or page 2 fails (500) or is malformed: the list failed.
    'notices-many': state(normal(), browser({}), [...abuseReads(() => [...abuseStore, ...abuseOlder]), abuseReply('done')]),
    'notices-page2-error': state(normal(), browser({}), [...abuseReads(() => [...abuseStore, ...abuseOlder], { pageFails: { page: 2, how: '500' } }), abuseReply('done')]),
    'notices-page2-bad': state(normal(), browser({}), [...abuseReads(() => [...abuseStore, ...abuseOlder], { pageFails: { page: 2, how: 'malformed' } }), abuseReply('done')]),
    // Every read of a notice fails (500, no answer, a malformed 200); the list reads fine.
    'notice-get-500': state(normal(), browser({}), [...abuseReads(() => abuseStore, { getFails: '500' }), abuseReply(answers.pending5xx())]),
    'notice-get-lost': state(normal(), browser({}), [...abuseReads(() => abuseStore, { getFails: 'lost' }), abuseReply(answers.pending5xx())]),
    'notice-get-bad': state(normal(), browser({}), [...abuseReads(() => abuseStore, { getFails: 'malformed' }), abuseReply(answers.pending5xx())]),
    'notice-reply-refused': state(normal(), browser({}), [...abuseReads(() => abuseStore), reply(abuseRoutes.reply, (req) => (abuseReplies.push({ id: noticeOf(req.path)?.id ?? '', body: '' }), answers.refused(409, 'ABUSE_NOTICE_RESOLVED')))]),
  },
});
