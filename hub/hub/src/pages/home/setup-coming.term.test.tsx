// "Being prepared" in a terminal, after the free server became the account's while Home was open (the check done in a
// browser, then the claim). Home shows the computer being prepared only on evidence, checks for it on a bounded
// timer, and stops showing it once the computer exists anywhere in the account.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A named realm with no computers: the claim, then the computer arrives in no realm: preparation ends, the realm's own empty card shows, and the checks stop | 'Personal: the computer arrives in no realm …' |
// | 2 | Reason none after the check (no claim): never "being prepared" | 'Personal: no claim …' |
// | 3 | The computer arrived, then the list is empty again: never "being prepared" again | 'arrived, then gone …' |
// | 4 | A check that fails stops the checks; Check again that answers starts them again | 'a failed check …' |
// | 5 | "Checking for" counts from the claim on the clock; after about an hour the checks stop and Check again is offered | 'the clock …' |
// | 6 | The Computers page does not read the setup state again by itself: mid-claim it keeps its check panel (never "Get your first computer") | 'Computers …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setupAwayPoll } from '../../core/setup';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import computers from '../computers/strings.en.json';
import { ownedPoll } from './data';
import strings from './strings.en.json';

let s: PageSession | null = null;
const was = { away: setupAwayPoll.ms, owned: { ...ownedPoll } };
// The page's clock moved forward by `shift` (the fixture clock stays frozen under it); put back before the session closes.
let unshift: (() => void) | null = null;
function shiftClock(): { ms: number } {
  const shift = { ms: 0 };
  const Held = globalThis.Date;
  globalThis.Date = new Proxy(Held, { get: (T, k, r) => (k === 'now' ? () => Held.now() + shift.ms : Reflect.get(T, k, r)) });
  unshift = () => { globalThis.Date = Held; };
  return shift;
}
afterEach(() => { unshift?.(); unshift = null; s?.close(); s = null; setupAwayPoll.ms = was.away; Object.assign(ownedPoll, was.owned); });

const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
async function until(ok: () => boolean, tries = 60): Promise<void> { for (let i = 0; i < tries && !ok(); i++) { await wait(50); await s!.settle(); } }
async function idle(ticks: number): Promise<void> { for (let i = 0; i < ticks; i++) { await wait(50); await s!.settle(); } }
function fast(): void {
  setupAwayPoll.ms = 60;
  Object.assign(ownedPoll, { ms: 60, max: 2, slowMs: 150 });
}
const atlas = { id: 'a'.repeat(24), name: 'atlas', status: 'running', project_id: 'b'.repeat(24), server_name: 'n12', realm_ids: [], created_at: '2026-11-11T08:59:00.000Z', server: { country: 'SG', city: 'Singapore' } };

// Every named realm counted 0 (a new account): the free computer lands in no realm.
const zeroRealms = async (): Promise<void> => {
  const { seedForFixtures } = (await import('../../core/realm')) as unknown as { seedForFixtures(o: object): void };
  const { fixtureWorld: w } = (await import('../../core/world')) as unknown as { fixtureWorld: { realms: { id: string; name: string; tint: string }[] } };
  seedForFixtures({ list: w.realms.map((r) => r.id), usage: Object.fromEntries(w.realms.map((r) => [r.id, { computers: 0 }])), aliases: Object.fromEntries(w.realms.map((r) => [r.id, r.name])), colors: Object.fromEntries(w.realms.map((r) => [r.id, r.tint])) });
};
const allRealms = async (): Promise<void> => {
  await zeroRealms();
  const { switchTo } = (await import('../../core/realm')) as { switchTo(t: string): Promise<boolean> };
  expect(await switchTo('all')).toBe(true);
};

