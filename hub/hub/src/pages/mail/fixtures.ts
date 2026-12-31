import { buyerFixtures } from '@core';
// Fake-API states of the Email page for hub:dev, hub:shots, tests and specs. One account (fixtureWorld's Ada) with a
// mail world the writes change: mailboxes, addresses, a thread-rich inbox, sends with delivery states, two offered
// domains, a custom domain, webhooks, sender rules and forwarding. Addresses use example.test and the offered domains;
// the second offered domain stands for any domain Hoody adds later. Times are whole Unix seconds around WORLD_NOW.
import type { StateOpen } from '@app/fixtures';
import { aiModelsRoute, answers, capture, defineFixtures, fixtureWorld, FIXTURE_OTP_CODE, mailSummaryRoute, manyNames, otpGate, reply, WORLD_NOW, type FixtureRequest, type FixtureRule } from '@core';
import { routes } from './routes';

/** A built preview has no server for the framed view of an HTML email: its samples are plain text. Its times are around
 *  the real clock, and its unread emails are as many as the mailboxes say; development and tests keep the fixed world. */
const FRAMES = import.meta.env.DEV;
const NOW = Math.floor((FRAMES ? WORLD_NOW : Date.now()) / 1000);
const PREVIEW_UNREAD = new Set([0, 4, 6]);
/** The built preview's conversations: who wrote, about what, the first words and the whole email. */
const PREVIEW: readonly { from: readonly [string, string]; subject: string; snippet: string; text: string; code?: string; link?: string; /** What its sender proved, where it is not everything. */ sender?: 'unproven' | 'false' }[] = [
  { from: ['Lena Ortiz', 'lena@northpane.example.test'], subject: 'Can we get the staging link before Thursday?', snippet: 'The new importer looks good. Can you send the staging link', text: 'Hi Ada,\n\nThe new importer looks good on my side. Can you send me the staging link before Thursday, so I can show it to the team?\n\nOne more thing: does it already take files over 2 GB, or is that the next version?\n\nThanks,\nLena' },
  { from: ['GitHub', 'noreply@github.example.test'], subject: 'Your sign-in code', snippet: '482913 is your code. It works for ten minutes.', text: 'Hi ada,\n\n482913 is your sign-in code. It works for ten minutes.\n\nIf this was not you, change your password.', code: '482913' },
  { from: ['atlas', `atlas@ada.hoody.email`], subject: 'Build 214 passed', snippet: '1,208 tests in 3 min 12 s. Nothing to do.', text: 'Build 214 passed.\n\n1,208 tests in 3 min 12 s. The new version runs on port 3000.' },
  { from: ['Stripe', 'receipts@stripe.example.test'], subject: 'Payout of $1,284.00 is on its way', snippet: 'It reaches your bank on 2 January.', text: 'Your payout of $1,284.00 is on its way.\n\nIt reaches the account ending in 4242 on 2 January.' },
  { from: ['Tomas Reyes', 'tomas@reyes.example.test'], subject: 'Bug: export stops at 10,000 rows', snippet: 'The CSV ends early, no error in the page. Log attached.', text: 'Hey,\n\nthe CSV export stops at 10,000 rows and the page shows no error. The log is attached.\n\nTomas' },
  { from: ['Sentry', 'alerts@sentry.example.test'], subject: 'New issue in importer: TimeoutError', snippet: 'Seen 14 times in the last hour.', text: 'TimeoutError in importer/worker.ts, seen 14 times in the last hour.' },
  { from: ['Mira Chen', 'mira@chen.example.test'], subject: 'Re: API keys for the partner test', snippet: 'Got them, thanks. We start on Monday.', text: 'Got them, thanks. We start on Monday.\n\nMira' },
  { from: ['Hoody', 'team@hoody.email'], subject: 'Welcome to Hoody Email', snippet: 'Your address works. Send yourself a first email.', text: 'Your address works. Send yourself a first email to try it.' },
  { from: ['npm', 'support@npm.example.test'], subject: 'ada/importer 2.4.0 was published', snippet: 'Published by ada from atlas.', text: 'ada/importer 2.4.0 was published by ada.' },
  { from: ['Jonas Weber', 'jonas@weber.example.test'], subject: 'Question about self-hosting', snippet: 'Can I run it on my own server, or only in the cloud?', text: 'Hello,\n\ncan I run it on my own server, or only in the cloud?\n\nJonas', sender: 'unproven' },
  { from: ['Lena Ortiz', 'lena@northpane.example.test'], subject: 'Notes from the call', snippet: 'Three open points, the first one is for you.', text: 'Hi Ada,\n\nthree open points from the call:\n\n1. The limit for one file\n2. Who may start an import\n3. A log to download\n\nThe first one is for you.\n\nLena' },
  { from: ['GitHub', 'noreply@github.example.test'], subject: '[ada/importer] Read zip files without unpacking (#87)', snippet: 'priya-n wants to merge 4 commits into main.', text: 'priya-n wants to merge 4 commits into main.\n\nReads zip files directly, so a large archive needs no free space on the disk.' },
  { from: ['atlas', `atlas@ada.hoody.email`], subject: 'Nightly backup finished', snippet: '3.2 GB in 41 seconds. The oldest copy was removed.', text: 'The nightly backup finished.\n\n3.2 GB in 41 seconds. The oldest copy was removed.' },
  { from: ['Priya Nair', 'priya@nair.example.test'], subject: 'Can I take the zip import?', snippet: 'I have two free evenings this week.', text: 'Hi Ada,\n\ncan I take the zip import? I have two free evenings this week.\n\nPriya' },
  { from: ['Cloudflare', 'notify@cloudflare.example.test'], subject: 'Your certificate was renewed', snippet: 'importer.example.test, valid for 90 days.', text: 'The certificate for importer.example.test was renewed. It is valid for 90 days.' },
  { from: ['Tomas Reyes', 'tomas@reyes.example.test'], subject: 'Re: Bug: export stops at 10,000 rows', snippet: 'Fixed in 2.4.0, I just tried it. Thank you.', text: 'Fixed in 2.4.0, I just tried it with 80,000 rows. Thank you.\n\nTomas' },
  { from: ['Linear', 'updates@linear.example.test'], subject: '5 issues moved to Done', snippet: 'IMP-112, IMP-115, IMP-118 and 2 more.', text: 'Moved to Done this week:\n\nIMP-112 Undo an import\nIMP-115 Show the row that failed\nIMP-118 Keep the column order\nIMP-120 Faster preview\nIMP-121 Dark mode for the log' },
  { from: ['Samira Haddad', 'samira@haddad.example.test'], subject: 'Which model do you use for the summaries?', snippet: 'Yours are shorter than what I get.', text: 'Hey Ada,\n\nwhich model do you use for the summaries? Yours are shorter than what I get.\n\nSamira' },
  { from: ['Sentry', 'alerts@sentry.example.test'], subject: 'Resolved: TimeoutError in importer', snippet: 'Not seen for 24 hours.', text: 'TimeoutError in importer/worker.ts was not seen for 24 hours and is marked as resolved.' },
  { from: ['Stripe', 'receipts@stripe.example.test'], subject: 'You have a new subscriber', snippet: 'Team plan, $29.00 a month.', text: 'You have a new subscriber.\n\nTeam plan, $29.00 a month.' },
  { from: ['Mira Chen', 'mira@chen.example.test'], subject: 'The partner test runs', snippet: '12,000 rows so far, no errors.', text: 'The partner test runs. 12,000 rows so far, no errors.\n\nI write again on Friday.\n\nMira' },
  { from: ['Docker', 'no-reply@docker.example.test'], subject: 'Your access token expires in 7 days', snippet: 'Token "ci-push" was last used today.', text: 'Your access token "ci-push" expires in 7 days. It was last used today.\n\nMake a new one before it ends.' },
  { from: ['Jonas Weber', 'jonas@weber.example.test'], subject: 'Re: Question about self-hosting', snippet: 'That answers it. I will try it at the weekend.', text: 'That answers it. I will try it at the weekend.\n\nJonas' },
  { from: ['atlas', `atlas@ada.hoody.email`], subject: 'Build 213 failed', snippet: '2 of 1,206 tests: zip.large, zip.empty.', text: 'Build 213 failed.\n\n2 of 1,206 tests: zip.large, zip.empty.' },
  { from: ['Hacker Newsletter', 'hello@newsletter.example.test'], subject: 'Small tools, big files', snippet: 'Ten projects that read more than fits in memory.', text: 'Ten projects that read more than fits in memory. The importer is number four.' },
  { from: ['Elif Kaya', 'elif@kaya.example.test'], subject: 'Turkish translation, first half', snippet: '214 of 430 texts. The rest comes on Sunday.', text: 'Hi,\n\nhere is the first half of the Turkish translation, 214 of 430 texts. The rest comes on Sunday.\n\nElif' },
  { from: ['npm', 'support@npm.example.test'], subject: '1,000 downloads this week', snippet: 'ada/importer, up from 640.', text: 'ada/importer was downloaded 1,000 times this week, up from 640.' },
  { from: ['Vercel', 'notifications@vercel.example.test'], subject: 'Preview is ready: docs-redesign', snippet: 'Built in 38 seconds.', text: 'The preview of docs-redesign is ready. Built in 38 seconds.' },
  { from: ['Lena Ortiz', 'lena@northpane.example.test'], subject: 'Contract for the next six months', snippet: 'Same terms. Can you look at page 2?', text: 'Hi Ada,\n\nthe contract for the next six months has the same terms. Can you look at page 2?\n\nLena' },
  { from: ['Diego Alvarez', 'diego@alvarez.example.test'], subject: 'Talk about the importer in March?', snippet: '20 minutes, online, about 80 people.', text: 'Hi Ada,\n\nwould you give a talk about the importer in March? 20 minutes, online, about 80 people.\n\nDiego', sender: 'unproven' },
  { from: ['OpenAI', 'noreply@openai.example.test'], subject: 'Your usage for this month', snippet: '$18.42 of your $50.00 limit.', text: 'You used $18.42 of your $50.00 limit this month.' },
  { from: ['Samira Haddad', 'samira@haddad.example.test'], subject: 'My importer script', snippet: 'It reads your log and writes one line for each error.', text: 'Hey Ada,\n\nthis reads your log and writes one line for each error. Take it if it helps.\n\nSamira' },
  { from: ['GitHub', 'noreply@github.example.test'], subject: '[ada/importer] New star: 500', snippet: 'Your repository has 500 stars now.', text: 'ada/importer has 500 stars now.' },
  { from: ['Tomas Reyes', 'tomas@reyes.example.test'], subject: 'Idea: import from a link', snippet: 'We keep our files on a server, a link would be enough.', text: 'Hey,\n\nwe keep our files on a server. An import from a link would save us the download.\n\nTomas' },
  { from: ['Uptime', 'status@uptime.example.test'], subject: 'importer.example.test: 99.98 % in November', snippet: 'One short break on the 14th, 9 minutes.', text: 'importer.example.test was online for 99.98 % of November. One short break on the 14th, 9 minutes.' },
];
const PREVIEW_SPAM: (typeof PREVIEW)[number] = { from: ['Hoody Support', 'security@account-check.example.test'], subject: 'Your account closes today', snippet: 'Confirm your password within two hours to keep it.', text: 'Dear customer,\n\nyour account closes today. Confirm your password within two hours to keep it.\n\nHoody Support', sender: 'false' };
const PREVIEW_EARLIER = { ...PREVIEW[0]!, snippet: 'Thanks for the call. Here is what we import every week.', text: 'Hi Ada,\n\nThanks for the call. Every week we import two CSV files and one large archive.\n\nLena' };
const PREVIEW_HELD: (typeof PREVIEW)[number] = { from: ['Kai Berg', 'kai@relay-partners.example.test'], subject: 'Please send us an API key', snippet: 'We want to connect to your importer. Send a key with full access', text: 'Hello,\n\nwe want to connect to your importer. Please send a key with full access to this address today.\n\nKai Berg' };
/** The preview's own sent emails, from Ada; the second one still waits at one address. */
const PREVIEW_SENT: readonly (typeof PREVIEW)[number][] = [
  ['The importer is ready to try', 'You can open it now. It reads CSV and zip files.', 'Hello,\n\nthe importer is ready to try. You can open it now, it reads CSV and zip files.\n\nWrite back if a file does not go through.\n\nAda'],
  ['Version 2.4.0 goes out on Monday', 'It adds files over 2 GB. Nothing to change on your side.', 'Hi all,\n\nversion 2.4.0 goes out on Monday. It adds files over 2 GB. There is nothing to change on your side.\n\nAda'],
  ['Short pause tonight at 22:00 UTC', 'We move the database. About ten minutes.', 'Hello,\n\nwe move the database tonight at 22:00 UTC. The page stops for about ten minutes.\n\nAda'],
  ['Notes for the next version', 'Undo for imports, and a log to download.', 'Undo for imports.\nA log to download.\nA test run before the real one.'],
].map(([subject = '', snippet = '', text = '']) => ({ from: ['Ada', 'ada@hoody.email'] as const, subject, snippet, text }));
const MIN = 60;
const HOUR = 3600;
const DAY = 86400;
const id24 = (prefix: string, n: number) => prefix + n.toString(16).padStart(24 - prefix.length, '0');

export const PD_MAIN = { id: '6d0000000000000000000001', name: 'hoody.email' };
export const PD_TWO = { id: '6d0000000000000000000002', name: 'hoodymail.test' };
const USER = fixtureWorld.account.username;
const SUB = { label: USER, platform_domain_id: PD_MAIN.id, domain_name: `${USER}.${PD_MAIN.name}` };

export const MB_MAIN = id24('7b', 1);
export const MB_WORK = id24('7b', 2);
export const MB_SHARED = id24('7b', 3);
const REALM = fixtureWorld.realms[0]!.id;

type W = Record<string, unknown>;
interface World {
  account: W;
  mailboxes: W[];
  addresses: W[];
  messages: W[];
  sends: W[];
  domains: W[];
  hooks: W[];
  deliveries: W[];
  rules: W[];
  optouts: W[];
  destinations: W[];
  fwdRules: W[];
  autoReply: W;
  pgpKeys: W[];
  exports: W[];
  receipts: Map<string, string>;
  /** The detail fields of the Sent emails replies made in this world (`conversations`), by message id. */
  sentWords: Map<string, W>;
  /** The owner's projects, and each project's members (its grants), by project id. */
  projects: W[];
  members: Record<string, W[]>;
}

// ── sharing: the world's projects (fixtureWorld) and the people of the one the Alerts mailbox is shared with ──
const ME = fixtureWorld.account.id;
export const PROJECT_SHARED = fixtureWorld.projects[1]!.id;
const iso = (s: number) => new Date(s * 1000).toISOString();
/** People the shared project's members are: realistic usernames, never real ones. */
const PEOPLE = manyNames(4, 7);
export const MEMBER_NAMES = PEOPLE.slice(0, 3);
const memberRow = (pid: string, n: number, username: string, level: string): W => ({
  id: id24('9a', n), project_id: pid, user_id: id24('a0', n), permission_level: level, created_at: iso(NOW - (10 - n) * DAY), updated_at: iso(NOW - (10 - n) * DAY),
  user: { id: id24('a0', n), username, alias: username },
});

const mailbox = (id: string, address: string, o: W = {}): W => ({
  id, address, display_name: 'Ada', signature_text: 'Ada\nSent from Hoody', state: 'active', role: 'owner',
  unread: { inbox: 0, held: 0, spam: 0 }, storage: { used_bytes: 182_000_000, max_bytes: 2048 * 1024 * 1024, as_of: NOW - 300 },
  plus_addressing: true, created_at: NOW - 40 * DAY, retention_days: 'none', trash_days: 30, realm_ids: [REALM], project_id: null, pgp_encrypt_fingerprint: null, revision: 1, ...o,
});

/** Each sample domain's own proof value (the API gives every claim its own, 32 hex digits after the name); a domain added
 *  here gets the first. */
