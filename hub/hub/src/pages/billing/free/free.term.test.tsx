// Free on the terminal's Plans: every state of the account's free server says what is so and what comes next, in the web card's
// words, over the paid plans; who has one reads its line and the way to it; the countries open on a press.
import { afterEach, describe, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps } from '../../../../scripts/term/shot-replay';
import * as sem from '../../../term/prim/semantics';
import own from './FreeCard.term.strings.en.json';
import words from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

type Word = keyof typeof words;
type Steps = Parameters<typeof shotSteps>[0]['act'];
const flat = (x: string) => x.replace(/[│█▀▄]/g, ' ').replace(/\s+/g, ' ');

async function plans(fx: string, cols = 80, rows = 60): Promise<string> {
  s = await renderPage({ page: 'plans', path: '/plans', fx, cols, rows });
  for (let i = 0; i < 10 && !s.frame.includes('Plus'); i++) await s.settle();
  const seen = flat(await s.settle());
  expect(s.failures).toEqual([]);
  expect(seen).toContain('Choose Plus');
  return seen;
}
async function press(act: Steps, cols = 80, rows = 60): Promise<string> {
  expect(await replay(s!, shotSteps({ act }), replayEnvOf(s!, cols, rows, sem))).toBeNull();
  return flat(await s!.settle());
}

const CLAIM = words['ready.claim'];
const REDEEM = words['invite.redeem'];
const AGAIN = `[${words.again}]`;
const SUPPORT = words['not.support'];
const PRESSES = [CLAIM, REDEEM, AGAIN, SUPPORT];

/** The sample state, the words that stand there, and what can be pressed; no other of the presses stands there. */
const STATES: readonly (readonly [fx: string, says: readonly Word[], presses: readonly string[]])[] = [
  ['heldClaim', ['ready.title', 'ready.body', 'ready.rent'], [CLAIM]],
  ['eligible', ['invite.title', 'invite.body'], [REDEEM]],
  ['invite', ['invite.title', 'invite.body'], [REDEEM]],
  ['reviewDenied', ['denied.title', 'denied.body'], [REDEEM]],
  ['waiting', ['list.title', 'list.body', 'list.limit', 'list.rent'], [AGAIN]],
  ['held', ['held.title', 'held.body'], [AGAIN]],
  ['emailChange', ['emailChange.title', 'emailChange.body'], [AGAIN]],
  ['capacity', ['capacity.title', 'capacity.body'], [AGAIN]],
  ['mailbox', ['mailbox.title', 'mailbox.body'], [SUPPORT]],
  ['review', ['review.title', 'review.body'], [AGAIN, SUPPORT]],
  ['checkWaiting', ['checkWaiting.title', 'checkWaiting.body'], [AGAIN]],
  ['checkRequired', ['check.title', 'check.body'], [AGAIN]],
  ['checkPhone', ['check.phone', 'check.phone.body', 'check.whyPhone'], [AGAIN]],
  ['checkReview', ['checkReview.title'], [AGAIN]],
  ['checkRefused', ['checkRefused.title', 'checkRefused.body'], [SUPPORT]],
  ['buyer', ['not.title', 'not.living'], [SUPPORT]],
];

describe('80 columns, no free server yet', () => {
  for (const [fx, says, presses] of STATES) {
    test(`${fx}: ${says[0]}`, async () => {
      const seen = await plans(fx);
      for (const w of says) expect(seen).toContain(words[w]);
      // "Contact support" is also the start of a sentence: there the press itself is counted.
      const has = (p: string) => (p === SUPPORT ? sem.queryAllByRole(sem.semanticsOf({ root: s!.renderer.root, stdin: s!.renderer.stdin } as never), 'button', { name: SUPPORT }).length
        + sem.queryAllByRole(sem.semanticsOf({ root: s!.renderer.root, stdin: s!.renderer.stdin } as never), 'link', { name: SUPPORT }).length > 0 : seen.includes(p));
      expect(PRESSES.filter(has)).toEqual(PRESSES.filter((p) => presses.includes(p)));
      // Over the paid plans, and never again the old line that said nothing about how to get one.
      expect(seen.indexOf(words[says[0]!])).toBeLessThan(seen.indexOf('Choose Plus'));
      expect(seen).not.toContain('No free server on this account');
      // What it is stands there wherever it can still be had.
      expect(seen.includes(words.noCard)).toBe(fx !== 'buyer');
    }, 180_000);
  }

  test('the check: its web address leads to Plans, where it starts', async () => {
    const seen = await plans('checkRequired');
    expect(seen).toContain(own['check.reason']);
    expect(seen).toMatch(/https:\/\/\S+#\/plans\b/);
  }, 180_000);

  test('it could not be read: said, with a way to ask again', async () => {
    const seen = await plans('availabilityUnread');
    expect(seen).toContain(words.unread);
    expect(seen).toContain(words.again);
  }, 180_000);

  test('a code: an empty press says so', async () => {
    await plans('invite');
    expect(await press([{ click: `role=button[name="${REDEEM}"s]` }])).toContain(words['invite.empty']);
  }, 180_000);

  test('the countries open on a press, in their groups', async () => {
    expect(await plans('buyer')).not.toContain('Iceland');
    const seen = await press([{ click: 'role=button[name=/9 more countries/]' }]);
    expect(seen).toContain(`${words['group.northAmerica']}: United States, Canada`);
    expect(seen).toContain('Iceland');
    expect(seen).toContain('Singapore');
  }, 180_000);
});

// 24 rows: both paid plans keep the first screen, so the state is one line there and opens on a press.
for (const [fx, title, inside] of [
  ['invite', words['invite.title'], REDEEM],
  ['waiting', words['list.title'], AGAIN],
  ['heldClaim', words['ready.title'], CLAIM],
  ['buyer', words['not.title'], SUPPORT],
] as const) {
  test(`80x24, ${fx}: the state is one line over the plans, and opens`, async () => {
    const seen = await plans(fx, 80, 24);
    expect(seen).toContain(`▸ ${title}`);
    expect(seen).toContain('Choose Pro');
    expect(seen).not.toContain(inside);
    const open = await press([{ click: `role=button[name="${title}"s]` }], 80, 24);
    expect(open).toContain(`▾ ${title}`);
    expect(open).toContain(inside);
  }, 180_000);
}

for (const fx of ['many', 'plans-free-only']) {
  test(`${fx}, who has one: its line with the way to it, nothing to claim`, async () => {
    const seen = await plans(fx, 120, 70);
    expect(seen).toContain('Your server Vivid Hawk stays on Free.');
    expect(seen).toContain(words['have.open']);
    for (const p of [CLAIM, REDEEM]) expect(seen).not.toContain(p);
  }, 180_000);
}
