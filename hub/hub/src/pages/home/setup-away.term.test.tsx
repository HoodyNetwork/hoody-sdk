// Home's setup panel in a terminal, for the states that end away from the page: the free-server check is done in a
// browser and a free server comes by itself. A web page reads again when the person returns to it; a terminal hears no
// such return, so the state is read again on a slow timer (core setup.ts) and the page moves on by itself.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The check is asked: once it is done elsewhere and the server is the account's, the panel goes and the computer shows, with no key pressed | 'the check done in a browser …' |
// | 2 | A state that only a press here can end (an invite code) is never read again by itself | 'an invite panel …' |
// | 3 | Between "the server is yours" and the computer reaching the list, Home says the computer is being prepared (never "you have no computers, get one") and keeps checking, slowly, after its first checks: a late computer still shows | 'the computer comes late …' |
// | 4 | A read that fails stops the reads by themselves (no failing read every interval); the panel offers Check again | 'a failed read …' |
// | 5 | The interval grows with the wait and ends (pure) | 'the interval …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setupAwayPoll, setupAwayPollMs } from '../../core/setup';
import { onboardingStrings } from '../onboarding/fixtures.links';
import { ownedPoll } from './data';
import strings from './strings.en.json';

let s: PageSession | null = null;
const was = { away: setupAwayPoll.ms, owned: { ...ownedPoll } };
afterEach(() => { s?.close(); s = null; setupAwayPoll.ms = was.away; Object.assign(ownedPoll, was.owned); });

const allRealms = async (): Promise<void> => {
  const { switchTo } = (await import('../../core/realm')) as { switchTo(t: string): Promise<boolean> };
  expect(await switchTo('all')).toBe(true);
};
const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
/** Until the state is there, 45 seconds at most: a busy computer takes seconds for what a free one does at once. Measured with
 *  performance.now(): Date stands still in a rendered page, so a wait counted with it would never end. */
async function until(ok: () => boolean): Promise<void> { for (const end = performance.now() + 45_000; !ok() && performance.now() < end;) { await wait(50); await s!.settle(); } }
/** The state's own timer in these cases. A frame has to settle between two reads: with 60 ms a busy computer never got there, so one
 *  settle used up the quick reads (setupAwayPoll.fast) and the next read was two minutes away. */
const AWAY_MS = 1500;
/** Home's checks for the computer, as calm for the same reason. */
const OWNED = { ms: 500, slowMs: 700 };
const atlas = { id: 'a'.repeat(24), name: 'atlas', status: 'running', project_id: 'b'.repeat(24), server_name: 'n12', realm_ids: [], created_at: '2026-11-11T08:59:00.000Z', server: { country: 'SG', city: 'Singapore', display_name: 'Swift Otter' } };

test('the check done in a browser: the panel goes and the computer shows, with no key pressed', async () => {
  setupAwayPoll.ms = AWAY_MS;
  Object.assign(ownedPoll, OWNED);
  const world = { owned: false, made: false, statusReads: 0 };
  s = await renderPage({
    page: 'home', fx: 'checkRequired', cols: 120, rows: 40, afterBoot: allRealms,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (method.toUpperCase() === 'GET' && url.includes('/users/me/free-tier-status')) {
        world.statusReads += 1;
        if (world.owned) return { data: { claim_blocked_reason: 'already_claimed', free_server_waiting: false } };
      }
      if (method.toUpperCase() === 'GET' && /\/computers(\?|$)/.test(url) && !url.includes('include_expired') && world.made) return { data: { computers: [atlas] } };
      return inner(method, url, body, opts, meta);
    },
  });
  await s.settle();
  await until(() => s!.frame.includes(strings['setup.checkRequired.title']));
  expect(s.frame).toContain(strings['setup.checkRequired.title']);
  // It is read again by itself while it waits.
  const before = world.statusReads;
  await until(() => world.statusReads > before);
  expect(world.statusReads).toBeGreaterThan(before);
  expect(s.frame).toContain(strings['setup.checkRequired.title']);

  // The check is passed in a browser and the free server is the account's: the panel goes.
  world.owned = true;
  await until(() => !s!.frame.includes(strings['setup.checkRequired.title']));
  expect(s.frame).not.toContain(strings['setup.checkRequired.title']);
  // The computer is made a moment later: the list is read again until it shows.
  world.made = true;
  // Home's own line for the shown computer (the header's context: realm, computer, server), from Home's list read.
  const context = (): string => s!.frame.split('\n').find((l) => l.includes('All realms') && l.includes('Swift Otter')) ?? '';
  await until(() => context().includes('atlas'));
  expect(context()).toContain('atlas');
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
}, 240_000);

test('an invite panel is never read again by itself', async () => {
  setupAwayPoll.ms = 60;
  let statusReads = 0;
  s = await renderPage({
    page: 'home', fx: 'invite', cols: 120, rows: 40, afterBoot: allRealms,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (method.toUpperCase() === 'GET' && url.includes('/users/me/free-tier-status')) statusReads += 1;
      return inner(method, url, body, opts, meta);
    },
  });
  await s.settle();
  await until(() => s!.frame.includes(onboardingStrings['offer.title']));
  expect(s.frame).toContain(onboardingStrings['offer.title']);
  const before = statusReads;
  expect(before).toBeGreaterThan(0);
  for (let i = 0; i < 8; i++) { await wait(60); await s.settle(); }
  expect(statusReads).toBe(before);
}, 240_000);