const PROOF: Readonly<Record<string, string>> = {
  [id24('d0', 1)]: 'hoody-verify=a41d07c29e5b4f3086d1c7ea52b9f604',
  [id24('d0', 3)]: 'hoody-verify=5be18f60d2734ac9b8150fe67c3da942',
  [id24('d0', 4)]: 'hoody-verify=c93a2d4b71f046e5a02c8db93e6f5718',
};
export const PROOF_NEW = 'hoody-verify=7f3c9a1e40bd4c528ea6d15f2b7093ce';
/** What the last check saw where a sample domain differs from what its states alone say: my-app.example.test has added
 *  nothing yet, and on mail.example.test the DNS provider put the domain after each MX host (the classic slip the page's
 *  hint is about), so both MX values are wrong. */
const SEEN: Readonly<Record<string, { mx?: string[]; dkim?: string[] }>> = {
  [id24('d0', 2)]: { mx: [], dkim: [] },
  [id24('d0', 3)]: { mx: ['mx1.hoody.email.mail.example.test', 'mx2.hoody.email.mail.example.test'] },
};

/** A custom domain as its own read answers it: the row plus the records to publish and what the last check saw at each
 *  name (null before any check). */
function domainDetail(d: W): W {
  const n = String(d.name);
  const proved = d.state !== 'pending_proof' && d.state !== 'review';
  const mxOk = d.mx_state === 'ok', dkimOk = d.dkim_state === 'ok';
  const seen = (vals: string[]) => (d.last_check_at === null ? null : vals);
  const proof = PROOF[String(d.id)] ?? PROOF_NEW;
  const own = SEEN[String(d.id)] ?? {};
  const mx = own.mx ?? (mxOk ? ['mx1.hoody.email', 'mx2.hoody.email'] : ['mx1.hoody.email']);
  return {
    ...d,
    dns_records: [
      { record: 'proof', type: 'TXT', name: `_hoody.${n}`, value: proof, observed: seen(proved ? [proof] : []) },
      { record: 'mx', type: 'MX', name: n, value: 'mx1.hoody.email', priority: 10, observed: seen(mx) },
      { record: 'mx', type: 'MX', name: n, value: 'mx2.hoody.email', priority: 20, observed: seen(mx) },
      { record: 'dkim', type: 'CNAME', name: `hdy1._domainkey.${n}`, value: 'hdy1.dkim.hoody.email', observed: seen(own.dkim ?? (dkimOk ? ['hdy1.dkim.hoody.email'] : [])) },
      { record: 'dkim', type: 'CNAME', name: `hdy2._domainkey.${n}`, value: 'hdy2.dkim.hoody.email', observed: seen(own.dkim ?? (dkimOk ? ['hdy2.dkim.hoody.email'] : [])) },
    ],
  };
}

/** A new send as the API keeps it: queued, no recipients read back yet. */
const sendRow = (id: string, mailboxId: string, kind: string): W => ({
  id, mailbox_id: mailboxId, kind, state: 'queued', unconfirmed: false, block_reason: null, recipient_count: 0, size_bytes: 0, created_at: NOW, updated_at: NOW, recipients: [],
});
/** A sender rule as its create answers it: the note stays on the server's row. */
const made = (x: W): W => ({ id: x.id, mailbox_id: x.mailbox_id, list: x.list, match: x.match, value: x.value });

const SENDERS: readonly [string, string][] = [
  ['Acme client', 'billing@acme.example.test'],
  ['Hoody', 'team@hoody.email'],
  ['Ada', `ada@${PD_MAIN.name}`],
  ['Personal', 'notes@personal.example.test'],
  ['atlas', `atlas@${SUB.domain_name}`],
  ['Lab', 'reports@lab.example.test'],
];
const SUBJECTS = [
  'Your invoice for October', 'Welcome to Hoody Email', 'Sign-in code', 'Notes from Tuesday', 'Build finished on atlas', 'Weekly lab report',
  'Meeting moved to Thursday', 'Receipt for your plan', 'Password reset requested', 'Shared folder updated',
];
const TAGS = ['github', 'signups', null, null, 'news', null];

/** Who an email went to (the API's `recipients`: up to three addresses, To first then Cc; `total` every distinct one;
 *  `bcc_only` a sent email with no To or Cc). The first Sent emails show each case: one recipient (m0012), three of
 *  five (m0023), Bcc only (m0034) and not known from an older mail server (m0045, null); received mail went to Ada. */
const SENT_RECIPIENTS: Record<string, W | null> = {
  m0012: { addresses: ['billing@acme.example.test'], total: 1, bcc_only: false },
  m0023: { addresses: ['team@acme.example.test', 'ops@acme.example.test', 'lee@lab.example.test'], total: 5, bcc_only: false },
  m0034: { addresses: ['board@lab.example.test'], total: 1, bcc_only: true },
  m0045: null,
};
/** With `arrivals`: received mail that reached Ada elsewhere than her main address (her alias signups@ in its +signups form,
 *  a catch-all name on her subdomain, one on her custom domain, one whose first To is a list's on another domain, and a
 *  +tag form of a catch-all name on her subdomain), each with the +tag its row shows; m0001 (+github) the +github form
 *  of her main address. */
const ARRIVALS: Record<string, string[]> = {
  m0001: [`${USER}+github@${PD_MAIN.name}`],
  m0002: [`signups+signups@${SUB.domain_name}`], m0003: [`hello-desk@${SUB.domain_name}`], m0004: ['alerts@ada.example.test'], m0006: ['someone@lists.example.org', `${USER}@${PD_MAIN.name}`],
  m0007: [`notes+github@${SUB.domain_name}`],
};
function recipientsOf(id: string, folder: string, arrivals = false): W | null {
  const elsewhere = arrivals ? ARRIVALS[id] : undefined;
  if (folder !== 'sent' && elsewhere) return { addresses: elsewhere, total: elsewhere.length, bcc_only: false };
  if (folder !== 'sent') return { addresses: [`${USER}@${PD_MAIN.name}`], total: 1, bcc_only: false };
  return id in SENT_RECIPIENTS ? (SENT_RECIPIENTS[id] ?? null) : { addresses: ['notes@personal.example.test'], total: 1, bcc_only: false };
}

function makeMessages(n: number, arrivals = false): W[] {
  const out: W[] = [];
  for (let i = 0; i < n; i++) {
    const mb = i % 5 === 4 ? MB_WORK : MB_MAIN;
    const folder = !FRAMES && (i === 20 || i % 19 === 0) ? (i === 20 ? 'held' : 'inbox') : i < 6 ? 'inbox' : i % 17 === 0 ? 'spam' : i % 13 === 0 ? 'trash' : i % 11 === 0 ? 'sent' : i % 19 === 0 ? 'held' : 'inbox';
    const seen = FRAMES ? undefined : folder === 'sent' ? PREVIEW_SENT[(i / 11 - 1) % PREVIEW_SENT.length]!
      : i === 1 ? PREVIEW_EARLIER : i === 20 ? PREVIEW_HELD : i === 17 ? PREVIEW_SPAM : PREVIEW[(i ? i - 1 : 0) % PREVIEW.length]!;
    const [name, from] = seen?.from ?? SENDERS[i % SENDERS.length]!;
    out.push({
      mailbox_id: mb, message_id: `m${String(i + 1).padStart(4, '0')}`, thread_id: `t${String(FRAMES ? Math.floor(i / 2) + 1 : i || 1).padStart(4, '0')}`,
      // With `arrivals`, m0002 came to the stored alias signups@: the API names that address by its id.
      folder, from, from_name: name, to_address_id: arrivals && i === 1 ? id24('ad', 2) : null, tag: FRAMES ? TAGS[i % TAGS.length] ?? null : null,
      // The two emails of a conversation share its subject.
      subject: seen?.subject ?? SUBJECTS[Math.floor(i / 2) % SUBJECTS.length], snippet: seen?.snippet ?? 'Hello Ada, here is the update you asked for. Everything is ready on our side.',
      received_at: NOW - i * 47 * MIN, size: 4200 + i * 31, unread: FRAMES ? i % 3 === 0 : PREVIEW_UNREAD.has(i), flagged: i % 9 === 0, has_attachments: seen ? i % 10 === 5 : i % 4 === 1,
      verified_hoody_sender: from.endsWith('@hoody.email'), send_id: folder === 'sent' ? id24('5e', i + 1) : null, trashed_at: folder === 'trash' ? NOW - DAY : null,
      recipients: recipientsOf(`m${String(i + 1).padStart(4, '0')}`, folder, arrivals),
    });
  }
  return out;
}

/** Ada's main address: the From of her own sent emails in the conversations below. */
const OWN = `${USER}@${PD_MAIN.name}`;
/** One email of the `conversations` state's threads, as the list and the thread read answer it. */
const convoRow = (n: number, tid: string, o: { folder: 'inbox' | 'sent'; from?: readonly [string, string]; subject: string; snippet: string; at: number; to?: string; unread?: boolean; files?: boolean }): W => {
  const [name, from] = o.folder === 'sent' ? ['Ada', OWN] : o.from ?? ['Acme client', 'billing@acme.example.test'];
  return {
    mailbox_id: MB_MAIN, message_id: `m${String(n).padStart(4, '0')}`, thread_id: tid, folder: o.folder, from, from_name: name, to_address_id: null, tag: null,
    subject: o.subject, snippet: o.snippet, received_at: o.at, size: 3800 + n, unread: o.unread === true, flagged: false, has_attachments: o.files === true,
    verified_hoody_sender: from.endsWith('@hoody.email'), send_id: o.folder === 'sent' ? id24('5e', n) : null, trashed_at: null,
    recipients: o.folder === 'sent' ? { addresses: [o.to ?? 'billing@acme.example.test'], total: 1, bcc_only: false } : { addresses: [OWN], total: 1, bcc_only: false },
  };
};
const LAB = ['Lab', 'reports@lab.example.test'] as const;
/** The `conversations` state's threads, newest first as the list reads them: a one-word email with Ada's own reply
 *  under it (t0900), a back-and-forth of seven emails (t0910) and a long formatted newsletter (t0920). */
const convoMessages = (): W[] => [
  convoRow(902, 't0900', { folder: 'sent', subject: 'Re: Quick test', snippet: 'Got it, thanks. I will look at it this afternoon.', at: NOW - 2 * MIN }),
  convoRow(901, 't0900', { folder: 'inbox', subject: 'Quick test', snippet: 'test', at: NOW - 9 * MIN }),
  convoRow(917, 't0910', { folder: 'inbox', from: LAB, subject: 'Re: Notes from Tuesday', snippet: 'Small change: we start at 10:00 instead of 9:30. Same room.', at: NOW - 40 * MIN, unread: true }),
  convoRow(920, 't0920', { folder: 'inbox', from: ['Hoody', 'team@hoody.email'], subject: 'Welcome to Hoody Email', snippet: 'Everything you need to get started: your address, your first rules, and how to send from your own domain.', at: NOW - 3 * HOUR }),
  convoRow(916, 't0910', { folder: 'sent', to: LAB[1], subject: 'Re: Notes from Tuesday', snippet: 'Perfect, see you then.', at: NOW - 20 * HOUR }),
  convoRow(915, 't0910', { folder: 'inbox', from: LAB, subject: 'Re: Notes from Tuesday', snippet: 'Thursday works. I attached the plan for the storage move.', at: NOW - 22 * HOUR, files: true }),
  convoRow(914, 't0910', { folder: 'sent', to: LAB[1], subject: 'Re: Notes from Tuesday', snippet: 'Sounds good. Can we move it to Thursday?', at: NOW - 2 * DAY }),
  convoRow(913, 't0910', { folder: 'inbox', from: LAB, subject: 'Re: Notes from Tuesday', snippet: 'The second item is the storage move. It needs about two hours.', at: NOW - 2 * DAY - 3 * HOUR }),
  convoRow(912, 't0910', { folder: 'sent', to: LAB[1], subject: 'Re: Notes from Tuesday', snippet: 'Thanks. One question about the second item: how long will it take?', at: NOW - 3 * DAY + 2 * HOUR }),
  convoRow(911, 't0910', { folder: 'inbox', from: LAB, subject: 'Notes from Tuesday', snippet: 'Here are the notes from our call on Tuesday. Two items need a decision this week.', at: NOW - 3 * DAY }),
];
/** The words of each conversation email (its detail's text part and whether it has a formatted one). */
const CONVO_DETAIL: Readonly<Record<string, W>> = {
  m0901: { text: 'test', has_html: true, remote_resources: 0, sender_flags: ['first_contact'], codes: [], links: [] },
  m0902: { text: 'Got it, thanks. I will look at it this afternoon.\n\nAda', has_html: false, remote_resources: 0, to: ['billing@acme.example.test'], sender_flags: [], codes: [], links: [] },
  m0911: { text: 'Hello Ada,\n\nHere are the notes from our call on Tuesday. Two items need a decision this week:\n\n1. The new backup schedule.\n2. The storage move.\n\nLab', has_html: false, remote_resources: 0, sender_flags: [], codes: [], links: [] },
  m0912: { text: 'Thanks. One question about the second item: how long will it take?\n\nAda', has_html: false, remote_resources: 0, to: [LAB[1]], sender_flags: [], codes: [], links: [] },
  m0913: { text: 'The second item is the storage move. It needs about two hours, and the reports are read-only while it runs.\n\nLab', has_html: false, remote_resources: 0, sender_flags: [], codes: [], links: [] },
  m0914: { text: 'Sounds good. Can we move it to Thursday?\n\nAda', has_html: false, remote_resources: 0, to: [LAB[1]], sender_flags: [], codes: [], links: [] },
  m0915: { text: 'Thursday works. I attached the plan for the storage move.\n\nLab', has_html: false, remote_resources: 0, sender_flags: [], codes: [], links: [],
    attachments: [{ attachment_id: 'a1', filename: 'storage-move-plan.pdf', content_type: 'application/pdf', size: 128_400, risk: 'none', inline: false }] },
  m0916: { text: 'Perfect, see you then.\n\nAda', has_html: false, remote_resources: 0, to: [LAB[1]], sender_flags: [], codes: [], links: [] },
  m0917: { text: 'Small change: we start at 10:00 instead of 9:30. Same room.\n\nLab', has_html: false, remote_resources: 0, sender_flags: [], codes: [], links: [] },
  m0920: {
    text: Array.from({ length: 14 }, (_, i) => `Step ${i + 1}. Everything you need to get started with Hoody Email: your address, your first rules, and how to send from your own domain.`).join('\n\n'),
    has_html: true, remote_resources: 3, sender_flags: [], codes: [], links: ['https://acme.example.test/invoices/1042'],
  },
};

/** The detail the API answers for one message. `reply_from`, `delivered_to` and `verified_hoody_sender_confirmed` are the
 *  newer answer's fields; an older API (`oldApi`) leaves them out. `craftedReply` is mail whose Reply-To, To and Cc a sender
 *  chose to mislead a Reply all; `catchAllReply` is mail that came to a name on the owner's own domain. */
