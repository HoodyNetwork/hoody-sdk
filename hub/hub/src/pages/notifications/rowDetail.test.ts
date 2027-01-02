// What a short row says under a notice's title: which one it is about, where the request came from, and never the title again.
import { expect, it } from 'vitest';
import type { Notice } from './data';
import { RULES } from './events';
import { rowDetail } from './rowDetail';

const notice = (title: string, message: string, more: Partial<Notice> = {}): Notice => ({ id: message, title, message, severity: 'INFO', type: 'ANNOUNCEMENT', at: null, read: false, ...more });
const token = (name: string, tail = '') => notice('API token created', `A new API token "${name}" was created on your account. If you didn't make this change, revoke it right away under Keys and tokens in the Hub.${tail}`);
const FROM = ' Request came from 192.0.2.x.';

// One real sentence of the platform for each title, and what the row says. '' = the time alone.
const SAID: readonly [title: string, message: string, what: string, where?: string][] = [
  ["Computer 'atlas' is now running", "Your computer 'atlas' in project 'Bob's tools' has successfully started and is now running.", "Bob's tools"],
  ['Computer failed', 'ember on fra-7 entered FAILED state (host reported error). Try restarting it from Computers in the Hub.', 'ember on fra-7'],
  ['Computer no longer available', 'The server running atlas, ember and 3 more was reinstalled, and the files on it are gone. You can delete them from its project in the Hub.', 'atlas, ember and 3 more'],
  ['Computers Expired', 'Server Bright Lynx terminated. 2 computers are now expired and inaccessible.', 'Bright Lynx'],
  ['Storage Share Expiring Soon', 'Your storage share from atlas:/srv/media will expire on 2027-01-05T10:00:00.000Z. Removal starts at that time.', 'atlas:/srv/media'],
  ['Storage Share Expired', 'Your storage share from atlas:/srv/media has expired and been removed', 'atlas:/srv/media'],
  ['Support reply', 'You have a new reply in a support ticket. Sign in to read it.', ''],
  ['Your server order is running late', 'Ryzen 9 7950X was due by 2026-12-30 10:00 UTC and is still not ready.', 'Ryzen 9 7950X'],
  ['Your server order is late: wait or get your money back', 'Ryzen 9 7950X was due by Dec 30, 10:00 UTC and is still not ready. We are sorry.', 'Ryzen 9 7950X'],
  ['Your server reservation was refunded', 'Ryzen 9 7950X: $120.00 was returned to your Hoody wallet (out of stock).', 'Ryzen 9 7950X · $120.00'],
  ['Server reserved', 'You reserved Ryzen 9 7950X for 30 days; it will be ready by Jan 3. $120.00 was charged to your wallet.', 'Ryzen 9 7950X'],
  ['Server released', 'The hold on Bright Lynx ended, so the server was released and its data is being permanently deleted.', 'Bright Lynx'],
  ['Your server is ready', 'Ryzen 9 7950X (Bright Lynx) (Paris, FR) is now active. Rented 2026-12-30 → 2027-01-29 (30 days).', 'Ryzen 9 7950X (Bright Lynx) (Paris, FR)'],
  ['Server rental expiring soon', 'Your rental of Bright Lynx (Paris, FR) ends in 3 days, at 2027-01-04 10:00 UTC. Renew before then.', 'Bright Lynx (Paris, FR)'],
  ['Server hold period ending: data will be deleted', 'The hold period on Bright Lynx ends in 1 day, at 2027-01-02 10:00 UTC. Renew now.', 'Bright Lynx'],
  ['Server in hold: action required', 'Your rental of Bright Lynx ended. The server is now in a 3-days hold period until 2027-01-04.', 'Bright Lynx'],
  ['Server rental confirmed', 'Bright Lynx (Paris, FR), Ryzen 9. Rented 2026-12-30 → 2027-01-29 (30 days). Pool: Default.', 'Bright Lynx (Paris, FR), Ryzen 9'],
  ['Server rental extended', 'Bright Lynx (Paris, FR): rental extended by 30 days. New end date 2027-02-28.', 'Bright Lynx (Paris, FR)'],
  ['Server assigned to your account', 'Bright Lynx has been assigned to you (free assignment). Pool: Default.', 'Bright Lynx'],
  ['Your free server is ready', 'Open the Hub and choose Servers in Computers to see your free server.', ''],
  ['Free server assigned', 'Bright Lynx (Paris, FR) is ready. Your default computer is being prepared and will be ready shortly.', 'Bright Lynx (Paris, FR)'],
  ['Check passed', 'Your check is complete. Open Home for your current status.', ''],
  ['Our team is taking a look', "You'll see the result in the Hub.", ''],
  ['Notice about one of your servers', 'You received a notice about one of your servers. Open Notifications in your Hub to read it and reply.', ''],
  ['Paid subserver renewed', 'Your paid subserver Bright Lynx was renewed for 1 month, until 17 Jun 2027, 13:57 UTC. $12.00 was charged to your wallet.', 'Bright Lynx · $12.00'],
  ['Payment received', '$50.00 was added to your wallet.', '$50.00'],
  ['Payment received', 'Your payment of $50.00 was added to your wallet. Your balance is now $84.50.', '$50.00'],
  ['Your paid subserver is ready', 'Your paid subserver Pro #3f141b0c is ready, paid until 17 Jun 2027, 13:57 UTC. $142.50 was charged to your wallet.', 'Pro #3f141b0c · $142.50'],
  ['Paid subserver upgraded', 'Your paid subserver Bright Lynx now runs on Pro. $9.00 was charged to your wallet for the rest of the current period.', 'Bright Lynx · Pro'],
  ['Paid subserver "Plus" renews soon', 'Your paid subserver "Plus" (Bright Lynx) renews on 3 Jan 2027, 10:00 UTC. $12.00 will be charged to your wallet.', 'Bright Lynx · $12.00'],
  ['Paid subserver "Plus": renewal needs attention', 'Auto-renew is off: Your paid subserver "Plus" (Bright Lynx) ends on 3 Jan 2027, 10:00 UTC. Turn auto-renew on to keep it.', 'Bright Lynx'],
  ['Paid subserver "Plus" stopped: renewal not paid', 'Your paid subserver "Plus" (Bright Lynx) was stopped because your wallet balance was too low.', 'Bright Lynx'],
  ['Email change requested', `A change of your account's email address to n***@example.com was requested. It takes effect only once it is confirmed.${FROM}`, 'n***@example.com', '192.0.2.x'],
  ['Email address changed', `Your account's email address was changed to n***@example.com. A link to undo this is being sent.${FROM}`, 'n***@example.com', '192.0.2.x'],
  ['New sign-in method linked', `A Google login was just linked to your account. If you didn't link this, contact Support.${FROM}`, 'Google', '192.0.2.x'],
  ['Password changed', `Your account password was just changed. If you didn't make this change, sign in and revoke active sessions immediately.${FROM}`, '', '192.0.2.x'],
  ['Two-factor authentication enabled', 'Two-factor authentication is now active on your account.', ''],
  ['Token gate disabled', 'Long-lived API tokens no longer require 2FA verification.', ''],
  ['Account reinstated', 'Your account access has been reinstated.', ''],
  ['Added to project', 'You\'ve been added to project "Night build" with editor access.', 'Night build · editor'],
  ['Project access updated', 'Your access on project "Night build" changed: viewer → editor.', 'Night build · viewer → editor'],
  ['Project access updated', 'Your access on project "Night build" changed several times recently. You now have editor access.', 'Night build'],
  ['Removed from project', 'Your access to project "Night build" was revoked.', 'Night build'],
  ['WHOIS privacy turned off', `WHOIS privacy of my-tools.dev was turned off, so your contact details may now be shown in public WHOIS. If this was not you, turn it back on and change your password.${FROM}`, 'my-tools.dev', '192.0.2.x'],
  ['A transfer code was requested', "Someone requested the transfer code of my-tools.dev. It will be emailed to the owner's address on record by 2027-01-05.", 'my-tools.dev'],
  ['Domain owner details corrected', 'Hoody Support updated the owner details on record for my-tools.co.uk so they match the registration.', 'my-tools.co.uk'],
];

