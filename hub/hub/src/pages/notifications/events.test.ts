// Vitest: what a notice is about and where it leads (events.ts). The table below is every title the platform sends
// today, with the type and level it sends it at: each one files under its kind, speaks as loudly as it should and leads
// to its page. A title the table does not know falls back on the notice's type and level.
import { describe, expect, it } from 'vitest';
import type { Notice } from './data';
import { ACTION_PAGE, KINDS, RULES, eventOf, tokenNameOf, type ActionId, type KindId, type Level } from './events';
import strings from './strings.en.json';

type Sent = [title: string, type: Notice['type'], severity: Notice['severity'], kind: KindId, level: Level, primary?: ActionId, secondary?: ActionId];

// One line per notice the platform writes (a name in a title is an example).
const SENT: readonly Sent[] = [
  ["Computer 'atlas' is now running", 'STATUS_UPDATE', 'SUCCESS', 'computers', 'quiet', 'computers'],
  ['Computer failed', 'STATUS_UPDATE', 'ERROR', 'computers', 'needs', 'computers'],
  ['Computer no longer available', 'STATUS_UPDATE', 'WARNING', 'computers', 'shown', 'projects'],
  ['Computers Expired', 'STATUS_UPDATE', 'WARNING', 'computers', 'shown', 'projects'],
  ['Storage Share Expiring Soon', 'STATUS_UPDATE', 'WARNING', 'computers', 'shown', 'computers'],
  ['Storage Share Expired', 'STATUS_UPDATE', 'INFO', 'computers', 'quiet'],
  ['Support reply', 'STATUS_UPDATE', 'INFO', 'support', 'quiet', 'support'],
  ['Your server order is running late', 'STATUS_UPDATE', 'WARNING', 'servers', 'shown', 'reservations'],
  ['Your server reservation was refunded', 'STATUS_UPDATE', 'INFO', 'servers', 'quiet', 'wallet'],
  ['Your server is ready', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'servers'],
  ['Server rental expiring soon', 'STATUS_UPDATE', 'WARNING', 'servers', 'needs', 'servers'],
  ['Server rental expiring soon', 'STATUS_UPDATE', 'ERROR', 'servers', 'needs', 'servers'],
  ['Server hold period ending: data will be deleted', 'STATUS_UPDATE', 'ERROR', 'servers', 'needs', 'servers'],
  ['Server in hold: action required', 'STATUS_UPDATE', 'WARNING', 'servers', 'needs', 'servers'],
  ['Server rental confirmed', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'servers'],
  ['Server rental extended', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'servers'],
  ['Server assigned to your account', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'servers'],
  ['Your free server is ready', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'servers'],
  ['Free server assigned', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'servers'],
  ['Your Free plan check is open', 'STATUS_UPDATE', 'INFO', 'servers', 'quiet', 'viewStatus'],
  ['Your check is complete', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'viewStatus'],
  ['Check passed', 'STATUS_UPDATE', 'SUCCESS', 'servers', 'quiet', 'viewStatus'],
  ['Our team is taking a look', 'STATUS_UPDATE', 'INFO', 'servers', 'quiet', 'viewStatus'],
  ['Claim your free server', 'STATUS_UPDATE', 'INFO', 'servers', 'quiet', 'viewStatus'],
  ['Complete the check for your free server', 'STATUS_UPDATE', 'INFO', 'servers', 'quiet', 'viewStatus'],
  ['Notice about one of your servers', 'ANNOUNCEMENT', 'WARNING', 'servers', 'needs', 'notices'],
  ['Notice about your email', 'ANNOUNCEMENT', 'WARNING', 'account', 'needs', 'notices'],
  ['Paid subserver renewed', 'BILLING', 'SUCCESS', 'billing', 'quiet', 'subscriptions'],
  ['Paid server renewed', 'BILLING', 'SUCCESS', 'billing', 'quiet', 'subscriptions'],
  ['Payment received', 'BILLING', 'SUCCESS', 'billing', 'quiet', 'wallet'],
  ['Paid subserver "Standard" renews soon', 'BILLING', 'INFO', 'billing', 'quiet', 'subscriptions'],
  ['Paid subserver "Standard" renews soon', 'BILLING', 'WARNING', 'billing', 'needs', 'subscriptions'],
  ['Paid subserver "Standard": renewal needs attention', 'BILLING', 'ERROR', 'billing', 'needs', 'funds', 'subscriptions'],
  ['Standard stopped: renewal not paid', 'BILLING', 'ERROR', 'billing', 'needs', 'subscriptions', 'wallet'],
  ['Standard stopped: the paid month ended', 'BILLING', 'ERROR', 'billing', 'needs', 'subscriptions', 'wallet'],
  ['Standard ended: auto-renew was off', 'BILLING', 'ERROR', 'billing', 'needs', 'subscriptions', 'wallet'],
  ['Standard will be deleted in 3 days', 'BILLING', 'ERROR', 'billing', 'needs', 'subscriptions', 'wallet'],
  ['Standard was permanently deleted', 'BILLING', 'WARNING', 'billing', 'quiet'],
  ['API token created', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'keys', 'revoke'],
  ['API token copied', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'keys', 'revoke'],
  ['API token settings changed', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'keys', 'revoke'],
  ['API token scope expanded', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'keys', 'revoke'],
  ['Email change requested', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['Email address changed', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['Email change undone', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['Two-factor authentication removed', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['New sign-in method linked', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['Password changed', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['Two-factor authentication enabled', 'ANNOUNCEMENT', 'SUCCESS', 'security', 'quiet', 'account'],
  ['Two-factor authentication disabled', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['2FA backup codes regenerated', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['Token gate enabled', 'ANNOUNCEMENT', 'SUCCESS', 'security', 'quiet', 'account'],
  ['Token gate disabled', 'ANNOUNCEMENT', 'WARNING', 'security', 'quiet', 'account', 'sessions'],
  ['Account banned', 'ANNOUNCEMENT', 'WARNING', 'account', 'shown', 'support'],
  ['Account reinstated', 'ANNOUNCEMENT', 'INFO', 'account', 'quiet'],
  ['Email verified', 'ANNOUNCEMENT', 'WARNING', 'account', 'quiet', 'support'],
  ['Added to project', 'ANNOUNCEMENT', 'INFO', 'projects', 'quiet', 'projects'],
  ['Project access updated', 'ANNOUNCEMENT', 'INFO', 'projects', 'quiet', 'projects'],
  ['Removed from project', 'ANNOUNCEMENT', 'WARNING', 'projects', 'quiet'],
];

const notice = (title: string, type: Notice['type'], severity: Notice['severity'], more: Partial<Notice> = {}) => ({ title, type, severity, ...more });

describe('every notice the platform sends', () => {
  it.each(SENT)('%s (%s, %s): %s, %s', (title, type, severity, kind, level, primary, secondary) => {
    const ev = eventOf(notice(title, type, severity));
    expect(ev.kind).toBe(kind);
    expect(ev.level).toBe(level);
    expect(ev.primary).toBe(primary);
    expect(ev.secondary).toBe(secondary);
  });

  it('every rule of the table is met by a title above, and each title by one rule first', () => {
    for (const r of RULES) {
      const hit = SENT.filter(([title]) => (typeof r.match === 'string' ? r.match === title : r.match.test(title)));
      expect(hit.length, String(r.match)).toBeGreaterThan(0);
    }
  });

  it('a sign-in, key or account change is marked as security; nothing else is', () => {
    const security = SENT.filter(([title, type, severity]) => eventOf(notice(title, type, severity)).security).map(([title]) => title);
    expect(security).toContain('API token created');
    expect(security).toContain('Password changed');
    expect(security).toContain('Email verified');
    for (const [title, type, severity, kind] of SENT) {
      if (kind !== 'security' && title !== 'Email verified') expect(eventOf(notice(title, type, severity)).security, title).toBe(false);
    }
  });

  it('only notices that say one thing many times fold: a started computer, a renewal, a payment, a token change', () => {
    const folds = [...new Set(SENT.filter(([title, type, severity]) => eventOf(notice(title, type, severity)).folds).map(([title]) => title))];
    expect(folds).toEqual([
      "Computer 'atlas' is now running",
      'Paid subserver renewed',
      'Paid server renewed',
      'Payment received',
      'API token created',
      'API token copied',
      'API token settings changed',
      'API token scope expanded',
    ]);
  });

  it('a token notice is a security note, not a warning: no level, though the platform sends it as one', () => {
    expect(eventOf(notice('API token created', 'ANNOUNCEMENT', 'WARNING'))).toEqual({ kind: 'security', level: 'quiet', security: true, primary: 'keys', secondary: 'revoke', folds: true });
  });
});

describe('news, links and titles the table does not know', () => {
  it('a notice written for every account is news from Hoody, whatever its title says', () => {
    expect(eventOf(notice('Computer failed', 'STATUS_UPDATE', 'ERROR', { global: true }))).toEqual({ kind: 'news', level: 'shown', security: false, folds: false });
    expect(eventOf(notice('Hoody SDK and CLI 1.0.2', 'ANNOUNCEMENT', 'INFO', { global: true })).kind).toBe('news');
  });

  it('news the platform marked keeps its level (an incident, a planned stop); plain news has none', () => {
    expect(eventOf(notice('Network incident in Frankfurt', 'STATUS_UPDATE', 'ERROR', { global: true })).level).toBe('shown');
    expect(eventOf(notice('Planned maintenance on Sunday', 'MAINTENANCE', 'WARNING', { global: true })).level).toBe('shown');
    expect(eventOf(notice('Planned maintenance', 'MAINTENANCE', 'WARNING')).level).toBe('shown');
    expect(eventOf(notice('Hoody SDK and CLI 1.0.2', 'ANNOUNCEMENT', 'INFO', { global: true })).level).toBe('quiet');
    expect(eventOf(notice('Planned maintenance', 'MAINTENANCE', 'INFO')).level).toBe('quiet');
    // It files by its time: nothing in it waits for this person.
    expect(eventOf(notice('Network incident in Frankfurt', 'STATUS_UPDATE', 'ERROR', { global: true })).level).not.toBe('needs');
  });

  it("a notice's own link is its action: it takes the place of the kind's page, never beside it", () => {
    const link = { to: { kind: 'web' as const, href: 'https://github.com/HoodyNetwork/hoody-sdk' }, label: 'Release notes' };
    expect(eventOf(notice('Hoody SDK and CLI 1.0.2', 'ANNOUNCEMENT', 'INFO', { global: true, link })).primary).toBe('link');
    expect(eventOf(notice('Payment received', 'BILLING', 'SUCCESS', { link: { to: { kind: 'hub', path: '/billing?view=wallet' }, label: 'Open wallet' } }))).toMatchObject({ kind: 'billing', primary: 'link' });
    expect(eventOf(notice('Something new', 'BILLING', 'INFO', { link })).primary).toBe('link');
  });

  it('an unknown title files by its type; a warning or an error among computers and billing waits for the person', () => {
    expect(eventOf(notice('Give your AI its own computers', 'ANNOUNCEMENT', 'INFO'))).toEqual({ kind: 'news', level: 'quiet', security: false, folds: false });
    expect(eventOf(notice('Planned maintenance', 'MAINTENANCE', 'WARNING')).kind).toBe('news');
    expect(eventOf(notice('Something about your account', 'ANNOUNCEMENT', 'WARNING'))).toEqual({ kind: 'account', level: 'shown', security: false, primary: 'account', folds: false });
    expect(eventOf(notice('Computer atlas stopped', 'STATUS_UPDATE', 'ERROR'))).toEqual({ kind: 'computers', level: 'needs', security: false, primary: 'computers', folds: false });
    expect(eventOf(notice('Computer atlas is running', 'STATUS_UPDATE', 'SUCCESS'))).toMatchObject({ kind: 'computers', level: 'quiet', primary: 'computers' });
    expect(eventOf(notice('Rental ends in 3 days', 'BILLING', 'WARNING'))).toEqual({ kind: 'billing', level: 'needs', security: false, primary: 'subscriptions', folds: false });
    expect(eventOf(notice('Anything', undefined, 'ERROR'))).toEqual({ kind: 'other', level: 'shown', security: false, folds: false });
    expect(eventOf(notice('Anything', undefined, 'INFO'))).toEqual({ kind: 'other', level: 'quiet', security: false, folds: false });
  });

  it('no notice leads to the logs: it does not name its computer, and Logs would open whichever one is chosen', () => {
    expect(eventOf(notice('Computer failed', 'STATUS_UPDATE', 'ERROR', { message: 'ember on fra-7 entered FAILED state. Open the logs to see why.' }))).toMatchObject({ primary: 'computers' });
    expect(eventOf(notice('Computer failed', 'STATUS_UPDATE', 'ERROR', { message: 'Open the logs to see why.' })).secondary).toBeUndefined();
    expect(eventOf(notice('Computer atlas stopped', 'STATUS_UPDATE', 'ERROR', { message: 'Start it again from Computers, or open the logs to see what happened.' })).secondary).toBeUndefined();
    expect(Object.keys(ACTION_PAGE)).not.toContain('logs');
  });

  it('a renewal that needs attention asks for money only when the wallet cannot pay', () => {
    const title = 'Paid subserver ember: renewal needs attention';
    // Auto-renew is off on a wallet that could pay: the way on is the subscription, and no funds are asked for.
    expect(eventOf(notice(title, 'BILLING', 'WARNING', { message: 'Auto-renew is off: ember ends on Dec 3. Turn auto-renew on to keep it.' }))).toEqual({ kind: 'billing', level: 'needs', security: false, primary: 'subscriptions', folds: false });
    // The wallet is short: add funds first, the subscription beside it.
    expect(eventOf(notice(title, 'BILLING', 'WARNING', { message: 'Your wallet cannot cover the renewal of ember on Dec 3. Add funds to keep it.' }))).toMatchObject({ primary: 'funds', secondary: 'subscriptions' });
    expect(eventOf(notice(title, 'BILLING', 'WARNING'))).toMatchObject({ primary: 'funds', secondary: 'subscriptions' });
  });
});

describe('the table is whole', () => {
  it('every kind and every action has its words, and every action its page', () => {
    const S = strings as Record<string, string>;
    for (const k of KINDS) expect(S[`kind.${k}`], k).toBeTruthy();
    for (const a of Object.keys(ACTION_PAGE)) expect(S[`action.${a}`], a).toBeTruthy();
    const used = new Set<string>(RULES.flatMap((r) => [r.primary, r.secondary]).filter((a): a is ActionId => a !== undefined));
    for (const a of used) expect(ACTION_PAGE[a as ActionId], a).toBeTruthy();
    expect(ACTION_PAGE.link).toBeNull();
    expect(ACTION_PAGE.link2).toBeNull();
  });
});

describe("a notice's own second link", () => {
  const X = { to: { kind: 'web' as const, href: 'https://x.com/Hoody_AI' }, label: 'Follow @Hoody_AI' };
  const TG = { to: { kind: 'web' as const, href: 'https://t.me/hoody' }, label: null };
  it('news with two links: its own link first, the second the quieter action', () => {
    expect(eventOf(notice('Hoody is on X', 'ANNOUNCEMENT', 'INFO', { global: true, link: X, secondaryLink: TG }))).toEqual({
      kind: 'news', level: 'quiet', security: false, primary: 'link', secondary: 'link2', folds: false,
    });
  });
  it('replaces a rule\'s second place, never its first', () => {
    expect(eventOf(notice('API token created', 'ANNOUNCEMENT', 'INFO', { link: X, secondaryLink: TG }))).toMatchObject({ primary: 'link', secondary: 'link2' });
  });
  it('only with a second link, and only beside a first', () => {
    expect(eventOf(notice('Hoody is on X', 'ANNOUNCEMENT', 'INFO', { global: true, link: X })).secondary).toBeUndefined();
    expect(eventOf(notice('Hoody is on X', 'ANNOUNCEMENT', 'INFO', { global: true, secondaryLink: TG }))).toEqual({ kind: 'news', level: 'quiet', security: false, folds: false });
    // A platform notice keeps its rule's second place when it has no second link.
    expect(eventOf(notice('API token created', 'ANNOUNCEMENT', 'INFO', { link: X }))).toMatchObject({ primary: 'link', secondary: 'revoke' });
  });
});

describe('tokenNameOf', () => {
  it("reads the token's name from the sentence of a token notice", () => {
    expect(tokenNameOf('A new API token "ci-deploy" was created on your account. If you didn\'t make this change, revoke it from /settings/tokens immediately.')).toBe('ci-deploy');
    expect(tokenNameOf('Security settings were changed on API token "laptop" (permissions).')).toBe('laptop');
    expect(tokenNameOf('API token "old one" scope was expanded with an additional realm.')).toBe('old one');
  });
  it('a copy notice names the new token: that is the one to revoke', () => {
    expect(tokenNameOf('An API token was copied to a new token "copy-2". If you didn\'t make this change, revoke the new token from /settings/tokens immediately.')).toBe('copy-2');
  });
  it('no name, an empty one or one over a line is no name', () => {
    expect(tokenNameOf('Your account password was just changed.')).toBeNull();
    expect(tokenNameOf('A new API token " " was created.')).toBeNull();
    expect(tokenNameOf('A new API token "a\nb" was created.')).toBeNull();
  });
});