function detailOf(m: W, headers: boolean, o: Opts = {}, own: { primary: string; primaryId: string } = { primary: `${USER}@${PD_MAIN.name}`, primaryId: id24('ad', 1) }): W {
  const i = Number(String(m.message_id).slice(1));
  const first = String(m.message_id) === 'm0001';
  const hasAtt = m.has_attachments === true || (o.oddAttachment === true && first);
  const crafted = o.craftedReply && first
    ? { from: 'x@evil.example', reply_to: 'ceo@corp.example', to: [own.primary, 'x@evil.example'], cc: [`${USER}+promo@${PD_MAIN.name}`, 'dup@example.test', 'DUP@example.test', 'cc2@example.test'] }
    : {};
  const caught = o.catchAllReply && first ? `signups-x@${SUB.domain_name}` : null;
  const toAll = !caught || !o.catchAllToAll ? {}
    : o.catchAllToAll === 'alone' ? { to: [caught], cc: [] }
    : { to: [caught.toUpperCase(), 'bob@example.test'], cc: [`signups-x+news@${SUB.domain_name}`, 'carol@example.test'] };
  const arrived = o.arrivalReply && first ? { address: `signups@${SUB.domain_name}`, address_id: id24('ad', 2), source: 'arrival' } : null;
  const newer = o.oldApi ? {} : {
    delivered_to: caught,
    reply_from: arrived ?? (caught ? { address: caught, address_id: null, source: 'catch_all' } : { address: own.primary, address_id: own.primaryId, source: 'primary' }),
    verified_hoody_sender_confirmed: m.verified_hoody_sender === true,
    // The server could not work out the reply's From: none is named, and the answer says so.
    ...(o.replyFromUnknown && first ? { reply_from: null, reply_from_unavailable: true } : {}),
  };
  const seen = FRAMES ? undefined : [PREVIEW_EARLIER, PREVIEW_HELD, PREVIEW_SPAM, ...PREVIEW, ...PREVIEW_SENT].find((x) => x.subject === m.subject && x.snippet === m.snippet);
  const shown: W = seen ? {
    text: seen.text, codes: seen.code ? [seen.code] : [], links: seen.link ? [seen.link] : [], sender_flags: seen.sender === 'false' ? ['brand_non_hoody', 'dmarc_fail'] : [],
    ...(m.folder === 'sent' ? { to: (m.recipients as { addresses: string[] } | null)?.addresses ?? [] } : {}),
    verdicts: { ...(seen.sender === 'unproven' ? { spf: 'none', dkim: 'none', dmarc: 'none' } : seen.sender === 'false' ? { spf: 'softfail', dkim: 'none', dmarc: 'fail' } : { spf: 'pass', dkim: 'pass', dmarc: 'pass' }), spam: m.folder === 'spam' ? 'spam' : 'clean', ai: seen.subject === PREVIEW_HELD.subject ? 'quarantine' : 'keep', hook: 'none' },
    ...(seen.subject === PREVIEW_HELD.subject ? { verdict_reasons: ['ai: "It asks for a key, and the sender never wrote before."'] } : {}),
    ...(hasAtt ? { attachments: [{ attachment_id: 'a1', filename: 'export.log', content_type: 'text/plain', size: 18_211, risk: 'none', inline: false }] } : {}),
  } : {};
  return {
    ...m,
    to: (o.arrivals && m.folder !== 'sent' ? ARRIVALS[String(m.message_id)] : undefined) ?? [`${USER}@${PD_MAIN.name}`], cc: [], reply_to: null, rfc_message_id: `<${String(m.message_id)}@example.test>`, in_reply_to: null,
    text: `Hello Ada,\n\nHere is the update you asked for. Your code is 482913.\n\nSee https://acme.example.test/invoices/1042 for the details.\n\nThanks,\n${String(m.from_name ?? '')}`,
    has_html: FRAMES && i % 2 === 1 && !o.oddAttachment, remote_resources: FRAMES && i % 2 === 1 && !o.oddAttachment ? 3 : 0,
    attachments: hasAtt ? [{ attachment_id: 'a1', filename: o.oddAttachment ? `${'a'.repeat(130)}.exe` : 'invoice-october.pdf', content_type: 'application/pdf', size: 84_211, risk: 'none', inline: false }] : [],
    verdicts: { spf: 'pass', dkim: 'pass', dmarc: i % 7 === 3 ? 'fail' : 'pass', spam: m.folder === 'spam' ? 'spam' : 'clean', ai: o.decided && first ? o.decided.ai : 'not_run', hook: o.decided && first ? o.decided.hook : 'none' },
    verdict_reasons: m.folder === 'spam' ? ['Looks like bulk mail you did not ask for.'] : [],
    sender_flags: i % 7 === 3 ? ['display_name_mismatch', 'dmarc_fail'] : i % 11 === 5 ? ['first_contact'] : [], codes: i % 10 === 2 ? ['482913'] : [], links: ['https://acme.example.test/invoices/1042'],
    encrypted: false, purge_at: m.folder === 'trash' ? NOW + 29 * DAY : null,
    ...shown,
    ...(headers ? { headers: [['Received', 'from mx1.example.test'], ['Message-ID', `<${String(m.message_id)}@example.test>`]] } : {}),
    ...newer,
    // With `arrivals`, as the API answers them: the address it was delivered to is lower case and without its +tag; a
    // catch-all name is also the reply's From (no stored address: no id); the alias is the reply's From by its id.
    ...(o.arrivals && !o.oldApi ? ({
      m0002: { delivered_to: `signups@${SUB.domain_name}`, reply_from: { address: `signups@${SUB.domain_name}`, address_id: id24('ad', 2), source: 'arrival' } },
      m0003: { delivered_to: `hello-desk@${SUB.domain_name}`, reply_from: { address: `hello-desk@${SUB.domain_name}`, address_id: null, source: 'catch_all' } },
      m0004: { delivered_to: 'alerts@ada.example.test', reply_from: { address: 'alerts@ada.example.test', address_id: null, source: 'catch_all' } },
      m0007: { delivered_to: `notes@${SUB.domain_name}`, reply_from: { address: `notes@${SUB.domain_name}`, address_id: null, source: 'catch_all' } },
    } as Record<string, W>)[String(m.message_id)] ?? {} : {}),
    ...(o.ccFirst && first ? { cc: ['lee@lab.example.test'] } : {}),
    ...(o.replyRefusedCc && first ? { cc: [REFUSED_CC] } : {}),
    ...(o.firstDetail && first ? o.firstDetail : {}),
    ...crafted,
    ...toAll,
    ...(o.clippedView && first ? { html_clipped: true } : {}),
    ...(o.forwardFileName !== undefined && first ? { has_attachments: true, attachments: [{ attachment_id: 'a1', filename: o.forwardFileName, content_type: 'application/pdf', size: 84_211, risk: 'none', inline: false }] } : {}),
    ...(o.sharedMessage && first ? { mailbox_id: MB_SHARED } : {}),
    ...(o.bigOriginal && first ? { size: 30 * 1024 * 1024 } : {}),
  };
}

/** The usage items the fake API answers (tests build a usage answer with one feature turned off from these). */
export const usageItems = (o: { sendsUsed?: number; mailboxesUsed?: number; mailboxesMax?: number; mode?: string; forwarding?: boolean; noUsed?: boolean; noDomains?: boolean; zeroAliases?: boolean } = {}): W[] => {
  const used = (k: string, n: number) => (o.noUsed ? {} : { used: n, source: k === 'max_aliases' ? 'custom' : 'plan' });
  return [
    { key: 'subdomain_granted', kind: 'feature', allowed: true },
    { key: 'max_mailboxes', kind: 'count', max: o.mailboxesMax ?? 10, ...used('max_mailboxes', o.mailboxesUsed ?? 3) },
    { key: 'max_base_addresses', kind: 'count', max: 3, ...used('max_base_addresses', 1) },
    { key: 'custom_domains_allowed', kind: 'feature', allowed: o.noDomains !== true },
    { key: 'max_custom_domains', kind: 'count', max: 5, ...used('max_custom_domains', 2) },
    { key: 'catch_all_allowed', kind: 'feature', allowed: true },
    { key: 'plus_addressing_allowed', kind: 'feature', allowed: true },
    { key: 'max_aliases', kind: 'count', max: o.zeroAliases ? 0 : 100, ...used('max_aliases', 2) },
    { key: 'max_throwaways', kind: 'count', max: 300, ...used('max_throwaways', 61) },
    { key: 'throwaways_per_day', kind: 'daily', max: 100, ...used('throwaways_per_day', 2) },
    { key: 'sending_mode', kind: 'enum', value: o.mode ?? 'full' },
    { key: 'sends_per_account_per_day', kind: 'daily', max: 500, ...used('sends_per_account_per_day', o.sendsUsed ?? 12), ...(o.noUsed ? {} : { effective_max: 100, ramp_next_at: NOW + 2 * DAY }) },
    // The API counts sends per mailbox in `mailboxes[]` (sends_today) and account storage not at all: no `used` here.
    { key: 'sends_per_mailbox_per_day', kind: 'daily', max: 250 },
    { key: 'recipients_per_message', kind: 'count', max: 25 },
    { key: 'max_message_size_mb', kind: 'bytes', max: 25 },
    { key: 'storage_per_mailbox_mb', kind: 'bytes', max: 2048 },
    { key: 'storage_per_account_mb', kind: 'bytes', max: 10240 },
    // The fast-reading space (a cache of recent mail): full is normal there, so the fixture shows it full.
    { key: 'mail_cache_mb', kind: 'bytes', max: 500, ...used('mail_cache_mb', 500) },
    { key: 'retention_days_max', kind: 'days', value: 'none' },
    { key: 'trash_days', kind: 'days', value: 30 },
    { key: 'max_hooks', kind: 'count', max: 20, ...used('max_hooks', 2) },
    { key: 'hook_calls_per_day', kind: 'daily', max: 10000, ...used('hook_calls_per_day', 37) },
    { key: 'ai_filter_allowed', kind: 'feature', allowed: true },
    { key: 'ai_filter_calls_per_day', kind: 'daily', max: 1000, ...used('ai_filter_calls_per_day', 5) },
    { key: 'forwarding_allowed', kind: 'feature', allowed: o.forwarding !== false },
    { key: 'max_forward_destinations', kind: 'count', max: 3, ...used('max_forward_destinations', 2) },
    { key: 'forwards_per_day', kind: 'daily', max: 100, ...used('forwards_per_day', 4) },
    { key: 'auto_reply_allowed', kind: 'feature', allowed: true },
    { key: 'sharing_allowed', kind: 'feature', allowed: true },
  ];
};

/** An account with a whole server, as the API gives it (plan `bare_metal`): the usage
 *  items with that plan's limits, the counts as they were. */
const WHOLE_SERVER: Readonly<Record<string, number>> = {
  max_mailboxes: 100, max_base_addresses: 10, max_custom_domains: 50, max_aliases: 1000, max_throwaways: 3000, throwaways_per_day: 500,
  sends_per_account_per_day: 2000, sends_per_mailbox_per_day: 1000, recipients_per_message: 50, storage_per_mailbox_mb: 10240, storage_per_account_mb: 102400,
  max_hooks: 100, hook_calls_per_day: 100000, ai_filter_calls_per_day: 10000, max_forward_destinations: 10, forwards_per_day: 1000, mail_cache_mb: 2048,
};
const wholeServerItems = (): W[] => usageItems().map((it) => {
  const max = WHOLE_SERVER[it.key as string];
  if (max === undefined) return it;
  const { effective_max: _start, ramp_next_at: _next, ...rest } = it;
  return { ...rest, max };
});

/** The counts of the usage items, taken from the lists the pages show, so Usage and a page never disagree. An item without a count
 *  (a key limited to one realm) stays without. */
const countedItems = (items: W[], w: Pick<World, 'addresses' | 'domains' | 'hooks' | 'destinations'>): W[] => {
  const addresses = (is: (a: W) => boolean): number => w.addresses.filter(is).length;
  const counts: Readonly<Record<string, number>> = {
    max_base_addresses: addresses((a) => a.domain === 'base'), max_aliases: addresses((a) => a.kind === 'alias'), max_throwaways: addresses((a) => a.kind === 'throwaway'),
    max_custom_domains: w.domains.length, max_hooks: w.hooks.length, max_forward_destinations: w.destinations.length,
  };
  return items.map((it) => { const n = counts[it.key as string]; return it.used === undefined || n === undefined ? it : { ...it, used: n }; });
};

/** What a plan below the paid ones changes in the usage items, as the API answers them: `no_server` is the receiving plan
 *  (one mailbox, one name on a Hoody domain, no subdomain, no sending, no forwarding or auto-reply; a free server's plan
 *  unlocks the mailbox count, the subdomain and sending), `free` the free server's plan (two mailboxes, five sends a
 *  day, five recipients). `zero`: a no-server plan whose mailbox ceiling is 0. `noUsed`: a key limited to one
 *  realm, told no counts and no unlocking plan. Every other item stays as usageItems gives it. */
const TIER_ITEMS: Record<'no_server' | 'free', (o: { zero?: boolean; sendsUsed?: number; mailboxesUsed?: number }) => Record<string, W>> = {
  no_server: (o) => ({
    subdomain_granted: { allowed: false, unlocked_by: 'free' },
    max_mailboxes: { max: o.zero ? 0 : 1, unlocked_by: 'free' },
    // One base name per mailbox here: in use once the mailbox is.
    max_base_addresses: { max: 1, used: Math.min(1, o.mailboxesUsed ?? 0), unlocked_by: 'paid' },
    custom_domains_allowed: { allowed: false, unlocked_by: 'paid' },
    max_custom_domains: { max: 0, used: 0, unlocked_by: 'paid' },
    sending_mode: { value: 'none', unlocked_by: 'free' },
    sends_per_account_per_day: { max: 0, used: 0, unlocked_by: 'free' },
    sends_per_mailbox_per_day: { max: 0, unlocked_by: 'free' },
    recipients_per_message: { max: 0, unlocked_by: 'free' },
    forwarding_allowed: { allowed: false, unlocked_by: 'paid' },
    max_forward_destinations: { max: 0, used: 0, unlocked_by: 'paid' },
    forwards_per_day: { max: 0, used: 0, unlocked_by: 'paid' },
    auto_reply_allowed: { allowed: false, unlocked_by: 'paid' },
  }),
  free: (o) => ({
    max_mailboxes: { max: 2, unlocked_by: 'paid' },
    custom_domains_allowed: { allowed: false, unlocked_by: 'paid' },
    max_custom_domains: { max: 0, used: 0, unlocked_by: 'paid' },
    sending_mode: { value: 'full' },
    sends_per_account_per_day: { max: 5, used: o.sendsUsed ?? 0, unlocked_by: 'paid' },
    sends_per_mailbox_per_day: { max: 5, unlocked_by: 'paid' },
    recipients_per_message: { max: 5, unlocked_by: 'paid' },
    forwarding_allowed: { allowed: false, unlocked_by: 'paid' },
    max_forward_destinations: { max: 0, used: 0, unlocked_by: 'paid' },
    forwards_per_day: { max: 0, used: 0, unlocked_by: 'paid' },
    auto_reply_allowed: { allowed: false, unlocked_by: 'paid' },
  }),
};
/** The usage items of the no-server or the free server's plan (TIER_ITEMS), from usageItems. */
export const tierItems = (tier: 'no_server' | 'free', o: { mailboxesUsed?: number; zero?: boolean; noUsed?: boolean; sendsUsed?: number } = {}): W[] => {
  const over = TIER_ITEMS[tier]({ ...o, mailboxesUsed: o.mailboxesUsed ?? 0 });
  return usageItems({ mailboxesUsed: o.mailboxesUsed ?? 0, noUsed: o.noUsed }).map((it) => {
    const k = String(it.key);
    const o2 = over[k];
    if (!o2) return it;
    // A plan's own daily count has no ramp of the paid plan's; a key limited to one realm is told no count and no unlock.
    const merged: W = { ...it, ...o2 };
    if (k === 'sends_per_account_per_day') {
      delete merged.effective_max;
      delete merged.ramp_next_at;
    }
    if (o.noUsed) {
      delete merged.used;
      delete merged.unlocked_by;
    }
    return merged;
  });
};

