// Home's setup panel in a terminal (parts/SetupPanel.tsx through the terminal kit): the All-realms view of an account
// with no computer yet. A redeem whose answer may have gone through is held: the panel says so and that no read can
// tell, never "that code did not work", and nothing is sent again until the hold ends (the person's warned Stop
// tracking: no read the API gives proves a code was spent, so no Check again is offered).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Lost answer: "may have gone through", no read can tell (no Check again), a second code is never sent | 'a lost redeem is held …' |
// | 2 | Lost answer: Stop tracking asks in the page's words, then frees it | 'a lost redeem offers only Stop tracking …' |
// | 3 | A busy server (429) is not "that code did not work" | 'a busy server …' |
// | 4 | A 200 with a block reason says the code cannot be used | 'a redeem answered 200 …' |
// | 5 | Reinstalled server: title, body, and Open Projects goes to Computers | 'reinstalled: …' |
// | 6 | On the list: the status in words, how long it can take, the email line; no picture needed to read it | 'waiting: …' |
// | 7 | Asked for a code: the offers first, "or" on a line of its own, then the code | 'an invite: …' |
// | 8 | Reinstalled server and a new machine reserved: the reservation, no Rent | 'reserved: …' |
// | 9 | Ended server and a new machine reserved: the reservation, no Rent, no word of renting; with none, Rent | 'ended: …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import kit from '../../kit/strings.en.json';
import kitStates from '../../kit/states/strings.en.json';
import computers from '../computers/strings.en.json';
import { onboardingStrings as offers } from '../onboarding/fixtures.links';
import { sent } from './fixtures';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
const named = (name: string, role?: string, within: readonly SemNode[] = tree()): SemNode[] => flat(within).filter((n) => n.name === name && (!role || n.role === role));
/** The control of that name inside the pending banner (role alert), not one of the page's own. */
const inBanner = (name: string): SemNode | undefined => {
  const banner = flat(tree()).find((n) => n.role === 'alert' && flat(n.children).some((c) => c.name.includes(kit['outcome.pending.title'])));
  return banner ? flat(banner.children).find((n) => n.name === name && n.actions.includes('press')) : undefined;
};
const redeemButton = (): SemNode | undefined => named(strings['setup.invite.redeem'], 'button')[0];
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 8 && !ok(); i++) await s!.settle(); }
async function press(n: SemNode | undefined): Promise<void> {
  expect(n).toBeDefined();
  act(n!, 'press');
  await s!.settle();
}
async function type(code: string): Promise<void> {
  const field = named(strings['setup.invite.field'], 'textbox')[0];
  expect(field).toBeDefined();
  act(field!, 'setValue', code);
  await s!.settle();
}

// The setup panel shows in the All-realms view only (pages/home/data.ts accountEmpty): the fixture opens on one realm,
// so each case switches to All realms before the app is built.
const allRealms = async (): Promise<void> => {
  const { switchTo } = (await import('../../core/realm')) as { switchTo(t: string): Promise<boolean> };
  expect(await switchTo('all')).toBe(true);
};
async function open(fx: string, wrapHoody?: Parameters<typeof renderPage>[0]['wrapHoody']): Promise<void> {
  s = await renderPage({ page: 'home', fx, cols: 120, rows: 40, afterBoot: allRealms, ...(wrapHoody ? { wrapHoody } : {}) });
  await s.settle();
  await until(() => says(strings['setup.invite.field']) || says(strings['setup.reinstalled.title']) || says(strings['setup.expired.title']));
  clean();
}
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.frame).not.toContain('could not be drawn');
}
const pending = (): boolean => says(kit['outcome.pending.title']);
/** Nothing on the page says the code was refused or the send failed. */
function neverFailed(): void {
  for (const no of [strings['setup.inviteFailed.title'], strings['setup.inviteFailed.fieldError'], strings['setup.redeem.trouble'], kit['outcome.failed.title']]) expect(says(no)).toBe(false);
}

