// The Computers zero states in a terminal. The free-server check runs in a web browser: its states hand it off (the
// reason, the address, Copy link) instead of "open it here and scan the code" or a Go to Home that only hands off
// again, and a terminal hears no return to the page, so the list and the check states offer Check again, which reads the
// setup and the list again (never a claim) and moves the screen on. A state with nothing to sell carries its mark, a
// failed setup read is the kit's error state with Details, the state starts under the page's tabs (no spacer rows), the
// first read says what it does, and a login that may not get computers is told which login can. An account with no
// server sees the two paid offers, then "or" and the invite code, on Computers, Servers and Projects alike.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import kit from '@kit/strings.en.json';
import states from '@kit/states/strings.en.json';
import handoff from '@kit/states/Handoff.term.strings.en.json';
import { onboardingStrings as offer } from '../onboarding/fixtures.links';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string): SemNode[] => queryAllByRole(tree(), role, { name });
/** Every node in drawing order. */
const flatTree = (nodes: readonly SemNode[]): SemNode[] => nodes.flatMap((n) => [n, ...flatTree(n.children)]);
/** The frame's text as one line: borders, the scrollbar and wrapping dropped, so a sentence reads whole. */
const flat = (frame: string): string => frame.split('\n').map((l) => l.replace(/[│┌┐└┘─█▀▄]/g, ' ').trim()).join(' ').replace(/\s+/g, ' ');
async function open(fx: string, cols = 80, rows = 24, o: Parameters<typeof renderPage>[0] = { page: 'computers' }): Promise<string> {
  s = await renderPage({ ...o, page: 'computers', fx, cols, rows });
  return s.settle();
}
const AGAIN = strings['zero.retry'];

test('the startable check states hand the check off: the reason, the address, Copy link, Check again, no Go to Home', async () => {
  for (const fx of ['emptyCheckRequired', 'emptyCheckAhead', 'emptyCheckPhone']) {
    const frame = await open(fx);
    const text = flat(frame);
    expect({ fx, reason: text.includes(strings['zero.check.handoffReason']) }, frame).toEqual({ fx, reason: true });
    // The address asks for the free server's setup (?setup=1): a browser goes on to Plans with it, where the check stands.
    expect({ fx, place: text.replace(/ /g, '').includes('#/overview?setup=1') }, frame).toEqual({ fx, place: true });
    expect({ fx, copy: all('button', handoff['handoff.copy']).length }, frame).toEqual({ fx, copy: 1 });
    expect({ fx, again: all('button', AGAIN).length, home: all('button', strings['zero.home']).length }, frame).toEqual({ fx, again: 1, home: 0 });
    // The phone step says where to open it, never "open it here and scan the code".
    if (fx === 'emptyCheckPhone') {
      expect(text, frame).toContain('Open the address below on your phone');
      expect(text, frame).not.toContain('scan the code');
    }
    expect(s!.failures).toEqual([]);
    s!.close(); s = null;
  }
}, 240_000);

test('the list and the check states that end away from the page offer Check again; a refusal offers Support instead', async () => {
  for (const fx of ['emptyWaiting', 'emptyCheckWaiting', 'emptyCheckPassed', 'emptyCheckReview', 'emptyCapacity', 'emptyHeld', 'emptyEmailChange']) {
    const frame = await open(fx);
    expect({ fx, again: all('button', AGAIN).length }, frame).toEqual({ fx, again: 1 });
    s!.close(); s = null;
  }
  const frame = await open('emptyCheckRefused');
  expect(all('button', AGAIN).length, frame).toBe(0);
  expect(all('button', strings['zero.support']).length, frame).toBe(1);
}, 240_000);

test('Check again after the browser check reads the setup and the list again, and the screen moves on', async () => {
  let passed = false;
  const reads = { setup: 0, list: 0 };
  const frame0 = await open('emptyCheckRequired', 80, 24, {
    page: 'computers',
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (url.includes('/free-tier-status')) {
        reads.setup++;
        if (passed) return { data: { gate_enabled: true, claim_blocked_reason: 'check_hold', claim_check: { state: 'hold' } } };
      }
      if (url.includes('/computers') && !url.includes('include_expired=true') && method.toUpperCase() === 'GET') reads.list++;
      return inner(method, url, body, opts, meta);
    },
  });
  expect(frame0).toContain(strings['zero.checkRequired.title']);
  // Nothing changed yet: Check again still reads the setup and the list (a computer may have come).
  const first = { ...reads };
  act(all('button', AGAIN)[0]!, 'press');
  await s!.settle();
  expect(reads.setup, s!.frame).toBeGreaterThan(first.setup);
  expect(reads.list, s!.frame).toBeGreaterThan(first.list);
  const before = { ...reads };
  passed = true;
  act(all('button', AGAIN)[0]!, 'press');
  let frame = await s!.settle();
  for (let i = 0; i < 10 && !frame.includes(strings['zero.checkPassed.title']); i++) frame = await s!.settle();
  expect(frame).toContain(strings['zero.checkPassed.title']);
  expect(reads.setup, frame).toBeGreaterThan(before.setup);
  expect(reads.list, frame).toBeGreaterThan(before.list);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('a state with nothing to sell carries its mark on its title line', async () => {
  // The terminal kit draws one mark per tone for an empty state (States.term.tsx emptyTone): "!" for the warn icon,
  // "·" for every other icon. The error and info icons the web shows draw "·" here.
  const marks: ReadonlyArray<readonly [fx: string, mark: string, title: string]> = [
    ['emptyExpired', '·', strings['zero.expired.title']],
    ['emptyReinstalled', '!', strings['zero.reinstalled.title']],
    ['emptyLimited', '·', strings['zero.empty.title']],
  ];
  for (const [fx, mark, title] of marks) {
    const frame = await open(fx, 120, 40);
    const line = frame.split('\n').find((l) => l.includes(title)) ?? '';
    expect({ fx, marked: line.includes(`${mark} ${title}`) }, frame).toEqual({ fx, marked: true });
    s!.close(); s = null;
  }
}, 240_000);

test('a failed setup read is the error state: an alert, Try again and Details', async () => {
  const frame = await open('emptySetupDown', 120, 40);
  expect(queryAllByRole(tree(), 'alert').some((n) => n.name.includes(strings['zero.unknown.title'])), frame).toBe(true);
  expect(all('button', kit['action.retry']).length, frame).toBe(1);
  expect(flat(frame), frame).toContain(states['err.details']);
}, 240_000);

test('the state starts right under the tabs, and the first read says what it does', async () => {
  for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
    const frame = await open('emptyCapacity', cols, rows);
    const lines = frame.split('\n');
    const rule = lines.findIndex((l) => /─{20,}/.test(l));
    const title = lines.findIndex((l) => l.includes(strings['zero.capacity.title']));
    expect(rule, frame).toBeGreaterThan(0);
    // Between the tabs' rule and the title only the page's own gap under its tabs (the list has it too, from 30 rows)
    // and the state's top edge: no spacer rows of the zero state's own (the web's padding drew 2 to 4 here).
    expect(title - rule, frame).toBeLessThanOrEqual(3);
    s!.close(); s = null;
  }
  const slow = await open('emptySetupSlow');
  expect(flat(slow), slow).toContain(strings['zero.loading']);
}, 240_000);