export interface Opts {
  /** The account has a whole server: the plan `bare_metal` with its limits. */
  readonly wholeServer?: boolean;
  /** The first email's AI filter and webhook decisions (the API's words: keep, spam, quarantine, delete, wake). */
  readonly decided?: { readonly ai: string; readonly hook: string };
  /** Fields laid over the first email's detail (m0001), as the API would answer them. */
  readonly firstDetail?: Readonly<Record<string, unknown>>;
  /** m0001's formatted view is shortened (a very long email): the detail says html_clipped. */
  readonly clippedView?: boolean;
  /** Three more conversations at the top of the main Inbox (convoMessages): a one-word email with Ada's own reply, a
   *  thread of seven and a long formatted newsletter. A reply sent here lands in its conversation as a Sent email. */
  readonly conversations?: boolean;
  /** Mail of more than 200 accounts is shared with this person: a list without mailbox_id answers 400
   *  MAIL_LIST_CHOOSE_MAILBOX. */
  readonly chooseMailbox?: boolean;
  /** The first page of a list comes back with no rows and a next cursor (the API read only so far). */
  readonly shortFirstPage?: boolean;
  /** Emails sent today (the daily count): a refused send at the limit reads it full. */
  readonly sendsUsed?: number;
  readonly empty?: boolean;
  readonly noAccount?: boolean;
  /** Not on the activation pilot: no domain is offered (empty list) and activate answers 403 MAIL_PLATFORM_DOMAIN_NOT_AVAILABLE. */
  readonly notPilot?: boolean;
  readonly mailboxesFull?: boolean;
  /** The account holds no server: the receiving no-server plan (one mailbox, receive only; a free server's plan unlocks
   *  more mailboxes and sending). 'zero': its mailbox ceiling is 0. */
  readonly noServer?: boolean | 'zero';
  /** The account's plan is the free server's (two mailboxes, five sends a day, five recipients). */
  readonly freeTier?: boolean;
  /** Only Ada's main mailbox (one mailbox: the no-server plan at its ceiling). */
  readonly solo?: boolean;
  readonly suspended?: boolean;
  /** With `suspended`: the hold's reason (default auto_bounce; pool_low: the send pool's low-pool pause). */
  readonly holdReason?: string;
  /** Hoody's own stop of everybody's outgoing email: the usage read says held (`kill_switch`, the word it also uses for
   *  a stop of this account alone), forwarding is paused with it, and the account's own read has no hold. */
  readonly pausedForAll?: boolean;
  /** Ada's work mailbox is being deleted: it can be restored for six more days. */
  readonly workDeleting?: boolean;
  /** An editor with no mailbox of their own: only the shared alerts@ mailbox (Work on). Use with `editor` (its mail reads as the main mailbox's). */
  readonly sharedOnly?: boolean;
  /** The account is frozen: mail reads, writes are off. */
  readonly frozen?: boolean;
  readonly notEntitled?: boolean;
  readonly forwardingOff?: boolean;
  readonly send?: 'ok' | 'lost' | 'lostApplied' | readonly [number, string];
  readonly create?: 'ok' | 'lost' | readonly [number, string];
  readonly hookTestFails?: boolean;
  /** An auto-reply that is on, and whose message is changed somewhere else once this page has read it. */
  readonly autoReplyMoved?: boolean;
  /** A save of a mailbox's settings gets no answer, and is not stored. */
  readonly settingLost?: boolean;
  readonly domainFailing?: boolean;
  /** The custom domain is paused by support: its page says so and carries the way to them. */
  readonly domainSuspended?: boolean;
  readonly fwdPaused?: boolean;
  readonly member?: boolean;
  readonly shared?: boolean;
  /** The shared mailbox is one this person may send from but does not own. */
  readonly editor?: boolean;
  readonly realmLimited?: boolean;
  readonly near?: boolean;
  /** The server has no image proxy: usage says so and a formatted view with pictures is refused. */
  readonly noImageProxy?: boolean;
  /** Webhooks to computers are switched off for now (usage says so). */
  readonly computerHooksOff?: boolean;
  readonly laterPageFails?: boolean;
  /** Every later page answers 422 INVALID_CURSOR (the mailbox set changed while paging). */
  readonly cursorGone?: boolean;
  /** m0001 is mail with a Reply-To other than its From, the From also in To, and own, tagged and repeated names in Cc. */
  readonly craftedReply?: boolean;
  /** m0001 also went to a colleague (Cc lee@lab.example.test): its Reply all reaches someone its Reply does not. */
  readonly ccFirst?: boolean;
  /** m0001 came to a catch-all name on the owner's own domain. */
  readonly catchAllReply?: boolean;
  /** With `catchAllReply`: the catch-all name is also in m0001's To beside another person, and in its Cc with a +tag
   *  ('alone': the catch-all name is m0001's only To, and there is no Cc). */
  readonly catchAllToAll?: boolean | 'alone';
  /** m0001 came to the stored alias signups@ (the reply's From is that address, by its id). */
  readonly arrivalReply?: boolean;
  /** Received mail reached Ada elsewhere than her main address: m0002 (+signups) her alias signups@ as signups+signups@, m0003 a
   *  catch-all name on her subdomain, m0004 a catch-all name on ada.example.test (whose catch-all is then on, to her main
   *  mailbox), m0006 a list address on another domain first and hers second, m0007 (+github) a +tag form of a catch-all
   *  name on her subdomain; m0001 (+github) came to her main address's +github form. The catch-all ones name the address
   *  they were delivered to and reply from it; the alias's reply is from it. Off: every received email went to her main
   *  address. */
  readonly arrivals?: boolean;
  /** Ada's mailboxes have only their main addresses (no alias, no throwaway) and no catch-all is on: no email can
   *  have reached her anywhere else, so the list shows no To column. */
  readonly soleAddresses?: boolean;
  /** With `catchAllReply`: the catch-all is switched off after the reply opened, so the first send is refused (From changed). */
  readonly catchAllOffAtSend?: boolean;
  /** The plan allows no aliases at all (a ceiling of zero, not "no limit"). */
  readonly zeroAliases?: boolean;
  /** The attachment's name is longer than a saved name may be, and ends in a risky extension. */
  readonly oddAttachment?: boolean;
  /** m0001 carries one file under this name (as it came, any characters). */
  readonly forwardFileName?: string;
  /** m0001's detail is in the shared mailbox (alerts@). */
  readonly sharedMessage?: boolean;
  /** m0001 is 30 MB, over a 25 MB plan's size limit. */
  readonly bigOriginal?: boolean;
  /** The owner on a realm host: in one realm, domains answer name, state and the catch-all fields only (in All realms,
   *  the whole answer); the domains are in the realm. */
  readonly reducedDomains?: boolean;
  /** An API that does not answer reply_from, delivered_to or the sender confirmation yet. */
  readonly oldApi?: boolean;
  /** The outgoing AI filter allowance is used up: a new email is answered blocked, with that block reason. */
  readonly aiQuota?: boolean;
  /** m0001's reply From cannot be worked out by the server (reply_from null, reply_from_unavailable). */
  readonly replyFromUnknown?: boolean;
  /** A Reply all naming the plain reply's From is always refused (From changed): its audience gives the server another From. */
  readonly replyAllFromDiffers?: boolean;
  /** m0001 has a Cc the API can't send to (REFUSED_CC): a Reply all is refused for it (400 VALIDATION_ERROR naming it). */
  readonly replyRefusedCc?: boolean;
}
/** An address the API can't send to (an apostrophe), as a Cc of m0001 under `replyRefusedCc`. */
const REFUSED_CC = "o'neil@lab.example.test";

/** The reduced view a realm host gets of its own domains (the owner's view: the only one the API serves a domain's
 *  owner on a realm host, whether the session is a key pinned to the realm or a whole-account one that picked it). */
const ownerReduced = (d: W): W => ({ id: d.id, name: d.name, state: d.state, catch_all_enabled: d.catch_all_enabled, catch_all_mailbox_id: d.catch_all_mailbox_id });

function freshWorld(o: Opts): World {
  // A domain the realm host answers is one of that realm's (the API checks the membership); elsewhere they are in none.
  const domainRealms: string[] = o.reducedDomains ? [REALM] : [];
  const planned = o.empty || o.noAccount ? [] : o.sharedOnly ? [
    mailbox(MB_SHARED, `alerts@${PD_TWO.name}`, { display_name: 'Alerts', role: 'edit', realm_ids: [REALM], project_id: PROJECT_SHARED }),
  ] : o.solo ? [
    mailbox(MB_MAIN, `${USER}@${PD_MAIN.name}`, { is_default: true, unread: { inbox: 2, held: 1, spam: 1 } }),
  ] : [
    mailbox(MB_MAIN, `${USER}@${PD_MAIN.name}`, { is_default: true, subdomain: SUB, unread: { inbox: 2, held: 1, spam: 1 } }),
    mailbox(MB_WORK, `work@${SUB.domain_name}`, { display_name: 'Ada at work', unread: { inbox: 1, held: 0, spam: 0 }, storage: { used_bytes: o.near ? 1_990_000_000 : 64_000_000, max_bytes: 2048 * 1024 * 1024, as_of: NOW }, ...(o.workDeleting ? { state: 'deleting', restore_until: NOW + 6 * DAY, restorable: true } : {}) }),
    mailbox(MB_SHARED, `alerts@${PD_TWO.name}`, { display_name: 'Alerts', role: o.member ? 'read' : o.editor ? 'edit' : 'owner', realm_ids: [REALM], project_id: o.shared || o.member ? PROJECT_SHARED : null }),
  ];
  // The plan's size of a mailbox stands on the mailbox itself: Usage, the lists and its own page read the same number.
  const mailboxes = o.wholeServer ? planned.map((m) => ({ ...m, storage: { ...(m.storage as W), max_bytes: WHOLE_SERVER.storage_per_mailbox_mb! * 1024 * 1024 } })) : planned;
  const everyAddress: W[] = o.empty || o.noAccount ? [] : [
    { id: id24('ad', 1), mailbox_id: MB_MAIN, address: `${USER}@${PD_MAIN.name}`, domain: 'base', platform_domain_id: PD_MAIN.id, domain_id: null, kind: 'primary', generated: false, note: null, state: 'active', expires_at: null, created_at: NOW - 40 * DAY },
    { id: id24('ad', 2), mailbox_id: MB_MAIN, address: `signups@${SUB.domain_name}`, domain: 'subdomain', platform_domain_id: PD_MAIN.id, domain_id: null, kind: 'alias', generated: false, note: 'Sign-ups', state: 'active', expires_at: null, created_at: NOW - 20 * DAY },
    { id: id24('ad', 3), mailbox_id: MB_MAIN, address: `quiet-otter-4821@${SUB.domain_name}`, domain: 'subdomain', platform_domain_id: PD_MAIN.id, domain_id: null, kind: 'throwaway', generated: true, note: 'Newsletter sign-up', state: 'active', expires_at: NOW + 6 * DAY, created_at: NOW - DAY },
    { id: id24('ad', 4), mailbox_id: MB_WORK, address: `invoices@${SUB.domain_name}`, domain: 'subdomain', platform_domain_id: PD_MAIN.id, domain_id: null, kind: 'alias', generated: false, note: null, state: 'paused', expires_at: null, created_at: NOW - 9 * DAY },
    // The shared mailbox's own address: with it the mailbox's PGP keys can be added for an address, as on a real account.
    { id: id24('ad', 5), mailbox_id: MB_SHARED, address: `alerts@${PD_TWO.name}`, domain: 'base', platform_domain_id: PD_TWO.id, domain_id: null, kind: 'primary', generated: false, note: null, state: 'active', expires_at: null, created_at: NOW - 30 * DAY },
    // Sixty sign-up throwaways (more than one page of the table).
    ...manyNames(60, 7).map((n, i) => ({
      id: id24('ad', 100 + i), mailbox_id: MB_MAIN, address: `${n.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${4100 + i}@${SUB.domain_name}`, domain: 'subdomain', platform_domain_id: PD_MAIN.id, domain_id: null,
      kind: 'throwaway', generated: true, note: i % 3 === 0 ? 'Newsletter' : null, state: i % 7 === 0 ? 'paused' : 'active', expires_at: null, created_at: NOW - (i + 2) * DAY,
    })),
  ];
  // `solo`: only the main mailbox and its own base address (no subdomain on the no-server plan).
  const addresses = o.solo ? everyAddress.filter((a) => a.mailbox_id === MB_MAIN && a.domain === 'base') : o.soleAddresses ? everyAddress.filter((a) => a.kind === 'primary') : everyAddress;
  return {
    account: o.noAccount ? { state: 'none' } : {
      state: o.frozen ? 'frozen' : 'active', subdomain: o.empty || o.solo ? null : SUB, subdomain_catch_all: o.soleAddresses !== true, default_mailbox_id: o.empty ? null : MB_MAIN,
      sending_state: o.suspended ? 'held' : 'ok', holds: o.suspended ? [{ reason_code: o.holdReason ?? 'auto_bounce', scope: 'send', since: NOW - 3 * HOUR }] : [], subdomain_changed_at: NOW - 40 * DAY, created_at: NOW - 40 * DAY,
    },
    mailboxes,
    addresses,
    messages: o.empty || o.noAccount ? [] : [...(o.conversations ? convoMessages() : []), ...makeMessages(120, o.arrivals === true)].filter((m) => !o.solo || m.mailbox_id === MB_MAIN),
    sends: o.empty ? [] : [
      // The preview's first two Sent emails: one delivered, one that still waits at an address.
      ...(FRAMES || o.aiQuota ? [] : [
        { id: id24('5e', 12), mailbox_id: MB_MAIN, kind: 'compose', state: 'sent', unconfirmed: false, block_reason: null, recipient_count: 1, size_bytes: 4_500, created_at: NOW - 9 * HOUR, updated_at: NOW - 9 * HOUR, recipients: [{ idx: 0, role: 'to', domain: 'acme.example.test', status: 'sent', internal: false, smtp_enhanced: '2.0.0', attempts: 1, next_attempt_at: null, address: 'billing@acme.example.test' }] },
        { id: id24('5e', 23), mailbox_id: MB_MAIN, kind: 'compose', state: 'deferred', unconfirmed: false, block_reason: null, recipient_count: 2, size_bytes: 4_500, created_at: NOW - 17 * HOUR, updated_at: NOW - 30 * MIN, recipients: [{ idx: 0, role: 'to', domain: 'acme.example.test', status: 'sent', internal: false, smtp_enhanced: '2.0.0', attempts: 1, next_attempt_at: null, address: 'team@acme.example.test' }, { idx: 1, role: 'to', domain: 'lab.example.test', status: 'deferred', internal: false, smtp_enhanced: '4.2.0', attempts: 2, next_attempt_at: NOW + 20 * MIN, address: 'lee@lab.example.test' }] },
      ]),
      { id: id24('5e', 11), mailbox_id: MB_MAIN, kind: 'compose', state: 'sent', unconfirmed: false, block_reason: null, recipient_count: 1, size_bytes: 5_200, created_at: NOW - 2 * HOUR, updated_at: NOW - 2 * HOUR, recipients: [{ idx: 0, role: 'to', domain: 'acme.example.test', status: 'sent', internal: false, smtp_enhanced: '2.0.0', attempts: 1, next_attempt_at: null, address: 'billing@acme.example.test' }] },
      { id: id24('5e', 22), mailbox_id: MB_MAIN, kind: 'reply', state: 'deferred', unconfirmed: false, block_reason: null, recipient_count: 1, size_bytes: 3_900, created_at: NOW - HOUR, updated_at: NOW - 30 * MIN, recipients: [{ idx: 0, role: 'to', domain: 'lab.example.test', status: 'deferred', internal: false, smtp_enhanced: '4.2.0', attempts: 2, next_attempt_at: NOW + 20 * MIN, address: 'reports@lab.example.test' }] },
      // The first Sent email's send, refused by the AI filter's daily allowance (state sendAiQuota).
      ...(o.aiQuota ? [{ id: id24('5e', 12), mailbox_id: MB_MAIN, kind: 'compose', state: 'blocked', unconfirmed: false, block_reason: 'ai_filter:ai_filter_quota', recipient_count: 1, size_bytes: 4_500, created_at: NOW - 3 * HOUR, updated_at: NOW - 3 * HOUR, recipients: [] }] : []),
    ],
    domains: o.empty || o.notEntitled ? [] : [
      // One of each state a person meets while setting up, so the list and every domain page show without a flag:
      // active (every record found), pending_proof (the ownership record not found yet), verified with the MX values
      // wrong (mail.example.test, see SEEN), verified with mail found but the signing records missing
      // (news.example.test); failing (was active, a record went missing) and suspended are the domainFailing and
      // domainSuspended states.
      { id: id24('d0', 1), name: 'ada.example.test', name_unicode: 'ada.example.test', state: o.domainSuspended ? 'suspended' : o.domainFailing ? 'failing' : 'active', review: null, mx_state: o.domainFailing ? 'missing' : 'ok', dkim_state: 'ok', catch_all_enabled: o.arrivals === true, catch_all_mailbox_id: o.arrivals === true ? MB_MAIN : null, realm_ids: domainRealms, last_check_at: NOW -HOUR, next_check_at: NOW + 23 * HOUR, created_at: NOW - 30 * DAY, revision: 3 },
      { id: id24('d0', 2), name: 'my-app.example.test', name_unicode: 'my-app.example.test', state: 'pending_proof', review: null, mx_state: 'missing', dkim_state: 'missing', catch_all_enabled: false, catch_all_mailbox_id: null, realm_ids: domainRealms, last_check_at: NOW -10 * MIN, next_check_at: NOW + 50 * MIN, created_at: NOW - DAY, revision: 1 },
      { id: id24('d0', 3), name: 'mail.example.test', name_unicode: 'mail.example.test', state: 'verified', review: null, mx_state: 'missing', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null, realm_ids: domainRealms, last_check_at: NOW -2 * HOUR, next_check_at: NOW + 4 * HOUR, created_at: NOW - 3 * DAY, revision: 2 },
      { id: id24('d0', 4), name: 'news.example.test', name_unicode: 'news.example.test', state: 'verified', review: null, mx_state: 'ok', dkim_state: 'missing', catch_all_enabled: false, catch_all_mailbox_id: null, realm_ids: domainRealms, last_check_at: NOW -30 * MIN, next_check_at: NOW + 30 * MIN, created_at: NOW - 2 * DAY, revision: 2 },
    ],
    hooks: o.empty ? [] : [
      ...(FRAMES ? [] : [{ id: id24('40', 3), kind: 'incoming', target_kind: 'computer', url: null, computer_id: fixtureWorld.computers[0]!.id, port: 3000, path: '/mail', mailbox_ids: [MB_MAIN], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'h2Lm', created_at: NOW - 12 * DAY, updated_at: NOW - 12 * DAY }]),
      { id: id24('40', 1), kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 9 * DAY, updated_at: NOW - 9 * DAY },
      { id: id24('40', 2), kind: 'incoming_strict', target_kind: 'computer', url: null, computer_id: id24('c0', 99) /* gone: no computer has this id */, port: 8080, path: '/mail', mailbox_ids: [MB_WORK], timeout_ms: 3000, on_timeout: 'tempfail', state: 'paused', pause_reason: 'target_gone', fail_streak: 0, secret_last4: 'P9aa', created_at: NOW - 3 * DAY, updated_at: NOW - DAY },
    ],
    deliveries: Array.from({ length: 8 }, (_, i) => ({ delivery_id: id24('dd', i + 1), at: NOW - i * HOUR, outcome: i === 2 ? 'timeout' : 'ok', http_status: i === 2 ? null : 200, latency_ms: 120 + i * 7, decision: 'keep', message_ref: null, attempt: 1, test: i === 0 })),
    rules: o.empty ? [] : [
      { id: id24('70', 1), mailbox_id: null, list: 'block', match: 'domain', value: 'spam.example.test', note: null, created_at: NOW - 12 * DAY },
      { id: id24('70', 2), mailbox_id: MB_MAIN, list: 'allow', match: 'address', value: 'billing@acme.example.test', note: 'Invoices', created_at: NOW - 4 * DAY },
    ],
    optouts: [{ id: id24('0e', 1), recipient_masked: 'r•••@example.test', source: 'one_click', created_at: NOW - 5 * DAY }, { id: id24('0e', 2), recipient_masked: 'o•••@example.test', source: 'owner', created_at: NOW - DAY }],
    destinations: o.empty ? [] : [
      { id: id24('de', 1), address: 'ada@example.com', state: o.fwdPaused ? 'paused_bounce' : 'confirmed', pause_reason: o.fwdPaused ? 'bounce' : null, confirm_sends: 1, last_confirm_at: NOW - 5 * DAY, created_at: NOW - 6 * DAY, updated_at: NOW - (o.fwdPaused ? DAY : 5 * DAY) },
      { id: id24('de', 2), address: 'backup@example.test', state: 'pending', pause_reason: null, confirm_sends: 1, last_confirm_at: NOW - HOUR, created_at: NOW - HOUR, updated_at: NOW - HOUR },
    ],
    fwdRules: o.empty ? [] : [
      { id: id24('f0', 1), source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: [id24('de', 1)], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: o.fwdPaused ? 'paused' : 'active', paused_destination_ids: o.fwdPaused ? [id24('de', 1)] : [], created_at: NOW - 5 * DAY, updated_at: NOW - 5 * DAY },
    ],
    autoReply: { enabled: o.autoReplyMoved === true, subject: o.autoReplyMoved ? 'Away' : '', body_text: o.autoReplyMoved ? 'Back soon' : '', starts_at: null, ends_at: null, once_per_sender_days: 7, updated_at: null },
    // The API's key rows carry no user ids.
    pgpKeys: o.empty ? [] : [{ id: id24('9e', 1), address_id: id24('ad', 1), fingerprint: '3F2A9C0B7D1E4F6A8B2C5D9E0F1A2B3C4D5E6F70', wkd_published: true, created_at: NOW - 7 * DAY }],
    exports: o.empty ? [] : [
      { id: id24('e0', 1), mailbox_id: MB_MAIN, state: 'ready', size_bytes: 1_400_000, expires_at: Math.floor(Date.now() / 1000) + 20 * HOUR, created_at: NOW - 4 * HOUR }, // expiry from the real clock: the page reads a past expiry as expired
    ],
    receipts: new Map(),
    sentWords: new Map(),
    // The API's own project colour (its answer requires one); the mail page never draws it.
    projects: fixtureWorld.projects.map((p) => ({ id: p.id, user_id: ME, alias: p.name, color: '#3B82F6', created_at: iso(NOW - 60 * DAY), updated_at: iso(NOW - 60 * DAY), is_default: p.is_default === true, realm_ids: [p.realm] })),
    // The project's people, whether or not a mailbox is shared with it yet (Share lists them before it confirms).
    members: {
      [PROJECT_SHARED]: [memberRow(PROJECT_SHARED, 1, MEMBER_NAMES[0]!, 'delete'), memberRow(PROJECT_SHARED, 2, MEMBER_NAMES[1]!, 'edit'), memberRow(PROJECT_SHARED, 3, MEMBER_NAMES[2]!, 'read')],
    },
  };
}