test('the computer comes late: Home says it is being prepared, keeps checking, and shows it', async () => {
  setupAwayPoll.ms = AWAY_MS;
  Object.assign(ownedPoll, OWNED, { max: 2 });
  const world = { owned: false, made: false, listReads: 0 };
  s = await renderPage({
    page: 'home', fx: 'checkRequired', cols: 120, rows: 40, afterBoot: allRealms,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (method.toUpperCase() === 'GET' && url.includes('/users/me/free-tier-status') && world.owned) return { data: { claim_blocked_reason: 'already_claimed', free_server_waiting: false } };
      if (method.toUpperCase() === 'GET' && /\/computers(\?|$)/.test(url) && !url.includes('include_expired')) {
        world.listReads += 1;
        if (world.made) return { data: { computers: [atlas] } };
      }
      return inner(method, url, body, opts, meta);
    },
  });
  await s.settle();
  await until(() => s!.frame.includes(strings['setup.checkRequired.title']));
  world.owned = true;
  await until(() => s!.frame.includes(strings['setup.provisioning.title']));
  // The server is the account's and the computer is not on the list yet: being prepared, never "get a computer".
  expect(s.frame).toContain(strings['setup.provisioning.title']);
  expect(s.frame).not.toContain(strings['empty.titleAll']);
  expect(s.frame).not.toContain(strings['action.getComputer']);
  // The first checks (ownedPoll.max of them) pass with no computer: still being prepared, never "taking longer, retry".
  const at = world.listReads;
  await until(() => world.listReads >= at + 4);
  expect(world.listReads).toBeGreaterThanOrEqual(at + 4);
  expect(s.frame).toContain(strings['setup.provisioning.title']);
  expect(s.frame).not.toContain(strings['setup.stalled.title']);
  expect(s.frame).not.toContain(strings['setup.retry']);
  // It comes late: the slow checks find it.
  world.made = true;
  const context = (): string => s!.frame.split('\n').find((l) => l.includes('All realms') && l.includes('Swift Otter')) ?? '';
  await until(() => context().includes('atlas'));
  expect(context()).toContain('atlas');
  expect(s.frame).not.toContain(strings['setup.provisioning.title']);
  expect(s.failures).toEqual([]);
}, 240_000);

test('a failed read stops the reads by themselves; Check again is offered', async () => {
  setupAwayPoll.ms = AWAY_MS;
  const world = { fail: false, statusReads: 0 };
  s = await renderPage({
    page: 'home', fx: 'checkRequired', cols: 120, rows: 40, afterBoot: allRealms,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (method.toUpperCase() === 'GET' && url.includes('/users/me/free-tier-status')) {
        world.statusReads += 1;
        if (world.fail) throw new Error('no answer');
      }
      return inner(method, url, body, opts, meta);
    },
  });
  await s.settle();
  await until(() => s!.frame.includes(strings['setup.checkRequired.title']));
  const before = world.statusReads;
  await until(() => world.statusReads > before);
  expect(world.statusReads).toBeGreaterThan(before);
  world.fail = true;
  await until(() => s!.frame.includes(strings['setup.capacity.again']));
  expect(s.frame).toContain(strings['setup.capacity.again']);
  // From the failed read on: no read by itself (three intervals pass).
  const failedAt = world.statusReads;
  for (const end = performance.now() + 3 * AWAY_MS; performance.now() < end;) { await wait(50); await s.settle(); }
  expect(world.statusReads).toBe(failedAt);
}, 240_000);

test('the interval grows with the wait, and ends', () => {
  const p = setupAwayPoll;
  expect(setupAwayPollMs('checkRequired', false, { reads: 0 })).toBe(p.ms);
  expect(setupAwayPollMs('waiting', false, { reads: p.fast - 1 })).toBe(p.ms);
  expect(setupAwayPollMs('waiting', false, { reads: p.fast })).toBe(p.slowMs);
  expect(setupAwayPollMs('waiting', false, { reads: p.slow })).toBe(p.idleMs);
  expect(setupAwayPollMs('waiting', false, { reads: p.max })).toBe(false);
  expect(p.slowMs).toBeGreaterThan(p.ms);
  expect(p.idleMs).toBeGreaterThan(p.slowMs);
  expect(setupAwayPollMs('waiting', false, { reads: 0, failed: true })).toBe(false);
  // The review and the wait before an invitation end away from the page too.
  expect(setupAwayPollMs('checkReview', false)).toBe(p.ms);
  expect(setupAwayPollMs('checkWaiting', false)).toBe(p.ms);
  // Never on a web page, never for a state a press here ends.
  expect(setupAwayPollMs('waiting', true)).toBe(false);
  expect(setupAwayPollMs('invite', false)).toBe(false);
});
