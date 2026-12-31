// What Home's first screen says in a terminal.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A new account sees Start here above every card, whole on an 80x24 first screen | '80x24: …', '… Start here stands above …' |
// | 2 | The Ask card says why asking has to wait while the computer is stopped or starting, and does not offer "What is running" | 'the Ask card says …' |
// | 3 | On a paused or failed computer the note does not say "start it first" (there is no Start there) | 'the Ask card on a … computer …' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import computers from '../computers/strings.en.json';
import steps from '../onboarding/strings.en.json';
import { showEveryCard } from './allCards.testing';
import start from './parts/start.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.frame).not.toContain('{{');
}
const rowOf = (frame: string, text: string): number => frame.split('\n').findIndex((l) => l.includes(text));

// The setup screen shows in the All-realms view only, and only there an account without a Bot is known to have none;
// the fixture opens on one realm (as setup-panel.term.test.tsx).
const allRealms = async (): Promise<void> => {
  const { switchTo } = (await import('../../core/realm')) as { switchTo(t: string): Promise<boolean> };
  expect(await switchTo('all')).toBe(true);
};

// The first screen at its real size: at 80x24 a new account sees all three steps and the next one's button.
test('80x24: Start here is on the first screen, with its three steps and Open atlas', async () => {
  s = await renderPage({ page: 'home', fx: 'newAccount', cols: 80, rows: 24, afterBoot: allRealms });
  const frame = await s.settle();
  const at = [start.title, start.server, start.computer, 'Open atlas', steps['next.bot']].map((text) => rowOf(frame, text));
  expect(Math.min(...at)).toBeGreaterThan(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
  expect(frame).toContain('1 of 3 done');
  clean();
}, 180_000);

// The order, on a frame tall enough to hold every card.
for (const cols of [80, 120] as const) {
  test(`${cols} columns: Start here stands above Your computer and the other cards`, async () => {
    s = await renderPage({ page: 'home', fx: 'newAccount', cols, rows: 120, afterBoot: async () => { await allRealms(); await showEveryCard(); } });
    const frame = await s.settle();
    const steps = rowOf(frame, start.title);
    expect(steps).toBeGreaterThan(-1);
    expect(rowOf(frame, computers['widget.title'])).toBeGreaterThan(steps);
    for (const later of ['Bots', 'Billing', 'Notifications']) {
      // A card's title stands after its left edge, in its top border, or in its titled rule, with its small sign before it.
      const at = frame.split('\n').findIndex((l) => new RegExp(`(?:[│┃║]|┌─*|──) (?:▪ )?${later}\\b`).test(l));
      expect(at, later).toBeGreaterThan(-1);
      expect(at, later).toBeGreaterThan(steps);
    }
    clean();
  }, 180_000);
}

test('a server ready to claim: Start here holds the one Claim button; while a person waits it says so and leads to the shared plans', async () => {
  s = await renderPage({ page: 'home', fx: 'heldClaim', cols: 120, rows: 60, afterBoot: allRealms });
  let frame = await s.settle();
  expect(rowOf(frame, start['server.ready'])).toBeGreaterThan(rowOf(frame, start.title));
  expect(frame.split(strings['setup.heldClaim.claim'])).toHaveLength(2);
  clean();
  s.close();
  s = await renderPage({ page: 'home', fx: 'waiting', cols: 120, rows: 60, afterBoot: allRealms });
  frame = await s.settle();
  expect(frame).toContain(start.title);
  expect(frame).toContain('0 of 3 done');
  expect(frame).not.toContain(strings['setup.heldClaim.claim']);
  // The first offer's button stands in the first step, above the second step and the panel.
  const offer = rowOf(frame, steps['offer.shared.go']);
  expect(offer).toBeGreaterThan(rowOf(frame, start['server.skip'].replace('{{state}}', start['server.waiting'])));
  expect(offer).toBeLessThan(rowOf(frame, start.computer));
  clean();
}, 180_000);

for (const [fixture, key] of [['stopped', 'ask.state.stopped'], ['firstMaking', 'ask.state.starting']] as const) {
  test(`the Ask card says why asking waits (${fixture})`, async () => {
    s = await renderPage({ page: 'home', fx: fixture, cols: 120, rows: 40 });
    const frame = await s.settle();
    expect(frame).toContain(strings[key].replace('{{name}}', 'atlas'));
    expect(frame).not.toContain('What is running on atlas?');
    clean();
  }, 180_000);
}

// A paused or failed computer has no Start to press: the note does not tell the person to start it.
for (const status of ['paused', 'failed'] as const) {
  test(`the Ask card on a ${status} computer does not say "start it first"`, async () => {
    s = await renderPage({
      page: 'home', cols: 120, rows: 40,
      wrapHoody: (inner) => async (method, url, body, opts, meta) => {
        const answer = await inner(method, url, body, opts, meta);
        const list = (answer as { data?: { computers?: Record<string, unknown>[] } } | undefined)?.data?.computers;
        if (method.toUpperCase() === 'GET' && /\/computers(\?|$)/.test(url) && Array.isArray(list)) {
          return { ...(answer as object), data: { ...(answer as { data: object }).data, computers: list.map((c) => (c.name === 'atlas' ? { ...c, status } : c)) } };
        }
        return answer;
      },
    });
    const frame = await s.settle();
    expect(frame).toContain(strings['ask.state.down'].replace('{{name}}', 'atlas'));
    expect(frame).not.toContain(strings['ask.state.stopped'].replace('{{name}}', 'atlas'));
    expect(frame).not.toContain('What is running on atlas?');
    expect(s.failures).toEqual([]);
  }, 180_000);
}

test('a running computer: the Ask card has no waiting note', async () => {
  s = await renderPage({ page: 'home', cols: 120, rows: 40 });
  const frame = await s.settle();
  expect(frame).not.toContain(strings['ask.state.stopped'].replace('{{name}}', 'atlas'));
  expect(frame).toContain('What is running on atlas?');
  clean();
}, 180_000);
