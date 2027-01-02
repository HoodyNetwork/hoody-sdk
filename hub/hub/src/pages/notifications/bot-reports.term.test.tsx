// drawn: the rows were counted by the logic and missing only on the terminal's drawn page, so only that page can show they are there
// The Bots' new reports on the Notifications page in the terminal (fixture state `bot-reports`: twelve unread notices and three
// Bots with a report nobody has looked at). The menu counts both, so both are on the page: a number whose rows are
// nowhere can't be followed.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The menu's number is the notices plus the reports, and every report has its row above the notices: its Bot, how the run ended, its words | 'counted and shown' |
// | 2 | At 80x24 the first two stand there and the notices under them stay on the screen; the rest is a press away | 'in a small window' |
// | 3 | Without a report there is no such part | 'no report, no part' |
// | 4 | An AI chat that waits for an approval is counted too, and its row above the notices opens it | 'a chat that waits' |
import { answers, chatListRoutes, fixtureWorld, reply, versionRoute, type FixtureRule } from '@core';
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import fixtures from './fixtures';
import ns from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const TITLE = 'New from your Bots';
/** The newest first. */
const REPORTS = [
  ['Digest', 'New report', 'Morning summary'],
  ['Scout', 'Run failed', 'Nightly deploy check'],
  ['Notes', 'New report', 'Notes of the week'],
] as const;
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const below = (n: SemNode): SemNode[] => n.children.flatMap((c) => [c, ...below(c)]);
const flat = (frame: string) => frame.replace(/\s+/g, ' ');

/** "Show n more" of the part with this title. */
const moreOf = (title: string) => { const part = queryAllByRole(tree(), 'region', { name: title })[0]; return part && below(part).find((n) => n.name === ns['needs.more'].replace('{{n}}', '1') && n.actions.includes('press')); };

/** The three reports in the order drawn (the third after "Show 1 more"), each a link into its Bot, all above the first notice. */
async function reportsAbove(notice: string): Promise<string> {
  await s!.settle();
  act(moreOf(TITLE)!, 'press');
  const frame = flat(await s!.settle());
  let last = frame.indexOf(TITLE);
  expect(last).toBeGreaterThan(0);
  for (const [bot, how, title] of REPORTS) {
    const at = frame.indexOf(title);
    expect(at, title).toBeGreaterThan(last);
    expect(frame.slice(last, at), bot).toContain(bot);
    expect(frame.slice(last, at), bot).toContain(how);
    last = at;
  }
  expect(frame.indexOf(notice)).toBeGreaterThan(last);
  const list = queryAllByRole(tree(), 'list', { name: TITLE });
  expect(list).toHaveLength(1);
  expect(below(list[0]!).filter((n) => n.role === 'link').map((n) => n.name)).toEqual(REPORTS.map(([bot]) => bot));
  expect(s!.failures).toEqual([]);
  return frame;
}

test('counted and shown', async () => {
  s = await renderPage({ page: 'notifications', fx: 'bot-reports', cols: 120, rows: 40 });
  const frame = await reportsAbove('Computer failed');
  const inbox = Number(new RegExp(`${ns['h.tab.inbox']} (\\d+)`).exec(frame)?.[1]);
  expect(inbox).toBeGreaterThan(0);
  // The sample has other things that need the person too, so the number is at least these two together.
  expect(Number(new RegExp(`${ns.title} (\\d+)`).exec(frame)?.[1])).toBeGreaterThanOrEqual(inbox + REPORTS.length);
}, 240_000);

test('in a small window', async () => {
  s = await renderPage({ page: 'notifications', fx: 'bot-reports', cols: 80, rows: 24 });
  const frame = flat(await s.settle());
  expect(frame.indexOf(REPORTS[1][2])).toBeGreaterThan(frame.indexOf(TITLE));
  // The first notice's own words: at this width its title is under them, behind the tip.
  expect(frame.indexOf('ember on fra-7 stopped working')).toBeGreaterThan(frame.indexOf(REPORTS[1][2]));
  expect(frame).not.toContain(REPORTS[2][2]);
  // The third is a press away, and reached with Tab.
  act(moreOf(TITLE)!, 'press');
  await s.settle();
  for (let i = 0; i < 80 && focusedNode(tree())?.name !== REPORTS[2][0]; i++) await s.keys.press('tab');
  expect(focusedNode(tree())?.name).toBe(REPORTS[2][0]);
  expect(flat(await s.settle())).toContain(REPORTS[2][2]);
  expect(s.failures).toEqual([]);
}, 240_000);

test('a chat that waits', async () => {
  // The same notices, and an agent that says which saved chats still wait for an answer: one of two does.
  const rules = fixtures.states.feed as FixtureRule[];
  const chat = (id: string, name: string, card_status: string) => ({ id, realm: fixtureWorld.realms[0]!.id, name, first_message: name, state: 'idle', card_status });
  const own = [
    reply(versionRoute, answers.ok({ capabilities: [{ name: 'chat_card_status', supported: true, available: true }] })),
    reply(chatListRoutes.sessions, answers.ok({ items: [chat('saved', 'Review the edits', 'waiting'), chat('done', 'Rename the branch', 'not_decided')], meta: { total: 2 } })),
  ];
  rules.unshift(...own);
  try {
    s = await renderPage({ page: 'notifications', fx: 'feed', cols: 120, rows: 40 });
    const frame = flat(await s.settle());
    const list = queryAllByRole(tree(), 'list', { name: ns['period.needs'] });
    expect(list).toHaveLength(1);
    // Every running computer of the sample gives the same answer, so there are more than two: the first two stand there.
    const names = below(list[0]!).filter((n) => n.role === 'link').map((n) => n.name);
    expect(names).toContain('Review the edits');
    expect(names).toHaveLength(2);
    expect(frame).toMatch(new RegExp(ns['needs.more'].replace('{{n}}', '\\d+')));
    const at = frame.indexOf('Review the edits');
    expect(at).toBeGreaterThan(frame.indexOf(ns['period.needs']));
    expect(frame.indexOf('Computer failed')).toBeGreaterThan(at);
    expect(frame).not.toContain('Rename the branch');
    const inbox = Number(new RegExp(`${ns['h.tab.inbox']} (\\d+)`).exec(frame)?.[1]);
    expect(Number(new RegExp(`${ns.title} (\\d+)`).exec(frame)?.[1])).toBeGreaterThan(inbox);
    expect(s.failures).toEqual([]);
  } finally {
    rules.splice(rules.indexOf(own[0]!), own.length);
  }
}, 240_000);

test('no report, no part', async () => {
  s = await renderPage({ page: 'notifications', fx: 'feed', cols: 120, rows: 40 });
  const frame = flat(await s.settle());
  expect(frame).toContain('Computer failed');
  expect(frame).not.toContain(TITLE);
  expect(s.failures).toEqual([]);
}, 240_000);