it.each(SAID)('%s: %s', (title, message, what, where = '') => {
  expect(rowDetail([notice(title, message)])).toEqual({ what, where });
});

it('a title the page knows never shows the beginning of a sentence nobody read', () => {
  for (const r of RULES) if (typeof r.match === 'string') expect([r.match, rowDetail([notice(r.match, 'The platform changed the words of this one and says something else entirely.')]).what]).toEqual([r.match, '']);
});

it('news and a title nobody listed: what is new after the title, or nothing', () => {
  const news = (title: string, message: string) => rowDetail([notice(title, message, { global: true })]).what;
  expect(news('Hoody SDK and CLI 1.0.2', 'Hoody SDK and CLI 1.0.2 is out: the TypeScript SDK, the **hoody** command and the Hub in one package.\n\nMore.')).toBe('The TypeScript SDK, the hoody command and the Hub in one package.');
  expect(news('Hoody SDK and CLI 1.0.1', 'Hoody SDK and CLI 1.0.1 is out. It starts faster and fixes the sign-in from a terminal.')).toBe('It starts faster and fixes the sign-in from a terminal.');
  expect(news('Network incident in Frankfurt', 'There is a network incident in Frankfurt.')).toBe('');
  // News may speak of a token: it is not one of the person's keys.
  expect(news('News', 'A new API token "x" opens doors nobody knew before.')).toBe('A new API token "x" opens doors nobody knew before.');
  // A computer's name keeps its own letters, also where it begins the line.
  expect(rowDetail([notice('Computer atlas stopped', 'atlas stopped after running out of memory.')]).what).toBe('atlas stopped after running out of memory.');
});