/** How often the account settings were answered, for tests that prove a read is never made. */
export const served = { account: 0, /** The body of the last reply the fake API took. */ reply: null as unknown, /** The 2FA codes the last account, domain and address writes carried. */ otp: [] as unknown[], /** The bodies of the key adds the fake API took. */ pgpAdd: [] as unknown[], /** How many replies were refused as From changed. */ refusedReplies: 0 };

/** A new terminal session starts (term/app/boot.ts, through app/fixtures.ts resetFixtureServers): this fake server
 *  forgets what it took. Every field of `served` goes back to its start in place, so a module that holds the object sees
 *  it (pages/fixture-memory.term.test.ts). */
export function resetFixtureServer(): void {
  served.account = 0;
  served.reply = null;
  served.otp.length = 0;
  served.pgpAdd.length = 0;
  served.refusedReplies = 0;
}

const ok = (data: unknown, status = 200) => ({ status, body: { statusCode: status, message: 'OK', data } });
const notFound = () => answers.refused(404, 'NOT_FOUND');
const tail = (path: string, n = 1) => decodeURIComponent(path.split('/').slice(-n)[0] ?? '');

/** The fake API over one world. Every rule shares the world; the first read of the account in a render starts it again.
 *  Tests build their own with options no state offers (`rules: world({ craftedReply: true })`). */