interface World { full?: boolean; reason: string | null; made: boolean; failStatus: boolean; list: number; status: number; acct: number; hold?: Promise<void> }
const world = (): World => ({ reason: null, made: false, failStatus: false, list: 0, status: 0, acct: 0 });
function wrap(w: World) {
  return (inner: (...a: never[]) => Promise<unknown>) => async (method: string, url: string, body: unknown, opts: unknown, meta: unknown): Promise<unknown> => {
    const get = method.toUpperCase() === 'GET';
    const call = inner as unknown as (...a: unknown[]) => Promise<unknown>;
    if (get && url.includes('/users/me/free-tier-status')) {
      w.status += 1;
      if (w.hold) await w.hold;
      if (w.failStatus) throw { kind: 'unavailable', status: 503, code: 'UNAVAILABLE' };
      if (w.full) return { statusCode: 200, message: 'OK', data: {
        free_eligible: true, free_ineligibility_reason: null, gate_enabled: true, unlocked: false, has_free_server: !!w.reason,
        can_claim: false, signup_code_failed: false, claim_blocked_reason: w.reason ?? 'check_required', free_server_waiting: false, hold: null,
        claim_check: w.reason ? null : { state: 'invited', invited_at: '2026-11-20T09:00:00.000Z', ahead: false,
          passed_at: null, review_reason: null, refused_reason: null, can_start: true },
      } };
      if (w.reason) return { data: { claim_blocked_reason: w.reason, free_server_waiting: false } };
    }
    if (get && w.full && /\/servers(\?|$)/.test(url)) {
      return { data: w.reason ? [{ status: 'active', is_free_tier: true, server: { id: 'a'.repeat(24), is_ready: w.made } }] : [] };
    }
    if (get && /\/computers(\?|$)/.test(url) && !url.includes('include_expired')) {
      if (/limit=1(&|$)/.test(url)) w.acct += 1; else w.list += 1;
      return { data: { computers: w.made ? [atlas] : [] } };
    }
    if (get && /\/realms(\?|$)/.test(url)) {
      const r = (await call(method, url, body, opts, meta)) as { data?: { usage?: Record<string, object> } } | undefined;
      const u = r?.data?.usage;
      if (u && typeof u === 'object') for (const k of Object.keys(u)) u[k] = { ...u[k], computers: 0 };
      return r;
    }
    return call(method, url, body, opts, meta);
  };
}
const PREP = strings['setup.provisioning.title'];
const CHECK = strings['setup.checkRequired.title'];
const reads = (w: World): number => w.list + w.status + w.acct;
/** The frame right of the sidebar as one line: text wrapped over rows reads whole. */
const main = (): string => s!.frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1).replace(/[│┃║└┘┌┐─╭╮╰╯]/g, ' ')).join(' ').replace(/\s+/g, ' ');

async function claimed(w: World, afterBoot: () => Promise<void>, page = 'home'): Promise<void> {
  // A page that never goes quiet (reads without end) must fail at the named expect, not by the test's timeout.
  s = await renderPage({ page, fx: page === 'home' ? 'checkRequired' : 'emptyCheckRequired', cols: 120, rows: 40, settleMs: 1500, afterBoot, wrapHoody: wrap(w) as never });
  await s.settle();
  await until(() => s!.frame.includes(page === 'home' ? CHECK : computers['zero.checkRequired.title']));
}