test('a lost redeem is held: it may have gone through, no read can tell, and a second code is never sent', async () => {
  await open('inviteRedeemLost');
  // Nothing typed: pressing Redeem sends nothing and asks for a code inline.
  await press(redeemButton());
  expect(sent.redeem).toBe(0);
  expect(says(strings['setup.invite.typeFirst'])).toBe(true);
  await type('abc123');
  expect(redeemButton()?.states.disabled).toBeUndefined();
  await press(redeemButton());
  await until(pending);
  expect(sent.redeem).toBe(1);
  expect(pending()).toBe(true);
  expect(says(strings['setup.invite.field'])).toBe(true);
  expect(says(strings['setup.redeemUnclear'])).toBe(true);
  expect(inBanner(kit['outcome.pending.check'])).toBeUndefined();
  expect(inBanner(kitStates['err.stopTracking'])).toBeDefined();
  neverFailed();

  // Another code while the first answer is unknown: the button stays off, and a click on it sends nothing.
  await type('zzz999');
  const off = redeemButton();
  expect(off?.states.disabled).toBe(true);
  act(off!, 'click', undefined, { force: true });
  await s!.settle();
  expect(sent.redeem).toBe(1);
  expect(pending()).toBe(true);
  expect(redeemButton()?.states.disabled).toBe(true);
  expect(sent.redeem).toBe(1);
  neverFailed();
  clean();
}, 240_000);

test('a lost redeem offers only Stop tracking: it asks first, then frees the code field', async () => {
  await open('inviteRedeemRecover');
  await type('abc123');
  await press(redeemButton());
  await until(pending);
  expect(sent.redeem).toBe(1);
  expect(inBanner(kit['outcome.pending.check'])).toBeUndefined();

  // Stop tracking: the page's own warning (setup could run twice), a danger dialog.
  await press(inBanner(kitStates['err.stopTracking']));
  const dialog = () => flat(tree()).find((n) => (n.role === 'dialog' || n.role === 'alertdialog') && n.name === strings['setup.dismiss.title']);
  await until(() => dialog() !== undefined);
  expect(dialog()).toBeDefined();
  expect(says(strings['setup.dismiss.body'])).toBe(true);
  await press(named(strings['setup.dismiss.confirm'], 'button', [dialog()!])[0]);
  await until(() => !pending());
  expect(dialog()).toBeUndefined();
  expect(pending()).toBe(false);
  expect(sent.redeem).toBe(1);

  // The hold is over: a typed code can be redeemed again.
  await type('abc123');
  expect(redeemButton()?.states.disabled).toBeUndefined();
  neverFailed();
  clean();
}, 240_000);

test('a busy server is not "that code did not work"', async () => {
  await open('inviteTrouble');
  await type('abc123');
  await press(redeemButton());
  await until(() => says(strings['setup.redeem.trouble']));
  expect(says(strings['setup.redeem.trouble'])).toBe(true);
  expect(says(strings['setup.inviteFailed.fieldError'])).toBe(false);
  expect(says(strings['setup.invite.field'])).toBe(true);
  expect(pending()).toBe(false);
  // Nothing is held: another code can be sent.
  await type('abc123');
  expect(redeemButton()?.states.disabled).toBeUndefined();
  clean();
}, 240_000);

test('a redeem answered 200 with a block reason says the code cannot be used', async () => {
  await open('inviteBlocked200');
  await type('abc123');
  await press(redeemButton());
  await until(() => says(strings['setup.blocked.code']));
  expect(says(strings['setup.blocked.code'])).toBe(true);
  expect(says(strings['setup.invite.field'])).toBe(true);
  expect(pending()).toBe(false);
  clean();
}, 240_000);

test('reinstalled: the panel says what happened, and Open Projects goes to Computers', async () => {
  await open('reinstalled');
  expect(says(strings['setup.reinstalled.title'])).toBe(true);
  expect(says(strings['setup.reinstalled.body'])).toBe(true);
  // The page title sits on the top bar's first line.
  // The page header's title (the top bar names no page).
  const top = (): string => flat(tree()).filter((n) => n.role === 'heading' && n.level === 1).map((n) => n.name ?? '').join(' ');
  expect(top()).not.toContain(computers.title);
  await press(named(strings['setup.reinstalled.go'], 'button')[0]);
  await until(() => top().includes(computers.title));
  expect(top()).toContain(computers.title);
}, 240_000);