test('no server at all: the title, both offers, what both come with, "or", then the code\'s title and field, on all three views', async () => {
  for (const [fx, path] of [['empty', '/computers'], ['emptyNoServer', '/computers/servers'], ['emptyNoProject', '/computers/projects']] as const) {
    const frame = await open(fx, 120, 60, { page: 'computers', path });
    const nodes = tree();
    const at = (ok: (n: SemNode) => boolean): number => flatTree(nodes).findIndex(ok);
    const places = [
      at((n) => n.name === offer['offer.shared.go']),
      at((n) => n.name === offer['offer.metal.go']),
      // What both come with stands under the two offers (onboarding/Offers.tsx).
      at((n) => n.name === 'Linux desktop · Terminal · Files · Bots · AI · Web addresses'),
      at((n) => n.name === offer['offer.or']),
      at((n) => n.role === 'heading' && n.name === offer['offer.codeTitle']),
      at((n) => n.role === 'textbox' && n.name === strings['zero.invite.label']),
    ];
    expect({ fx, title: flat(frame).includes(strings['zero.buy.title']) }, frame).toEqual({ fx, title: true });
    expect(places, frame).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(s!.failures).toEqual([]);
    s!.close(); s = null;
  }
}, 240_000);

test('a reinstalled server and a new machine that is reserved: the reservation with the way to it, and no second server to rent', async () => {
  const status = { free_eligible: true, free_ineligibility_reason: null, gate_enabled: false, unlocked: false, has_free_server: false, can_claim: true, claim_blocked_reason: 'none', signup_code_failed: false, hold: null, free_server_waiting: false, claim_check: null };
  const frame = await open('emptyReinstalled', 80, 24, {
    page: 'computers',
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (url.includes('/free-tier-status')) return { statusCode: 200, message: 'Free-tier status retrieved', data: status };
      if (url.includes('/reservations')) return { data: [{ id: 'a'.repeat(24), state: 'pending' }], total: 1, limit: 200, offset: 0 };
      return inner(method, url, body, opts, meta);
    },
  });
  expect(flat(frame), frame).toContain(strings['zero.reinstalled.title']);
  expect(flat(frame), frame).toContain(states['availability.paidReserved']);
  expect(all('link', states['availability.reservations']).length, frame).toBe(1);
  expect(all('button', strings['zero.reinstalled.projects']).length, frame).toBe(1);
  expect(all('button', strings['zero.capacity.rent']).length, frame).toBe(0);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('a reinstalled server and reservations that cannot be read: that is said with a read again, and no server to rent', async () => {
  const status = { free_eligible: true, free_ineligibility_reason: null, gate_enabled: false, unlocked: false, has_free_server: false, can_claim: true, claim_blocked_reason: 'none', signup_code_failed: false, hold: null, free_server_waiting: false, claim_check: null };
  const frame = await open('emptyReinstalled', 80, 24, {
    page: 'computers',
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (url.includes('/free-tier-status')) return { statusCode: 200, message: 'Free-tier status retrieved', data: status };
      if (url.includes('/reservations')) throw Object.assign(new Error('down'), { status: 500, code: 'SERVER_ERROR' });
      return inner(method, url, body, opts, meta);
    },
  });
  expect(flat(frame), frame).toContain(states['availability.reservedUnread']);
  expect(all('button', states['availability.retry']).length, frame).toBe(1);
  expect(all('link', states['availability.reservations']).length, frame).toBe(1);
  expect(all('button', strings['zero.reinstalled.projects']).length, frame).toBe(1);
  expect(all('button', strings['zero.capacity.rent']).length, frame).toBe(0);
}, 240_000);

test('a login that may not get computers is told which login can', async () => {
  const frame = await open('emptyLimited');
  expect(flat(frame), frame).toContain(strings['zero.empty.bodyNoCreate']);
  expect(flat(frame), frame).toContain('Sign in with a login that can');
}, 240_000);