test('a full status and an unready free slice keep preparation visible until the computer arrives', async () => {
  fast();
  const w = world();
  w.full = true;
  await claimed(w, allRealms);
  expect(s!.frame).toContain(CHECK);
  w.reason = 'already_claimed';
  await until(() => s!.frame.includes(PREP));
  expect(s!.frame).toContain(PREP);
  w.made = true;
  await until(() => s!.frame.includes('atlas'), 80);
  expect(s!.frame).toContain('atlas');
  expect(s!.frame).not.toContain(PREP);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('Personal: the computer arrives in no realm: preparation ends, the realm shows as empty, and the checks stop', async () => {
  fast();
  const w = world();
  await claimed(w, zeroRealms);
  expect(s!.frame).toContain(CHECK);
  w.reason = 'already_claimed';
  await until(() => s!.frame.includes(PREP));
  expect(s!.frame).toContain(PREP);
  // The computer is made, in no realm: the account-wide read sees it.
  w.made = true;
  await until(() => !s!.frame.includes(PREP), 80);
  expect(s!.frame).not.toContain(PREP);
  expect(s!.frame).toContain(strings['empty.title'].replace('{{realm}}', 'Personal'));
  // The checks have ended: no read by itself any more.
  await idle(6);
  const at = reads(w);
  await idle(20);
  expect(reads(w)).toBe(at);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('Personal: no claim after the check (reason none): never "being prepared"', async () => {
  fast();
  const w = world();
  await claimed(w, zeroRealms);
  w.reason = 'none';
  await until(() => !s!.frame.includes(CHECK));
  await idle(20);
  expect(s!.frame).not.toContain(CHECK);
  expect(s!.frame).not.toContain(PREP);
  // The account has no server at all, so the page says that of the account, not of this one realm.
  expect(s!.frame).toContain(strings['empty.titleAll']);
  expect(s!.frame).not.toContain(strings['empty.title'].replace('{{realm}}', 'Personal'));
  expect(s!.failures).toEqual([]);
}, 240_000);

test('arrived, then gone: a list that is empty again never shows "being prepared" again', async () => {
  fast();
  const w = world();
  await claimed(w, allRealms);
  w.reason = 'already_claimed';
  await until(() => s!.frame.includes(PREP));
  w.made = true;
  const context = (): boolean => s!.frame.split('\n').some((l) => l.includes('All realms') && l.includes('atlas'));
  await until(context, 80);
  expect(context()).toBe(true);
  w.made = false;
  const { computersPage } = (await import('../../core')) as unknown as { computersPage: { invalidate(): Promise<unknown> } };
  await computersPage.invalidate();
  await until(() => !context(), 40);
  await idle(20);
  expect(context()).toBe(false);
  expect(s!.frame).not.toContain(PREP);
  expect(s!.frame).toContain(strings['empty.titleAll']);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('a failed check stops the checks; Check again that answers starts them again', async () => {
  fast();
  const w = world();
  await claimed(w, allRealms);
  w.reason = 'already_claimed';
  await until(() => s!.frame.includes(PREP));
  await idle(6);
  w.failStatus = true;
  await until(() => s!.frame.includes(strings['setup.capacity.again']));
  expect(s!.frame).toContain(strings['setup.capacity.again']);
  await idle(4);
  const at = reads(w);
  await idle(30);
  expect(reads(w)).toBe(at);
  // Check again, answering: the checks go on, and the computer that came is found.
  w.failStatus = false;
  w.made = true;
  const r = s!.renderer as unknown as { root: never; stdin: never };
  const focused = (): string | undefined => focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name;
  for (let i = 0; i < 80 && focused() !== strings['setup.capacity.again']; i++) await s!.keys.press('tab');
  expect(focused()).toBe(strings['setup.capacity.again']);
  await s!.keys.press('return');
  await until(() => s!.frame.split('\n').some((l) => l.includes('All realms') && l.includes('atlas')), 80);
  expect(s!.frame.split('\n').some((l) => l.includes('All realms') && l.includes('atlas'))).toBe(true);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('the clock: "Checking for" counts from the claim; after about an hour the checks stop and Check again is offered', async () => {
  fast();
  const w = world();
  await claimed(w, allRealms);
  w.reason = 'already_claimed';
  await until(() => s!.frame.includes(PREP));
  // Fifteen minutes later on the clock (a handful of checks at test speed).
  const shift = shiftClock();
  shift.ms = 15 * 60_000;
  const at15 = strings['setup.provisioning.elapsed'].replace('{{time}}', strings['setup.time.minutes'].replace('{{count}}', '15'));
  await until(() => s!.frame.includes(at15), 6);
  expect(s!.frame).toContain(at15);
  // More checks with the clock held: the time stays (it is the clock's, not the number of checks).
  await idle(10);
  expect(s!.frame).toContain(at15);
  // An hour and more: the checks stop, and the panel says so with Check again.
  shift.ms = 61 * 60_000;
  await until(() => s!.frame.includes(strings['setup.provisioning.stopped']), 40);
  expect(s!.frame).toContain(strings['setup.provisioning.stopped']);
  expect(s!.frame).toContain(PREP);
  // Stopped, the body does not say the page checks automatically (read across wrapped lines, right of the sidebar).
  const autoCheck = strings['setup.provisioning.body'].split('. ')[0]!;
  expect(autoCheck).toContain('automatically');
  expect(main()).not.toContain(autoCheck);
  expect(main()).toContain(strings['setup.provisioning.bodyStopped']);
  await idle(4);
  const at = reads(w);
  await idle(20);
  expect(reads(w)).toBe(at);
  // Check again shows that it checks: busy while its read is out, then the read is made.
  const r = s!.renderer as unknown as { root: never; stdin: never };
  const focused = () => focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }));
  for (let i = 0; i < 200 && focused()?.name !== strings['setup.capacity.again']; i++) await s!.keys.press('tab');
  expect(focused()?.name).toBe(strings['setup.capacity.again']);
  let release = (): void => {};
  w.hold = new Promise((ok) => { release = ok; });
  await s!.keys.press('return');
  expect(focused()?.states.busy).toBe(true);
  w.hold = undefined;
  release();
  await idle(4);
  expect(focused()?.states.busy).toBeUndefined();
  expect(reads(w)).toBeGreaterThan(at);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('Computers mid-claim keeps its check panel: it does not read the setup state again by itself', async () => {
  fast();
  const w = world();
  await claimed(w, allRealms, 'computers');
  expect(s!.frame).toContain(computers['zero.checkRequired.title']);
  w.reason = 'already_claimed';
  await idle(30);
  expect(s!.frame).not.toContain(computers['zero.empty.create']);
  expect(s!.frame).toContain(computers['zero.checkRequired.title']);
  expect(s!.failures).toEqual([]);
}, 240_000);