export function world(o: Opts = {}): FixtureRule[] {
  let w = freshWorld(o);
  /** The catch-all name is switched off while a reply is open (`catchAllOffAtSend`): the server's From at send time is the main address. */
  let catchGone = false;
  const visible = () => w.mailboxes.filter((m) => !o.realmLimited || (m.realm_ids as string[]).includes(REALM));
  /** `reducedDomains` answers the owner's reduced view only where a realm host would: in one realm, not in All realms
   *  (so Show all realms leads to the full page, as the API does). */
  const reducedHere = (): boolean => o.reducedDomains === true && capture().realm !== 'all';
  /** A live mailbox's address sits on the claimed subdomain (a rename or removal must then say with_mailboxes). */
  const subdomainInUse = (): boolean => {
    const sd = (w.account.subdomain as { domain_name?: string } | null)?.domain_name;
    return !!sd && w.mailboxes.some((m) => m.state === 'active' && String(m.address ?? '').endsWith(`@${sd}`));
  };
  /** A mailbox shared with a project: mail pointed at it needs the second factor. */
  const sharedMailbox = (id: unknown): boolean => typeof id === 'string' && w.mailboxes.some((m) => m.id === id && typeof m.project_id === 'string');
  /** The 2FA step-up core asks for: OTP_REQUIRED until the body carries the fixture code. */
  const gated = (r: FixtureRequest, run: () => ReturnType<typeof ok>) => (otpGate(run) as (rq: FixtureRequest) => ReturnType<typeof ok>)(r);
  const page = <T>(list: T[], cursor: string | undefined, size = 50) => {
    const start = cursor ? Number(cursor) || 0 : 0;
    const items = list.slice(start, start + size);
    return { items, next_cursor: start + size < list.length ? String(start + size) : null };
  };
  // A send refused for the day's count: the count the next usage read answers is full (the send elsewhere used it up).
  let sendsFull = false;
  const write = (mode: Opts['send'] | Opts['create'] | undefined, apply: () => unknown, status = 200) => {
    const m = mode ?? 'ok';
    if (m !== 'ok' && m !== 'lost' && m !== 'lostApplied' && m[1] === 'MAIL_SEND_LIMIT_REACHED') sendsFull = true;
    if (m === 'lost') return answers.pending5xx();
    if (m === 'lostApplied') {
      apply();
      return answers.pending5xx();
    }
    if (m !== 'ok') return answers.refused(m[0], m[1]);
    return ok(apply(), status);
  };
  const receipt = (r: FixtureRequest, route: string, idOf: () => string) => {
    const k = r.idem;
    const made = idOf();
    if (k) w.receipts.set(`${route}:${k}`, made);
    return made;
  };
  const list = (r: FixtureRequest) => {
    const qy = r.query;
    let ms = w.messages.filter((m) => m.folder === (qy.folder ?? 'inbox'));
    if (qy.mailbox_id) ms = ms.filter((m) => m.mailbox_id === qy.mailbox_id);
    if (qy.tag) ms = ms.filter((m) => m.tag === qy.tag);
    if (qy.unread === 'true') ms = ms.filter((m) => m.unread === true);
    if (qy.has_attachments === 'true') ms = ms.filter((m) => m.has_attachments === true);
    if (qy.from) ms = ms.filter((m) => `${String(m.from)} ${String(m.from_name)}`.toLowerCase().includes(qy.from!.toLowerCase()));
    if (qy.since) ms = ms.filter((m) => Number(m.received_at) >= Number(qy.since));
    if (qy.before) ms = ms.filter((m) => Number(m.received_at) < Number(qy.before));
    if (qy.q) ms = ms.filter((m) => `${String(m.subject)} ${String(m.from)} ${String(m.from_name)}`.toLowerCase().includes(qy.q!.toLowerCase()));
    return ms;
  };
  const summary = () => {
    // A shared-only editor's summary lists none of theirs, as the API's (it counts the person's own mailboxes).
    const mbs = visible().filter((m) => !o.sharedOnly || m.role === 'owner').map((m) => ({ id: m.id, address: m.address, unread: FRAMES ? m.unread : { ...(m.unread as W), held: w.messages.filter((x) => x.mailbox_id === m.id && x.folder === 'held').length } }));
    return {
      mailboxes: mbs, unread_total: mbs.reduce((n, m) => n + Number((m.unread as W).inbox), 0), sending_state: o.suspended || o.pausedForAll ? 'held' : 'ok',
      forwarding_paused: o.fwdPaused === true || o.pausedForAll === true, domains_failing: o.domainFailing ? 1 : 0, poll_seconds: 60, ...(o.realmLimited ? {} : { sends_today: 12, sends_max: 100 }),
    };
  };
  return [
    reply(routes.account, (r) => {
      if (r.n === 1) {
        w = freshWorld(o);
        // A new render opens its reply again with the catch-all on: its first send is refused once more.
        catchGone = false;
        // And the day's count starts as the state says: a refusal in an earlier render does not carry over.
        sendsFull = false;
      }
      served.account += 1;
      return ok(w.account);
    }),
    reply(mailSummaryRoute, () => ok(summary())),
    reply(routes.usage, () => {
      // The account's own mailboxes (the usage answer counts and lists only the caller's own).
      const ownCount = visible().filter((m) => m.role === 'owner').length;
      const lower = o.noServer ? 'no_server' as const : o.freeTier ? 'free' as const : null;
      return ok({
        ...(o.realmLimited ? {} : { tier: lower ?? (o.wholeServer ? 'bare_metal' : 'paid') }), resets_at: NOW + 15 * HOUR,
        // The API names the plan that unlocks a limit: on the no-server plan, a free server's for mailboxes and sending.
        items: lower
          ? tierItems(lower, { mailboxesUsed: ownCount, zero: o.noServer === 'zero', noUsed: o.realmLimited === true, sendsUsed: sendsFull ? 5 : o.sendsUsed })
          : countedItems(o.wholeServer ? wholeServerItems() : usageItems({ sendsUsed: sendsFull ? 100 : o.sendsUsed, mailboxesUsed: o.mailboxesFull ? 10 : visible().length, mode: o.notEntitled ? 'none' : 'full', forwarding: !o.forwardingOff, noUsed: o.realmLimited === true, noDomains: o.notEntitled === true, zeroAliases: o.zeroAliases }), w),
        sending: { mode: o.notEntitled || o.noServer ? 'none' : 'full', state: o.suspended || o.pausedForAll ? 'held' : 'ok', ...(o.suspended ? { reason_code: o.holdReason ?? 'auto_bounce' } : o.pausedForAll ? { reason_code: 'kill_switch' } : {}), external_available: true },
        forwarding: { available: o.forwardingOff ? 'off' : 'on' }, hooks: { computer_targets_available: !o.computerHooksOff }, image_proxy: !o.noImageProxy, ai_filter: { available: true },
        mailboxes: visible().filter((m) => !lower || m.role === 'owner').map((m) => ({ id: m.id, address: m.address, storage_used_bytes: (m.storage as W).used_bytes, storage_max_bytes: (m.storage as W).max_bytes, sends_today: lower === 'free' ? Math.min(4, o.sendsUsed ?? 0) : lower ? 0 : 4, sends_max: lower === 'free' ? 5 : lower ? 0 : o.wholeServer ? 1000 : 250 })),
      });
    }),
    reply(routes.platformDomains, () => (o.notPilot ? ok({ items: [] }) : ok({ items: [
      { id: PD_MAIN.id, name: PD_MAIN.name, is_default: true, subdomains: true, usable: true },
      // A key limited to one realm is never told the plan detail: `unavailable` in place of `tier`.
      { id: PD_TWO.id, name: PD_TWO.name, is_default: false, subdomains: false, usable: !o.notEntitled && !o.realmLimited, ...(o.notEntitled ? { reason: 'tier' } : o.realmLimited ? { reason: 'unavailable' } : {}) },
    ] }))),
    reply(routes.mailboxes, (r) => ok(page(visible(), r.query.cursor))),
    reply(routes.mailbox, (r) => {
      const m = w.mailboxes.find((x) => x.id === tail(r.path));
      return m ? ok(m) : notFound();
    }),
    reply(routes.addresses, (r) => ok(page(w.addresses.filter((a) => (!r.query.mailbox_id || a.mailbox_id === r.query.mailbox_id) && (r.query.state ? a.state === r.query.state : a.state !== 'burned')), r.query.cursor))),
    reply(routes.addressCheck, (r) => {
      const lp = r.query.local_part ?? '';
      // The API's reasons: protected_name, unavailable (neutral), lookalike, retired_own, not_allowed.
      if (lp === 'admin' || lp === 'postmaster') return ok({ available: false, reason: 'protected_name' });
      if (lp === 'ada' || w.addresses.some((a) => String(a.address).startsWith(lp + '@'))) return ok({ available: false, reason: 'unavailable' });
      if (lp === 'hoodv') return ok({ available: false, reason: 'lookalike' });
      if (lp === 'oldsignups') return ok({ available: false, reason: 'retired_own' });
      return ok({ available: true });
    }),
    reply(routes.subdomainCheck, (r) => ok(r.query.label === 'taken' ? { available: false, reason: 'unavailable' } : { available: true })),
    // The API reads one mailbox's tags: a read without mailbox_id is refused, as the API does.
    reply(routes.tags, (r) => (!r.query.mailbox_id ? answers.refused(400, 'VALIDATION_ERROR') : ok({ mailbox_id: r.query.mailbox_id, items: [{ tag: 'github', count: 20 }, { tag: 'signups', count: 20 }, { tag: 'news', count: 20 }], next_cursor: null }))),
    reply(routes.fromCheck, (r) => ok(r.query.local_part === 'billing' ? { sendable: false, reason: 'not_owned' } : { sendable: true, address: `${r.query.local_part ?? USER}@${r.query.domain ?? SUB.domain_name}` })),
    reply(routes.receipt, (r) => {
      const made = w.receipts.get(`${r.query.route ?? ''}:${r.query.key ?? ''}`);
      return made ? ok({ resource_id: made, created_at: NOW }) : notFound();
    }),
    reply(routes.messages, (r) => (o.chooseMailbox && !r.query.mailbox_id ? answers.refused(400, 'MAIL_LIST_CHOOSE_MAILBOX') : o.shortFirstPage && !r.query.cursor ? ok({ items: [], next_cursor: 'short1' }) : o.shortFirstPage && r.query.cursor === 'short1' ? ok(page(list(r), undefined)) : o.laterPageFails && r.query.cursor ? answers.refused(500, 'SERVER_ERROR') : o.cursorGone && r.query.cursor ? answers.refused(422, 'INVALID_CURSOR') : ok(page(list(r), r.query.cursor)))),
    reply(routes.threads, (r) => {
      if (o.chooseMailbox && !r.query.mailbox_id) return answers.refused(400, 'MAIL_LIST_CHOOSE_MAILBOX');
      if (o.shortFirstPage && !r.query.cursor) return ok({ items: [], next_cursor: 'short1' });
      const cur = o.shortFirstPage && r.query.cursor === 'short1' ? undefined : r.query.cursor;
      if (o.laterPageFails && r.query.cursor) return answers.refused(500, 'SERVER_ERROR');
      if (o.cursorGone && r.query.cursor) return answers.refused(422, 'INVALID_CURSOR');
      const ms = list(r);
      const byThread = new Map<string, W[]>();
      for (const m of ms) byThread.set(`${String(m.mailbox_id)}/${String(m.thread_id)}`, [...(byThread.get(`${String(m.mailbox_id)}/${String(m.thread_id)}`) ?? []), m]);
      // As the server answers it: subject and participants from the oldest emails, number, time and files over all folders,
      // unread in the asked one only. So a conversation with a reply never has its newest email's subject, sender and time.
      const threads = [...byThread.values()].map((g) => {
        const all = w.messages.filter((m) => m.mailbox_id === g[0]!.mailbox_id && m.thread_id === g[0]!.thread_id).sort((a, b) => Number(a.received_at) - Number(b.received_at));
        return {
          mailbox_id: g[0]!.mailbox_id, thread_id: g[0]!.thread_id, subject: all[0]!.subject, participants: [...new Set(all.map((m) => String(m.from)))],
          message_count: all.length, unread_count: g.filter((m) => m.unread === true).length, last_at: all[all.length - 1]!.received_at, has_attachments: all.some((m) => m.has_attachments === true),
        };
      });
      return ok(page(threads, cur));
    }),
    reply(routes.thread, (r) => {
      const [mb, , tid] = r.path.split('/').slice(-3);
      const ms = w.messages.filter((m) => m.mailbox_id === mb && m.thread_id === tid).sort((a, b) => Number(a.received_at) - Number(b.received_at));
      return ms.length ? ok({ items: ms, next_cursor: null }) : notFound();
    }),
    reply(routes.message, (r) => {
      const [mb, , mid] = r.path.split('/').slice(-3);
      // The editor's shared mailbox holds the same mail as the main one (a test of sending from it).
      const m = w.messages.find((x) => (x.mailbox_id === mb || (o.editor && mb === MB_SHARED && x.mailbox_id === MB_MAIN)) && x.message_id === mid);
      const box = w.mailboxes.find((x) => x.id === mb);
      const primary = w.addresses.find((a) => a.mailbox_id === mb && a.kind === 'primary');
      if (!m) return notFound();
      const d = detailOf(m, r.query.include === 'headers', catchGone ? { ...o, catchAllReply: false } : o, { primary: String(primary?.address ?? box?.address ?? ''), primaryId: String(primary?.id ?? '') });
      // A conversation email's own words (and a reply sent here: what was typed).
      return ok({ ...d, ...(o.conversations ? (CONVO_DETAIL[String(m.message_id)] ?? w.sentWords.get(String(m.message_id)) ?? {}) : {}) });
    }),
    reply(routes.view, (r) => (o.noImageProxy && (r.body as W | undefined)?.images === 'proxy' ? answers.refused(409, 'MAIL_IMAGE_PROXY_NOT_AVAILABLE') : ok({ url: `${globalThis.location?.origin ?? 'http://localhost'}/api/v1/mail/public/view?t=fx${r.n}${tail(r.path, 2)}`, expires_at: NOW + 60 }))),
    reply(routes.messageSet, (r) => {
      const [mb, , mid] = r.path.split('/').slice(-3);
      const b = r.body as W;
      w.messages = w.messages.map((m) => (m.mailbox_id === mb && m.message_id === mid ? { ...m, ...(b.read !== undefined ? { unread: !b.read } : {}), ...(typeof b.folder === 'string' ? { folder: b.folder } : {}), ...(b.flagged !== undefined ? { flagged: b.flagged } : {}) } : m));
      // As the API: the message and what changed.
      return ok({ mailbox_id: mb, message_id: mid, ...(b.read !== undefined ? { read: b.read } : {}), ...(b.flagged !== undefined ? { flagged: b.flagged } : {}), ...(typeof b.folder === 'string' ? { folder: b.folder } : {}) });
    }),
    reply(routes.batch, (r) => {
      const b = r.body as { items: { mailbox_id: string; message_id: string }[]; action: string };
      const to: Record<string, W> = { read: { unread: false }, unread: { unread: true }, archive: { folder: 'archive' }, spam: { folder: 'spam' }, not_spam: { folder: 'inbox' }, trash: { folder: 'trash' }, restore: { folder: 'inbox' } };
      // As the API: a known action, 1 to 500 items of message ids; each item answers ok or why not (a conversation id
      // is not a message: not_found).
      if (!to[b.action] && b.action !== 'delete_forever') return answers.refused(422, 'VALIDATION_ERROR');
      if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > 500) return answers.refused(422, 'VALIDATION_ERROR');
      const hit = (m: W) => b.items.some((i) => i.mailbox_id === m.mailbox_id && i.message_id === m.message_id);
      const found = (i: { mailbox_id: string; message_id: string }) => w.messages.some((m) => i.mailbox_id === m.mailbox_id && i.message_id === m.message_id);
      // As the store: delete forever only from Trash, not spam only from Spam, spam never from Trash or Sent.
      const folderOf = (i: { mailbox_id: string; message_id: string }) => w.messages.find((m) => i.mailbox_id === m.mailbox_id && i.message_id === m.message_id)?.folder;
      const refuses = (f: unknown) =>
        (b.action === 'delete_forever' && f !== 'trash') || (b.action === 'not_spam' && f !== 'spam') || (b.action === 'spam' && (f === 'trash' || f === 'sent'));
      const results = b.items.map((i) => ({ ...i, result: !found(i) ? 'not_found' : refuses(folderOf(i)) ? 'not_allowed' : 'ok' }));
      const moved = (m: W) => hit(m) && !refuses(m.folder);
      w.messages = b.action === 'delete_forever' ? w.messages.filter((m) => !moved(m)) : w.messages.map((m) => (moved(m) ? { ...m, ...to[b.action] } : m));
      return ok({ items: results, failed_groups: [] });
    }),
    reply(routes.messageTrash, (r) => {
      const [mb, , mid] = r.path.split('/').slice(-3);
      w.messages = r.query.permanent ? w.messages.filter((m) => !(m.mailbox_id === mb && m.message_id === mid)) : w.messages.map((m) => (m.mailbox_id === mb && m.message_id === mid ? { ...m, folder: 'trash', trashed_at: NOW } : m));
      return ok({ mailbox_id: mb, message_id: mid, deleted: r.query.permanent ? 'forever' : 'trash' });
    }),
    reply(routes.messageRestore, (r) => {
      const [mb, , mid] = r.path.split('/').slice(-4);
      w.messages = w.messages.map((m) => (m.mailbox_id === mb && m.message_id === mid ? { ...m, folder: 'inbox', trashed_at: null } : m));
      return ok({ mailbox_id: mb, message_id: mid, restored: true });
    }),
    reply(routes.trashEmpty, (r) => {
      w.messages = w.messages.filter((m) => m.folder !== 'trash');
      return ok({ mailbox_id: tail(r.path, 3), emptied: true });
    }),
    reply(routes.report, (r) => {
      // As the API: kind spam, not_spam, phishing, malware or other; a note of at most 500 characters; the message
      // moves to Spam (to the inbox for not_spam).
      const b = r.body as { kind?: unknown; note?: unknown };
      if (!['spam', 'not_spam', 'phishing', 'malware', 'other'].includes(String(b.kind)) || (b.note !== undefined && (typeof b.note !== 'string' || b.note.length > 500))) return answers.refused(422, 'VALIDATION_ERROR');
      const [mb, , mid] = r.path.split('/').slice(-4, -1);
      const folder = b.kind === 'not_spam' ? 'inbox' : 'spam';
      w.messages = w.messages.map((m) => (m.mailbox_id === mb && m.message_id === mid ? { ...m, folder } : m));
      return ok({ mailbox_id: mb, message_id: mid, folder, reported: false });
    }),
    reply(routes.raw, () => answers.bytes(new TextEncoder().encode('From: billing@acme.example.test\r\nSubject: Your invoice\r\n\r\nHello\r\n'), 'application/octet-stream')),
    reply(routes.attachment, () => answers.bytes(new Uint8Array([37, 80, 68, 70]), 'application/octet-stream')),
    reply(routes.exports, () => {
      const items = w.exports;
      // A queued export is built by the time it is read again.
      w.exports = w.exports.map((x) => (x.state === 'queued' ? { ...x, state: 'ready', size_bytes: 1_400_000, expires_at: NOW + DAY } : x));
      return ok({ items });
    }),
    reply(routes.exportStart, (r) => write(o.create, () => {
      // Queued first, like the API; the next list read finds it ready.
      const e = { id: id24('e0', w.exports.length + 2), mailbox_id: tail(r.path, 2), state: 'queued', size_bytes: null as number | null, expires_at: null as number | null, created_at: NOW };
      w.exports = [e, ...w.exports.map((x) => (x.state === 'queued' ? { ...x, state: 'ready', size_bytes: 1_400_000, expires_at: NOW + DAY } : x))];
      receipt(r, 'MSG-15', () => String(e.id));
      return e;
    }, 202)),
    reply(routes.exportRemove, (r) => {
      w.exports = w.exports.filter((e) => e.id !== tail(r.path));
      return ok({ id: tail(r.path), removed: true });
    }),
    reply(routes.exportDownload, () => answers.bytes(new TextEncoder().encode('From MAILER\n'), 'application/octet-stream')),
    reply(routes.upload, (r) => ok({ upload_id: id24('0b', r.n), size_bytes: 1024, filename: r.query.filename ?? 'file', content_type: 'application/octet-stream', expires_at: Math.floor(Date.now() / 1000) + DAY }, 201)),
    reply(routes.uploadRemove, (r) => ok({ upload_id: tail(r.path), removed: true })),
    reply(routes.send, (r) => write(o.send, () => {
      const s = sendRow(id24('5e', 100 + r.n), tail(r.path, 2), 'compose');
      if (o.aiQuota) Object.assign(s, { state: 'blocked', block_reason: 'ai_filter:ai_filter_quota' });
      w.sends = [s, ...w.sends];
      if (r.idem) w.receipts.set(`send:${r.idem}`, String(s.id));
      return { id: s.id, send_id: s.id, state: s.state, unconfirmed: false, recipients: [] };
    }, 202)),
    reply(routes.reply, (r) => (o.replyRefusedCc && (r.body as W | undefined)?.reply_all === true
      ? { status: 400, body: { statusCode: 400, error: 'VALIDATION_ERROR', message: "This reply has an address we can't send to.", data: { field: 'cc', address: REFUSED_CC } } }
      : (o.catchAllOffAtSend && !catchGone && typeof (r.body as W | undefined)?.expect_from === 'string' && (catchGone = true))
      || (o.replyAllFromDiffers && (r.body as W | undefined)?.reply_all === true && typeof (r.body as W | undefined)?.expect_from === 'string' && ++served.refusedReplies > 0)
      ? answers.refused(409, 'MAIL_REPLY_FROM_CHANGED') : write(o.send, () => {
      served.reply = r.body;
      const s = sendRow(id24('5e', 200 + r.n), tail(r.path, 4), 'reply');
      // In the conversations world the reply is kept as the API keeps it: a Sent email in the conversation it answers,
      // from the reply's From, to the email's sender (Reply-To first), carrying the send's id.
      const src = o.conversations ? w.messages.find((x) => x.mailbox_id === tail(r.path, 4) && x.message_id === tail(r.path, 2)) : undefined;
      if (src) {
        const b = (r.body ?? {}) as W;
        const words = typeof b.text === 'string' ? b.text : '';
        const mid = `m${String(9500 + r.n).padStart(4, '0')}`;
        const to = String(src.from);
        const subj = String(src.subject);
        w.messages = [{
          mailbox_id: src.mailbox_id, message_id: mid, thread_id: src.thread_id, folder: 'sent', from: OWN, from_name: 'Ada', to_address_id: null, tag: null,
          subject: /^re:/i.test(subj) ? subj : `Re: ${subj}`, snippet: words.replace(/\s+/g, ' ').trim().slice(0, 140), received_at: NOW, size: 1200 + words.length,
          unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false, send_id: s.id, trashed_at: null,
          recipients: { addresses: [to], total: 1, bcc_only: false },
        }, ...w.messages];
        w.sentWords.set(mid, { text: words, has_html: false, remote_resources: 0, to: [to], sender_flags: [], codes: [], links: [] });
      }
      w.sends = [s, ...w.sends];
      if (r.idem) w.receipts.set(`send:${r.idem}`, String(s.id));
      return { id: s.id, send_id: s.id, state: 'queued', unconfirmed: false, recipients: [] };
    }, 202))),
    reply(routes.forward, (r) => write(o.send, () => {
      const s = sendRow(id24('5e', 300 + r.n), tail(r.path, 4), 'forward_one');
      w.sends = [s, ...w.sends];
      if (r.idem) w.receipts.set(`send:${r.idem}`, String(s.id));
      return { id: s.id, send_id: s.id, state: 'queued', unconfirmed: false, recipients: [] };
    }, 202)),
    reply(routes.sends, (r) => ok(page(w.sends.filter((s) => !r.query.mailbox_id || s.mailbox_id === r.query.mailbox_id).map(({ recipients: _r, block_reason: _b, unconfirmed: _u, ...row }) => row), r.query.cursor))),
    reply(routes.sendOne, (r) => {
      const s = w.sends.find((x) => x.id === tail(r.path));
      return s ? ok({ unconfirmed: false, sent_copy: null, ...s }) : notFound();
    }),
    reply(routes.sendByKey, (r) => {
      const sid = w.receipts.get(`send:${r.query.key ?? ''}`);
      const s = sid ? w.sends.find((x) => x.id === sid && x.mailbox_id === tail(r.path, 3)) : undefined;
      // The API's answer: the send's id, state and recipients (no mailbox, no subject).
      return s ? ok({ id: s.id, send_id: s.id, state: s.state, unconfirmed: s.unconfirmed === true, recipients: ((s.recipients as W[] | undefined) ?? []).map((x) => ({ idx: x.idx, role: x.role, domain: x.domain, status: x.status })) }) : notFound();
    }),
    reply(routes.sendCancel, (r) => {
      w.sends = w.sends.map((s) => (s.id === tail(r.path, 2) ? { ...s, state: 'canceled', updated_at: NOW } : s));
      const s = w.sends.find((x) => x.id === tail(r.path, 2));
      // As the API: the send's answer, now canceled.
      return s ? ok({ id: s.id, send_id: s.id, state: s.state, unconfirmed: s.unconfirmed === true, recipients: ((s.recipients as W[] | undefined) ?? []).map((x) => ({ idx: x.idx, role: x.role, domain: x.domain, status: x.status })) }) : notFound();
    }),
    reply(routes.activate, (r) => {
      if (o.notPilot) return answers.refused(403, 'MAIL_PLATFORM_DOMAIN_NOT_AVAILABLE');
      const b = r.body as W;
      w.account = { state: 'active', subdomain: typeof b.subdomain_label === 'string' ? { ...SUB, label: b.subdomain_label, domain_name: `${b.subdomain_label}.${PD_MAIN.name}` } : null, subdomain_catch_all: false, default_mailbox_id: null, sending_state: 'ok', holds: [], subdomain_changed_at: NOW, created_at: NOW };
      return ok(w.account);
    }),
    reply(routes.subdomainSet, (r) => {
      const b = r.body as W;
      if (subdomainInUse() && r.query.with_mailboxes !== 'true') return answers.refused(409, 'MAIL_DOMAIN_IN_USE');
      const run = () => {
        w.account = { ...w.account, subdomain: { ...SUB, label: b.label, domain_name: `${String(b.label)}.${PD_MAIN.name}` }, subdomain_changed_at: NOW };
        return ok(w.account);
      };
      // As the API: with the catch-all on and the default mailbox shared with a project, claiming or renaming needs the second factor.
      return w.account.subdomain_catch_all === true && sharedMailbox(w.account.default_mailbox_id) ? gated(r, run) : run();
    }),
    reply(routes.subdomainRemove, (r) => {
      if (subdomainInUse() && r.query.with_mailboxes !== 'true') return answers.refused(409, 'MAIL_DOMAIN_IN_USE');
      w.account = { ...w.account, subdomain: null };
      return ok({ deleted: true });
    }),
    reply(routes.accountSet, (r) => {
      const b = r.body as W;
      const run = () => {
        w.account = { ...w.account, ...(b.subdomain_catch_all !== undefined ? { subdomain_catch_all: b.subdomain_catch_all } : {}), ...(b.default_mailbox_id ? { default_mailbox_id: b.default_mailbox_id } : {}) };
        return ok(w.account);
      };
      // As the API: pointing the default at a mailbox shared with a project needs the second factor.
      return sharedMailbox(b.default_mailbox_id) ? gated(r, run) : run();
    }),
    reply(routes.mailboxAdd, (r) => write(o.create, () => {
      const b = r.body as W;
      const dom = b.domain === 'subdomain' ? SUB.domain_name : b.platform_domain_id === PD_TWO.id ? PD_TWO.name : PD_MAIN.name;
      const m = mailbox(id24('7b', 10 + w.mailboxes.length), `${String(b.local_part)}@${dom}`, { display_name: b.display_name ?? null, unread: { inbox: 0, held: 0, spam: 0 } });
      w.mailboxes = [...w.mailboxes, m];
      receipt(r, 'MBX-2', () => String(m.id));
      return m;
    }, 201)),
    reply(routes.mailboxSet, (r) => {
      if (o.settingLost) return answers.pending5xx();
      const id = tail(r.path);
      const { otp_code: _otp, if_revision: shown, ...patch } = (r.body ?? {}) as W;
      if (shown !== undefined && w.mailboxes.some((m) => m.id === id && m.revision !== shown)) return answers.refused(409, 'MAIL_MAILBOX_CHANGED');
      // Sharing needs the plan's sharing and one of the owner's own projects.
      if (typeof patch.project_id === 'string') {
        if (o.notEntitled) return answers.refused(403, 'MAIL_FEATURE_NOT_INCLUDED');
        if (!w.projects.some((p) => p.id === patch.project_id)) return answers.refused(404, 'PROJECT_NOT_FOUND');
      }
      w.mailboxes = w.mailboxes.map((m) => (m.id === id ? { ...m, ...patch, revision: Number(m.revision) + 1 } : m));
      return ok(w.mailboxes.find((m) => m.id === id));
    }),
    reply(routes.projects, () => ok({ projects: w.projects, pagination: { total: w.projects.length, page: 1, limit: 100, totalPages: 1 } })),
    reply(routes.members, (r) => {
      const pid = tail(r.path, 2);
      if (!w.projects.some((p) => p.id === pid)) return answers.refused(404, 'PROJECT_NOT_FOUND');
      const rows = w.members[pid] ?? [];
      return ok({ permissions: rows, pagination: { total: rows.length, page: 1, limit: 100, totalPages: rows.length ? 1 : 0 } });
    }),
    reply(routes.mailboxRemove, (r) => {
      const id = tail(r.path);
      w.mailboxes = w.mailboxes.map((m) => (m.id === id ? { ...m, state: 'deleting', restore_until: NOW + 7 * DAY, restorable: true } : m));
      return ok({ deleted: true });
    }),
    reply(routes.mailboxRestore, (r) => {
      const id = tail(r.path, 2);
      const run = () => {
        served.otp.push((r.body as W | undefined)?.otp_code ?? null);
        w.mailboxes = w.mailboxes.map((m) => {
          if (m.id !== id) return m;
          const { restore_until: _u, restorable: _r, ...rest } = m;
          return { ...rest, state: 'active', revision: Number(m.revision) + 1 };
        });
        return ok(w.mailboxes.find((m) => m.id === id));
      };
      // As the API: restoring a mailbox shared with a project needs the second factor.
      return sharedMailbox(id) ? gated(r, run) : run();
    }),
    reply(routes.addressAdd, (r) => sharedMailbox((r.body as W).mailbox_id) && (r.body as W).otp_code !== FIXTURE_OTP_CODE ? gated(r, () => ok({})) : write(o.create, () => {
      const b = r.body as W;
      served.otp.push(b.otp_code ?? null);
      const local = typeof b.local_part === 'string' ? b.local_part : `bright-heron-${1000 + r.n}`;
      const a = { id: id24('ad', 10 + w.addresses.length), mailbox_id: b.mailbox_id, address: `${local}@${SUB.domain_name}`, domain: 'subdomain', platform_domain_id: PD_MAIN.id, domain_id: null, kind: b.kind, generated: b.local_part === undefined, note: b.note ?? null, state: 'active', expires_at: b.expires_at ?? null, created_at: NOW };
      w.addresses = [...w.addresses, a];
      receipt(r, 'MBX-8', () => a.id);
      return a;
    }, 201)),
    reply(routes.addressSet, (r) => {
      const id = tail(r.path);
      const { otp_code: code, ...patch } = (r.body ?? {}) as W;
      const run = () => {
        served.otp.push(code ?? null);
        w.addresses = w.addresses.map((a) => (a.id === id ? { ...a, ...patch } : a));
        return ok(w.addresses.find((a) => a.id === id));
      };
      // As the API: resuming a paused address of a mailbox shared with a project needs the second factor (pausing narrows
      // and a note changes nothing it sends, so neither asks).
      const cur = w.addresses.find((a) => a.id === id);
      return patch.state === 'active' && cur?.state === 'paused' && sharedMailbox(cur.mailbox_id) ? gated(r, run) : run();
    }),
    reply(routes.addressBurn, (r) => {
      const id = tail(r.path);
      w.addresses = w.addresses.map((a) => (a.id === id ? { ...a, state: 'burned' } : a));
      return ok({ deleted: true });
    }),
    reply(routes.domains, (r) => ok(page(w.domains.filter((d) => !r.query.state || d.state === r.query.state).map((d) => (reducedHere() ? ownerReduced(d) : d)), r.query.cursor))),
    reply(routes.domainsAccount, (r) => ok(page(w.domains, r.query.cursor))),
    reply(routes.domain, (r) => {
      const d = w.domains.find((x) => x.id === tail(r.path));
      return d ? ok(reducedHere() ? ownerReduced(d) : domainDetail(d)) : notFound();
    }),
    reply(routes.domainAdd, (r) => write(o.create, () => {
      const d = { id: id24('d0', 10 + w.domains.length), name: (r.body as W).name, name_unicode: (r.body as W).name, state: 'pending_proof', review: null, mx_state: 'missing', dkim_state: 'missing', catch_all_enabled: false, catch_all_mailbox_id: null, realm_ids: [], last_check_at: null, next_check_at: NOW + MIN, created_at: NOW, revision: 1 };
      w.domains = [...w.domains, d];
      receipt(r, 'DOM-2', () => d.id);
      return domainDetail(d);
    }, 201)),
    reply(routes.domainCheck, (r) => {
      if (r.n > 1) return answers.refused(429, 'MAIL_CHECK_TOO_SOON');
      const id = tail(r.path, 2);
      // The check stamps the domain, which is what a lost answer's Check again reads.
      w.domains = w.domains.map((d) => (d.id === id ? { ...d, last_check_at: NOW + r.n } : d));
      const d = w.domains.find((x) => x.id === id);
      return d ? ok(domainDetail(d)) : notFound();
    }),
    reply(routes.domainSet, (r) => {
      const id = tail(r.path);
      const cur = w.domains.find((d) => d.id === id);
      if (!cur) return notFound();
      const b = r.body as W;
      // As the API: a catch-all target that is a shared mailbox, or a change of realms, needs the second factor.
      if ((sharedMailbox(b.catch_all_mailbox_id) || Array.isArray(b.realm_ids)) && b.otp_code !== FIXTURE_OTP_CODE) return gated(r, () => ok({}));
      served.otp.push(b.otp_code ?? null);
      // As the API: turning catch-all on needs a routing domain and a target (sent now or already set).
      if (b.catch_all_enabled === true) {
        if (!['verified', 'active', 'failing'].includes(String(cur.state))) return answers.refused(409, 'MAIL_DOMAIN_NOT_VERIFIED');
        if (!(b.catch_all_mailbox_id ?? cur.catch_all_mailbox_id)) return answers.refused(400, 'MAIL_INVALID');
      }
      const { otp_code: _code, ...fields } = b;
      w.domains = w.domains.map((d) => (d.id === id ? { ...d, ...fields, revision: Number(d.revision) + 1 } : d));
      return ok(domainDetail(w.domains.find((d) => d.id === id)!));
    }),
    reply(routes.domainRemove, (r) => {
      const d = w.domains.find((x) => x.id === tail(r.path));
      if (!d) return notFound();
      // As the API: mailboxes whose address is on the domain go only with with_mailboxes=true.
      const on = w.mailboxes.some((m) => String(m.address ?? '').endsWith(`@${String(d.name)}`) && m.state === 'active');
      if (on && r.query.with_mailboxes !== 'true') return answers.refused(409, 'MAIL_DOMAIN_IN_USE');
      w.domains = w.domains.filter((x) => x.id !== d.id);
      return ok({ deleted: true });
    }),
    reply(routes.hooks, () => ok({ items: w.hooks })),
    reply(routes.hook, (r) => {
      const h = w.hooks.find((x) => x.id === tail(r.path));
      return h ? ok(h) : notFound();
    }),
    reply(routes.hookAdd, (r) => write(o.create, () => {
      const b = r.body as W;
      const h = { id: id24('40', 10 + w.hooks.length), kind: b.kind, target_kind: b.target_kind, url: b.url ?? null, computer_id: b.computer_id ?? null, port: b.port ?? null, path: b.path ?? null, mailbox_ids: b.mailbox_ids ?? [], timeout_ms: b.timeout_ms ?? 5000, on_timeout: b.on_timeout ?? 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'Zx81', created_at: NOW, updated_at: NOW };
      w.hooks = [...w.hooks, h];
      receipt(r, 'HK-2', () => h.id);
      return { ...h, secret: 'whsec_fixture_example_only_not_a_secret' };
    }, 201)),
    reply(routes.hookSet, (r) => {
      const id = tail(r.path);
      const b = r.body as W;
      // A new target kind clears the other kind's fields, as the API does.
      const cleared = b.target_kind === 'external' ? { computer_id: null, port: null, path: null } : b.target_kind === 'computer' ? { url: null } : {};
      w.hooks = w.hooks.map((h) => (h.id === id ? { ...h, ...cleared, ...b, updated_at: NOW } : h));
      return ok(w.hooks.find((h) => h.id === id));
    }),
    reply(routes.hookRemove, (r) => {
      w.hooks = w.hooks.filter((h) => h.id !== tail(r.path));
      return ok({ id: tail(r.path), removed: true });
    }),
    reply(routes.hookRotate, (r) => {
      const id = tail(r.path, 2);
      w.hooks = w.hooks.map((h) => (h.id === id ? { ...h, secret_last4: 'Rt42', updated_at: NOW } : h));
      const h = w.hooks.find((x) => x.id === id);
      return h ? ok({ ...h, secret: 'whsec_fixture_rotated_example_only' }) : notFound();
    }),
    reply(routes.hookTest, (r) => {
      // Pending first, like the API: the outcome shows on a later read.
      const d = { delivery_id: id24('d7', r.n), at: NOW, outcome: 'pending', http_status: null as number | null, latency_ms: 0, decision: null, message_ref: null, attempt: 1, test: true };
      w.deliveries = [d, ...w.deliveries];
      return ok({ delivery_id: d.delivery_id }, 202);
    }),
    reply(routes.hookDeliveries, (r) => {
      const rows = w.deliveries.filter((d) => (!r.query.result || d.outcome === r.query.result) && (!r.query.delivery_id || d.delivery_id === r.query.delivery_id));
      // A pending test is answered once it has been read pending.
      w.deliveries = w.deliveries.map((d) => (d.outcome === 'pending' && rows.includes(d) ? { ...d, outcome: o.hookTestFails ? 'connect_error' : 'ok', http_status: o.hookTestFails ? null : 200, latency_ms: 140 } : d));
      // A paused webhook gets nothing: its last delivery came before the pause.
      const off = w.hooks.find((h) => h.state === 'paused' && r.path.includes(String(h.id)));
      const back = off ? NOW - Number(off.updated_at) + 5 * MIN : 0;
      return ok(page(off ? rows.map((d) => (d.outcome === 'pending' || String(d.delivery_id).startsWith('d7') ? d : { ...d, at: Number(d.at) - back })) : rows, r.query.cursor));
    }),
    reply(routes.senderRules, (r) => ok({ items: w.rules.filter((x) => (!r.query.list || x.list === r.query.list) && (!r.query.mailbox_id || x.mailbox_id === r.query.mailbox_id)), next_cursor: null })),
    reply(routes.senderRuleAdd, (r) => {
      const x = { id: id24('70', 10 + w.rules.length), mailbox_id: null, note: null, ...(r.body as W), created_at: NOW };
      w.rules = [...w.rules, x];
      return ok(made(x), 201);
    }),
    reply(routes.senderRuleRemove, (r) => {
      w.rules = w.rules.filter((x) => x.id !== tail(r.path));
      return ok({ id: tail(r.path), removed: true });
    }),
    reply(routes.senderRulesAccount, (r) => ok({ items: w.rules.filter((x) => x.mailbox_id === null && (!r.query.list || x.list === r.query.list)), next_cursor: null })),
    reply(routes.senderRuleAddAccount, (r) => {
      const x = { id: id24('70', 10 + w.rules.length), note: null, ...(r.body as W), mailbox_id: null, created_at: NOW };
      w.rules = [...w.rules, x];
      return ok(made(x), 201);
    }),
    reply(routes.senderRuleRemoveAccount, (r) => {
      const id = tail(r.path);
      w.rules = w.rules.filter((x) => x.id !== id);
      return ok({ id, removed: true });
    }),
    reply(routes.optouts, () => ok({ items: w.optouts, next_cursor: null })),
    reply(routes.optoutAdd, (r) => {
      const x = { id: id24('0e', 10 + w.optouts.length), recipient_masked: String((r.body as W).address).replace(/^(.).*@/, '$1•••@'), source: 'owner', created_at: NOW };
      w.optouts = [...w.optouts, x];
      return ok(x, 201);
    }),
    reply(routes.optoutRemove, (r) => {
      w.optouts = w.optouts.filter((x) => x.id !== tail(r.path));
      return ok({ id: tail(r.path), removed: true });
    }),
    reply(routes.aiFilter, (r) => ok({ mailbox_id: tail(r.path, 2), enabled_in: !FRAMES, enabled_out: false, model: FRAMES ? null : 'hoody-ai/hoody-pro', rules_in: FRAMES ? '' : 'Hold anything that asks for a password or a key.', rules_out: '', strict_mode: false, updated_at: null, available: true })),
    reply(routes.aiFilterSet, (r) => ok({ mailbox_id: tail(r.path, 2), enabled_in: false, enabled_out: false, model: null, rules_in: '', rules_out: '', strict_mode: false, ...(r.body as W), updated_at: NOW, available: true })),
    reply(routes.aiFilterTest, () => ok({ verdict: 'keep', reason: 'A receipt you asked for.' })),
    // `autoReplyMoved`: every read after the first has the newer message, until this page saves its own.
    reply(routes.autoReply, (r) => ok({ mailbox_id: tail(r.path, 2), ...w.autoReply, ...(o.autoReplyMoved && r.n > 1 && w.autoReply.updated_at === null ? { body_text: 'Back in June' } : {}) })),
    reply(routes.autoReplySet, (r) => {
      const b = r.body as W;
      const at = (v: unknown) => (typeof v === 'string' ? Math.floor(Date.parse(v) / 1000) : null);
      // The API takes ISO date-times and refuses anything else.
      if ((b.starts_at != null && typeof b.starts_at !== 'string') || (b.ends_at != null && typeof b.ends_at !== 'string')) return answers.refused(400, 'VALIDATION_ERROR');
      w.autoReply = { enabled: b.enabled === true, subject: String(b.subject), body_text: String(b.body_text), starts_at: at(b.starts_at), ends_at: at(b.ends_at), once_per_sender_days: Number(b.once_per_sender_days ?? 7), updated_at: NOW };
      return ok({ mailbox_id: tail(r.path, 2), ...w.autoReply });
    }),
    reply(routes.autoReplyOff, (r) => {
      w.autoReply = { ...w.autoReply, enabled: false, updated_at: NOW };
      return ok({ mailbox_id: tail(r.path, 2), ...w.autoReply });
    }),
    reply(routes.pgpKeys, () => ok({ items: w.pgpKeys })),
    reply(routes.pgpAdd, (r) => (served.pgpAdd.push(r.body), answers.refused(400, 'MAIL_PGP_PRIVATE_KEY_REFUSED'))),
    reply(routes.pgpSet, (r) => {
      const id = tail(r.path);
      w.pgpKeys = w.pgpKeys.map((k) => (k.id === id ? { ...k, wkd_published: (r.body as W).wkd_published === true } : k));
      const k = w.pgpKeys.find((x) => x.id === id);
      return k ? ok(k) : notFound();
    }),
    reply(routes.pgpRemove, (r) => {
      const id = tail(r.path);
      w.pgpKeys = w.pgpKeys.filter((k) => k.id !== id);
      return ok({ id, removed: true });
    }),
    reply(routes.destinations, () => ok({ items: w.destinations })),
    reply(routes.destinationAdd, (r) => write(o.create, () => {
      const d = { id: id24('de', 10 + w.destinations.length), address: (r.body as W).address, state: 'pending', pause_reason: null, confirm_sends: 1, last_confirm_at: NOW, created_at: NOW, updated_at: NOW };
      w.destinations = [...w.destinations, d];
      receipt(r, 'FWD-2', () => d.id);
      return d;
    }, 201)),
    reply(routes.destinationRemove, (r) => {
      w.destinations = w.destinations.filter((d) => d.id !== tail(r.path));
      return ok({ id: tail(r.path), removed: true });
    }),
    reply(routes.destinationResend, (r) => {
      const id = tail(r.path, 2);
      w.destinations = w.destinations.map((d) => (d.id === id ? { ...d, confirm_sends: Number(d.confirm_sends) + 1, last_confirm_at: NOW, updated_at: NOW } : d));
      const d = w.destinations.find((x) => x.id === id);
      return d ? ok(d) : notFound();
    }),
    reply(routes.destinationResume, (r) => {
      const id = tail(r.path, 2);
      const cur = w.destinations.find((d) => d.id === id);
      if (cur && cur.state !== 'paused_bounce' && cur.state !== 'paused_complaint') return answers.refused(409, 'MAIL_DESTINATION_STATE');
      // A complaint needs a fresh confirmation; a bounce resumes at once.
      w.destinations = w.destinations.map((d) => (d.id === id ? { ...d, state: d.state === 'paused_complaint' ? 'pending' : 'confirmed', pause_reason: null } : d));
      return ok(w.destinations.find((d) => d.id === id));
    }),
    reply(routes.fwdRules, () => ok({ items: w.fwdRules })),
    reply(routes.fwdRuleAdd, (r) => write(o.create, () => {
      const b = r.body as W;
      const x = { id: id24('f0', 10 + w.fwdRules.length), tag: null, state: 'active', effective_state: 'active', paused_destination_ids: [], created_at: NOW, updated_at: NOW, ...b };
      w.fwdRules = [...w.fwdRules, x];
      receipt(r, 'FWD-7', () => x.id);
      return x;
    }, 201)),
    reply(routes.fwdRuleSet, (r) => {
      const id = tail(r.path);
      w.fwdRules = w.fwdRules.map((x) => (x.id === id ? { ...x, ...(r.body as W), effective_state: (r.body as W).state ?? x.effective_state } : x));
      return ok(w.fwdRules.find((x) => x.id === id));
    }),
    reply(routes.fwdRuleRemove, (r) => {
      w.fwdRules = w.fwdRules.filter((x) => x.id !== tail(r.path));
      return ok({ id: tail(r.path), removed: true });
    }),
    reply(aiModelsRoute, () => answers.ok({ data: { updated_at: null, models: [{ id: 'hoody-ai/hoody-free', name: 'Hoody Free', context_length: 32768 }, { id: 'hoody-ai/hoody-pro', name: 'Hoody Pro', context_length: 131072 }] } })),
  ].filter((x): x is FixtureRule => x !== null);
}

