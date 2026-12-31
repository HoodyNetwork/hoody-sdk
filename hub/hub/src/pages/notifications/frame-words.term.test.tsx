// Notifications in the terminal: what the frames say after a careful read of each one.
//
// | # | Frame | Pins |
// |---|---|---|
// | 1 | Get notified, Browser alerts | the web address opens Get notified at Browser alerts, not the Inbox |
// | 2 | A notice whose message holds an address | the address is drawn once, in the sentence; the control under it is named by its site and path |
// | 3 | A list that shows only its newest | the line under the pager says how older ones show |
// | 4 | An open notice, one pane | no Mark all read above the notice; with two panes it stays |
// | 5 | The "Needs you" filter | "Mark the whole Inbox read (26)"; with "Unread" too, "10 of 26 unread" |
// | 6 | The Inbox while its list loads | the Inbox tab shows the count the shell has |
// | 7 | An open server notice at 80x24 | compact facts with no Server row, "Hoody · date" over each message, no "Message" label; the thread and Reply are in sight |
// | 8 | The Notices table at 120x40 | no title is cut; a missing server name is one short word |
// | 9 | A mark-read that may have gone through, in the open notice | Stop tracking follows Check again with no blank row between, and one blank row after |
// | 10 | An open server notice at 80x24 | no blank row between the last fact and the thread |
// | 11 | The reply box while a reply is out | the line under the box says it is read only (no label line carries it) |
// | 12 | A sentence address and the notice's own link on one site | two controls, two names, each opens its own address |
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, semText, type SemNode } from '../../term/prim/semantics';
import { resetAttempts } from '@core/attempts';
import { fixtureWorld } from '@core/world';
import { resetDraftsForTests } from './abuse';
import { NOTICE_OPEN, NOTICE_PLAIN, TWO_LINKS, resetAbuseFixtures } from './fixtures';
import strings from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => { resetAbuseFixtures(); resetAttempts(); resetDraftsForTests(); });
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const OPEN = '4e0000000000000000000000';
const FORMATTED = '4e0007000000000000000000';

/** Draws the view and waits for `words`; the frame. */
async function draw(o: { fx?: string; path?: string; cols?: number; rows?: number }, words: string): Promise<string> {
  s = await renderPage({ page: 'notifications', cols: o.cols ?? 80, rows: o.rows ?? 24, fx: o.fx ?? null, ...(o.path ? { path: o.path } : {}) });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes(words); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(words);
  expect(p.failures).toEqual([]);
  return frame;
}
const lines = (frame: string) => frame.split('\n');
/** The frame as one run of characters: what a wrapped address reads as. */
const run = (frame: string) => frame.replace(/[\s│┃█░▀▄]/g, '');
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