/** The account has reserved a new machine that is not there yet. */
const reserved: Parameters<typeof open>[1] = (inner) => async (method, url, body, opts, meta) => {
  const status = { free_eligible: true, free_ineligibility_reason: null, gate_enabled: false, unlocked: false, has_free_server: false, can_claim: true, claim_blocked_reason: 'none', signup_code_failed: false, hold: null, free_server_waiting: false, claim_check: null };
  if (url.includes('/free-tier-status')) return { statusCode: 200, message: 'Free-tier status retrieved', data: status };
  if (url.includes('/reservations')) return { data: [{ id: 'a'.repeat(24), state: 'pending' }], total: 1, limit: 200, offset: 0 };
  return inner(method, url, body, opts, meta);
};

test('ended: a new machine that is reserved stands in the place of another server to rent; with none reserved Rent is there', async () => {
  await open('expired', reserved);
  await until(() => says(kitStates['availability.paidReserved']));
  expect(says(strings['setup.expired.title'])).toBe(true);
  expect(says(kitStates['availability.paidReserved'])).toBe(true);
  expect(named(kitStates['availability.reservations'], 'link')).toHaveLength(1);
  expect(named(strings['setup.rent'], 'button')).toHaveLength(0);
  expect(says(strings['setup.expired.bodyReserved'])).toBe(true);
  expect(says(strings['setup.expired.body'])).toBe(false);
  s!.close();
  await open('expired');
  expect(says(strings['setup.expired.body'])).toBe(true);
  expect(named(strings['setup.rent'], 'button')).toHaveLength(1);
  expect(says(kitStates['availability.paidReserved'])).toBe(false);
}, 240_000);

test('ended, and the reservations cannot be read: that is said with the way to them and Try again, and no server is offered for rent', async () => {
  const unread: Parameters<typeof open>[1] = (inner) => {
    const answer = reserved(inner);
    return async (method, url, body, opts, meta) => {
      if (url.includes('/reservations')) throw Object.assign(new Error('down'), { status: 500, code: 'SERVER_ERROR' });
      return answer(method, url, body, opts, meta);
    };
  };
  await open('expired', unread);
  await until(() => says(kitStates['availability.reservedUnread']));
  expect(says(strings['setup.expired.title'])).toBe(true);
  expect(says(kitStates['availability.reservedMaybe'])).toBe(true);
  expect(named(kitStates['availability.reservations'], 'link')).toHaveLength(1);
  expect(named(kitStates['availability.retry'], 'button')).toHaveLength(1);
  expect(named(strings['setup.rent'], 'button')).toHaveLength(0);
}, 240_000);

test('reserved: a reinstalled server and a new machine that is reserved, the reservation with the way to it and no second server to rent', async () => {
  await open('reinstalled', reserved);
  expect(says(strings['setup.reinstalled.title'])).toBe(true);
  expect(says(kitStates['availability.paidReserved'])).toBe(true);
  expect(named(kitStates['availability.reservations'], 'link')).toHaveLength(1);
  expect(named(strings['setup.reinstalled.go'], 'button')).toHaveLength(1);
  expect(named(strings['setup.rentFirst'], 'button')).toHaveLength(0);
}, 240_000);

test('an invite: the offers, a line of its own with "or", then the code\'s title, what it gives and its field', async () => {
  await open('invite');
  await until(() => says(offers['offer.codeTitle']));
  const at = (ok: (n: SemNode) => boolean): number => flat(tree()).findIndex(ok);
  const places = [
    at((n) => n.name === offers['offer.metal.go']),
    at((n) => n.name === offers['offer.or']),
    at((n) => n.role === 'heading' && n.name === offers['offer.codeTitle']),
    at((n) => n.name === offers['offer.code']),
    at((n) => n.role === 'textbox' && n.name === strings['setup.invite.field']),
  ];
  expect(places).not.toContain(-1);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  clean();
}, 240_000);

test('waiting: the status, how long it can take and the email line are all words', async () => {
  s = await renderPage({ page: 'home', fx: 'waiting', cols: 120, rows: 40, afterBoot: allRealms });
  await s.settle();
  await until(() => says(strings['setup.waiting.title']));
  clean();
  for (const key of ['setup.waiting.title', 'setup.waiting.status', 'setup.waiting.body', 'setup.waiting.when', 'setup.waiting.email'] as const) {
    expect(says(strings[key])).toBe(true);
  }
  // The wait is never drawn as a measure: no progress bar and no meter in the panel's tree.
  expect(flat(tree()).some((n) => n.role === 'progressbar' || n.role === 'meter')).toBe(false);
}, 240_000);