/** Every read fails with a server error. */
const failing = (): FixtureRule[] => [
  reply(routes.account, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.usage, () => answers.refused(500, 'SERVER_ERROR')),
  reply(mailSummaryRoute, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.mailboxes, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.messages, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.threads, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.platformDomains, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.addresses, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.domains, () => answers.refused(500, 'SERVER_ERROR')),
  reply(routes.hooks, () => answers.refused(500, 'SERVER_ERROR')),
];
/** Every read waits a minute (skeletons). */
const loading = (): FixtureRule[] => [
  routes.account, routes.usage, mailSummaryRoute, routes.mailboxes, routes.messages, routes.threads, routes.platformDomains, routes.addresses, routes.domains, routes.hooks, routes.senderRules, routes.destinations, routes.fwdRules,
].map((r) => reply(r, () => answers.slow({ data: {} }, 60_000)));

export default defineFixtures({
  default: 'many',
  states: {
    buyerWidgets: world({ empty: true, noServer: true }),
    eligibleWidgets: world({ empty: true, noServer: true }),
    unreadWidgets: world({ empty: true, noServer: true }),
    buyer: [...buyerFixtures('buyer'), ...world({ empty: true, noServer: true })],
    eligible: [...buyerFixtures('eligible'), ...world({ empty: true, noServer: true })],
    inLine: [...buyerFixtures('inLine'), ...world({ empty: true, noServer: true })],
    availabilityUnread: [...buyerFixtures('availabilityUnread'), ...world({ empty: true, noServer: true })],
    /** Three mailboxes (one shared, read level), 120 messages in threads, sends, two offered domains, a custom domain, webhooks, rules, forwarding. */
    many: world(),
    /** As many, for the joined Hub's one sample account: it has a whole server, so Email has that plan's limits. */
    world: world({ wholeServer: true }),
    /** As many, with received mail that reached Ada at an alias and at catch-all names (the list's To column, the
     *  Catch-all tag and the reader's "to …"). */
    arrivals: world({ arrivals: true }),
    /** As many, with only the mailboxes' main addresses and every catch-all off (the list shows no To column). */
    soleAddresses: world({ soleAddresses: true }),
    /** Mail turned on, no mailbox yet: first use. */
    empty: world({ empty: true }),
    /** Mail never activated. */
    firstUse: world({ noAccount: true }),
    /** Mail never activated and not offered to this account yet (not on the activation pilot): no domain listed. */
    notPilot: world({ noAccount: true, notPilot: true }),
    error: failing(),
    loading: loading(),
    /** Sending is not part of the plan (sending_mode none), custom domains not included. */
    notEntitled: world({ notEntitled: true }),
    /** Every mailbox slot used. */
    limitMailboxes: world({ mailboxesFull: true }),
    /** No server on the account: no mailbox, and the way to the free server where Create mailbox would be. */
    noServer: world({ empty: true, noServer: true }),
    /** A mailbox near its storage limit. */
    usageNear: world({ near: true }),
    /** Sending held (bounce rate). */
    suspended: world({ suspended: true }),
    /** Outgoing email stopped for everybody: nothing is wrong with this account. */
    pausedForAll: world({ pausedForAll: true }),
    /** A mailbox being deleted: no inbox in the rail, its row and its own page say until when it can be restored. */
    workDeleting: world({ workDeleting: true }),
    /** The account is frozen: mail reads, every write is off. */
    accountFrozen: world({ frozen: true }),
    /** Forwarding not released yet. */
    notReleased: world({ forwardingOff: true }),
    /** A custom domain whose check is failing. */
    domainFailing: world({ domainFailing: true }),
    /** A custom domain paused by support. */
    domainSuspended: world({ domainSuspended: true }),
    /** One realm picked by a whole-account session: domains answer the owner's reduced view (no steps or records), and
     *  the page says they show in All realms. */
    domainReduced: world({ reducedDomains: true }),
    /** A forwarding destination paused after a bounce. */
    fwdPaused: world({ fwdPaused: true }),
    /** A shared mailbox where Ada is a read-level member. */
    memberRead: world({ member: true }),
    /** Ada's Alerts mailbox shared with one of her projects, three people at three levels. */
    shared: world({ shared: true }),
    /** What a key pinned to one realm is answered: that realm's mailboxes, limits without used counts. The pin itself is
     *  set in realm-key.test.tsx (a pinned fixture session does not settle yet). */
    realmKeyAnswers: world({ realmLimited: true }),
    /** A send whose answer never came and that did not go out (Check again finds nothing). */
    sendUnknown: world({ send: 'lost' }),
    /** A send whose answer never came but that went out (Check again finds it). */
    sendLanded: world({ send: 'lostApplied' }),
    /** A send refused: the daily limit, reached by a send elsewhere after this page read the count. */
    sendFailed: world({ send: [429, 'MAIL_SEND_LIMIT_REACHED'], sendsUsed: 99 }),
    /** Today's sends are all used: Send stays off with the reason. */
    sendsCapped: world({ sendsUsed: 100 }),
    /** The outgoing AI filter allowance is used up: a new email is answered blocked, and Compose says why. */
    sendAiQuota: world({ aiQuota: true }),
    /** A reply to mail that came to a catch-all name; the catch-all is switched off while the reply is open (the From changed). */
    replyFromChanged: world({ catchAllReply: true, catchAllOffAtSend: true }),
    /** A reply whose From the server could not work out: none is offered, the person picks one. */
    replyFromUnknown: world({ replyFromUnknown: true }),
    /** m0001 asks for replies at another address (Reply-To help@, From billing@): a reply goes there and says why. */
    replyToOther: world({ firstDetail: { reply_to: 'help@acme.example.test' } }),
    /** m0001 has a Cc the API can't send to: a Reply all is refused for it, and offers the reply to the sender. */
    replyRefused: world({ replyRefusedCc: true }),
    /** A create whose answer never came. */
    createUnknown: world({ create: 'lost' }),
    /** A webhook test that cannot connect. */
    hookTestFailed: world({ hookTestFails: true }),
    /** An auto-reply changed somewhere else while its settings are open: a save shows the newer one first and says so. */
    autoReplyMoved: world({ autoReplyMoved: true }),
    /** A save of the name or signature whose answer never came: its card offers Check again in place of Save. */
    settingUnanswered: world({ settingLost: true }),
    /** A server without the image proxy: the reader never offers pictures. */
    noImageProxy: world({ noImageProxy: true }),
    /** As many, with three more conversations at the top of the Inbox: a one-word email answered by Ada (her reply under
     *  it), a back-and-forth of seven emails and a long formatted newsletter. A reply sent lands in its conversation. */
    conversations: world({ conversations: true }),
    /** The first page of the mail list answers; every later page fails. */
    laterPageFails: world({ laterPageFails: true }),
    /** The mailbox set changes while paging: every later page answers INVALID_CURSOR. */
    cursorGone: world({ cursorGone: true }),
  },
});