it("a key: its own name, without the numbers Hoody Agent writes behind it", () => {
  const agent = token('hoody-agent realm 9021744b6802b99fa8fd3e7b supervisor 2af64baf8655c1de', FROM);
  expect(rowDetail([agent])).toEqual({ what: 'hoody-agent', where: '192.0.2.x' });
  expect(rowDetail([token('the realm of bees')]).what).toBe('the realm of bees');
  expect(rowDetail([token('backup realm deadbeef')]).what).toBe('backup realm deadbeef');
  expect(rowDetail([token('k'.repeat(254))]).what).toBe('k'.repeat(254));
});

it('a place written into a name is never read as the place', () => {
  expect(rowDetail([token('x. Request came from 1.2.3.4.')]).where).toBe('');
  expect(rowDetail([token('x. Request came from 1.2.3.4.', FROM)]).where).toBe('192.0.2.x');
  expect(rowDetail([token('x', ' Request came from 2001:db8:1c1b:77e0::/64.')]).where).toBe('2001:db8:1c1b:77e0::');
});

it('several alike: each once, the newest first, three at most; the place only when it is the same for all', () => {
  expect(rowDetail([token('a', FROM), token('b', FROM), token('a', FROM)])).toEqual({ what: 'a, b', where: '192.0.2.x' });
  expect(rowDetail([token('a', FROM), token('b'), token('c'), token('d')])).toEqual({ what: 'a, b, c, …', where: '' });
  const paid = (usd: string) => notice('Payment received', `${usd} was added to your wallet.`);
  expect(rowDetail([paid('$50.00'), paid('$20.00'), paid('$50.00')]).what).toBe('$50.00, $20.00');
});

it('an id in a name is cut to its ends, so the row that is a link does not hide itself', () => {
  expect(rowDetail([token('backup 9021744b6802b99fa8fd3e7b')]).what).toBe('backup 9021…3e7b');
  expect(rowDetail([token('x %39021744b6802b99fa8fd3e7')]).what).toBe('x %3902…d3e7');
  // Hidden by an escape in its middle it is not found as written, and the words are left out.
  expect(rowDetail([token('x 9021744b%36802b99fa8fd3e7b')]).what).toBe('');
});

it('a program on a computer: the computer it runs on, and no place it wrote itself', () => {
  const from = { id: 'c1', name: 'atlas', app: 'build', display: ':1', number: 1, urgent: false };
  expect(rowDetail([notice('API token created', `All green.${FROM}`, { from })])).toEqual({ what: 'atlas', where: '' });
});