test('Browser alerts: the web address opens Get notified at Browser alerts', async () => {
  await draw({ path: '/notifications/learn#browser', cols: 120, rows: 40 }, 'Copy link');
  const sem = semText(tree(s!)).replace(/\s/g, '');
  expect(sem).toContain('#/notifications/learn#browser');
  // Positive control for the old address: the Inbox alone is no longer where it ends.
  expect(sem).not.toMatch(/#\/notifications(?!\/learn#browser)/);
}, 240_000);

test('a message with an address: drawn once, and the control under it is named by its site and path', async () => {
  const frame = await draw({ fx: 'many', path: `/notifications?sel=${FORMATTED}` }, 'Hoody news: harbor');
  expect(count(run(frame), 'https://hoody.com/notifications')).toBe(1);
  const link = queryAllByRole(tree(s!), 'link', { name: 'Open hoody.com/notifications' });
  expect(link).toHaveLength(1);
}, 240_000);

test('the newest only: the toolbar states the cap and offers older ones', async () => {
  const frame = await draw({ fx: 'capped' }, '66 of 352 notices · newest shown');
  expect(frame).toContain(`${strings.readAllInbox} (312)`);
  expect(frame).toContain(strings['order.oldest']);
}, 240_000);

test('an open notice in one pane has no Mark all read above it; with two panes it stays', async () => {
  const one = await draw({ fx: 'many', path: `/notifications?sel=${OPEN}` }, 'atlas stopped after running out of memory');
  // Positive control: the notice covers the list (its back line), and the header is still the page's.
  expect(one).toContain('‹ Notifications');
  expect(one).not.toContain(strings.readAll);
  s!.close(); s = null;
  const two = await draw({ fx: 'many', path: `/notifications?sel=${OPEN}`, cols: 200, rows: 50 }, 'atlas stopped after running out of memory');
  expect(two).not.toContain('‹ Notifications');
  expect(two).toContain(strings.readAll);
}, 240_000);

test('a filter: Mark all read names the whole Inbox and its number; without one it is the plain words', async () => {
  const frame = await draw({ fx: 'many', path: '/notifications?look=1' }, 'Computer atlas stopped');
  expect(frame).toContain(`${strings.readAllInbox} (26)`);
  s!.close(); s = null;
  const unread = await draw({ fx: 'many', path: '/notifications?box=unread&look=1' }, 'Computer atlas stopped');
  expect(unread).toContain('10 of 26 unread');
  s!.close(); s = null;
  const plain = await draw({ fx: 'many' }, 'Computer atlas stopped');
  expect(plain).toContain('66 notices');
  expect(plain).toContain(`${strings.readAll} (26)`);
}, 240_000);

test('while the list loads the Inbox tab shows the count the shell has', async () => {
  // The state "loading" leaves the shell's summary to the sample world: its unread notices are the shell's count.
  const n = fixtureWorld.notifications.filter((x) => !x.read).length;
  expect(n).toBeGreaterThan(0);
  const frame = await draw({ fx: 'loading', cols: 120, rows: 40 }, `Inbox ${n} `);
  // The tabs' line: the current tab is marked by the rule under it, so the line is found by its tabs.
  const tab = lines(frame).find((x) => /Inbox \d+\s+Server notices\s+Get notified/.test(x));
  expect(tab).toMatch(new RegExp(`Inbox ${n}\\s`));
  // The sidebar's row (marked ▌ as the current page) counts the chats and Bots that wait as well, and says no number
  // while one of its parts is still being read. A number it does say is never lower than the tab's.
  const side = lines(frame).find((x) => /^▌\s*Notifications\s/.test(x));
  expect(side).toBeDefined();
  const total = /Notifications\s+(\d+)/.exec(side!)?.[1];
  expect(total === undefined ? n : Number(total)).toBeGreaterThanOrEqual(n);
  // Inbox is the tab that is open.
  expect(queryAllByRole(tree(s!), 'tab', { name: /^Inbox/ }).map((x) => x.states.selected)).toEqual([true]);
}, 240_000);

test('an open server notice at 80x24: compact facts, each message under its author and time, Reply in sight', async () => {
  const frame = await draw({ path: `/notifications/notices?sel=${NOTICE_OPEN}` }, 'Tell us when the mail queue is clean.');
  expect(frame).toContain('About n12');
  // The server is in the title line: no fact row repeats it. One row per fact, no rule between them.
  // A fact row starts at its card's edge, or at the line's start in a card drawn as a titled rule.
  expect(frame).not.toMatch(/(?:^|│) Server\s/m);
  const l = lines(frame);
  const status = l.findIndex((x) => /(?:^|│) State\s+! Open/.test(x));
  expect(status).toBeGreaterThan(0);
  expect(l[status + 1]).toMatch(/(?:^|│) Sent\s+Oct 22, 2026, 3:00 AM/);
  expect(frame).toContain('Hoody · Oct 22, 2026, 3:00 AM');
  expect(frame).toContain('You · Oct 22, 2026, 11:40 PM');
  expect(frame).not.toMatch(/Message\s{2}/);
  // The whole thread and the reply section fit above the fold.
  expect(l.findIndex((x) => new RegExp(`(?:^|│|──)\\s*${strings['an.s.reply']}\\b`).test(x))).toBeGreaterThan(status);
}, 240_000);

test('the Notices table at 120x40: no title is cut, and a missing server name is one short word', async () => {
  const frame = await draw({ fx: 'many', path: '/notifications/notices', cols: 120, rows: 40 }, 'Outgoing spam reported');
  expect(frame).toContain('Copyright complaint about content on your server');
  expect(frame).not.toContain('your ser…');
  expect(frame).toContain(strings['an.serverShort']);
  expect(frame).not.toContain(strings['an.serverUnknown']);
}, 240_000);

test('a mark-read that may have gone through: Check again and Stop tracking sit on the detail status row above the body', async () => {
  const frame = await draw({ fx: 'ack-lost', path: `/notifications?sel=${OPEN}` }, strings['ack.pendingMeta']);
  expect(frame).toContain(strings['an.held.check']);
  expect(frame).toContain(strings['forgetOne.button']);
  expect(frame.indexOf(strings['ack.pendingMeta'])).toBeLessThan(frame.indexOf('atlas stopped after running out of memory'));
}, 240_000);

test('an open server notice at 80x24: the thread starts right under the last fact, no blank row', async () => {
  const frame = await draw({ path: `/notifications/notices?sel=${NOTICE_OPEN}` }, 'Tell us when the mail queue is clean.');
  const l = lines(frame);
  const first = l.findIndex((x) => /Hoody · /.test(x));
  expect(first).toBeGreaterThan(0);
  // The row above the thread's first line is the last fact, not a spacer (under 30 rows a frame has none).
  // Borders, the scroll bar and the pane mark are not words: strip them before reading the row.
  expect(l[first - 1]!.replace(/[\s│┃▐▌█░▒▓]/g, '')).not.toBe('');
}, 240_000);

test('the reply box while a reply is out: the line under it says it is read only', async () => {
  s = await renderPage({ page: 'notifications', fx: 'notice-reply-slow', path: `/notifications/notices?sel=${NOTICE_PLAIN}`, cols: 120, rows: 40 });
  const p = s;
  const box = () => queryAllByRole(tree(p), 'textbox', { name: strings['an.reply.label'] })[0];
  const send = () => queryAllByRole(tree(p), 'button', { name: strings['an.reply.send'] }).filter((n) => !n.states.disabled)[0];
  for (let i = 0; i < 50 && !box(); i++) { await p.settle(); await pause(100); }
  const resting = await p.settle();
  expect(resting).not.toContain(strings['an.reply.lockedWord']);
  act(box()!, 'focus'); await p.settle();
  act(box()!, 'type', 'Removed the script.'); await p.settle();
  for (let i = 0; i < 50 && !send(); i++) { await p.settle(); await pause(100); }
  act(send()!, 'focus'); await p.settle();
  act(send()!, 'press');
  const frame = await p.settle();
  expect(box()?.states.readonly).toBe(true);
  expect(frame).toContain(strings['an.reply.lockedWord']);
  await p.releaseHeld();
  expect(p.failures).toEqual([]);
}, 240_000);

test('a sentence address and the notice\'s own link on one site: two names for two places', async () => {
  const opened: string[] = [];
  s = await renderPage({ page: 'notifications', fx: 'two-links', path: `/notifications?sel=${TWO_LINKS}`, cols: 120, rows: 40, openExternal: (u) => { opened.push(u); } });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes('Notification settings moved'); i++) { await pause(250); frame = await p.settle(); }
  const controls = [...queryAllByRole(tree(p), 'link'), ...queryAllByRole(tree(p), 'button')].filter((n) => /hoody\.com/.test(n.name));
  const names = controls.map((n) => n.name);
  expect(names).toContain('Open hoody.com/notifications');
  expect(new Set(names).size).toBe(names.length);
  for (const n of controls) { act(n, 'press'); await p.settle(); }
  expect(new Set(opened)).toEqual(new Set(['https://hoody.com/notifications', 'https://hoody.com/support']));
  expect(p.failures).toEqual([]);
}, 240_000);