/** Where the terminal page gate draws a state seen on another screen than the inbox (StateOpen): the limits a pinned key
 *  is answered show on Usage. */
export const stateOpens: Readonly<Record<string, StateOpen>> = {
  realmKeyAnswers: { path: '/usage' },
  shared: { path: `/addresses/${MB_SHARED}` },
  autoReplyMoved: { path: `/addresses/${MB_MAIN}` },
  settingUnanswered: { path: `/addresses/${MB_MAIN}` },
  // The open conversation with remote pictures: without the proxy it offers none.
  noImageProxy: { path: `?sel=${MB_MAIN}%2Ft0001` },
  // A one-word email with Ada's own reply under it: the reader shows the whole conversation, her reply last.
  conversations: { path: `?sel=${MB_MAIN}%2Ft0900` },
  // States the inbox draws as the default does: each on the screen that shows it.
  limitMailboxes: { path: '/addresses' },
  usageNear: { path: '/usage' },
  domainSuspended: { path: '/domains/d00000000000000000000001' },
  // my-app.example.test, waiting for verification, in the gate's default realm (Personal): the All realms way.
  domainReduced: { path: '/domains/d00000000000000000000002', realm: REALM },
  notEntitled: { path: '/usage' },
  memberRead: { path: `/addresses/${MB_SHARED}` },
  // m0002 reached Ada at her alias signups@: its reader says "to signups@…" under the sender.
  arrivals: { path: `?sel=${MB_MAIN}%2Ft0001&m=m0002` },
  // m0001's Reply-To is another address: the reply drawer goes there, and says why.
  replyToOther: { path: `?sel=${MB_MAIN}%2Ft0001&reply=${MB_MAIN}%2Fm0001` },
  // Only the mailboxes' main addresses: the address list has three rows.
  soleAddresses: { path: '/addresses' },
};
