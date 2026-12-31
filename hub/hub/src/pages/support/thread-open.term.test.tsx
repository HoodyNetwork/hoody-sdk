// The Support page in a terminal, the rows where a message can be missed, misread or sent twice:
// - a ticket opens at its newest message (at 80x24 the second sentence of Support's answer was below the fold, and a
//   60-message thread opened at message 11), with how many of the newest are shown at the top;
// - an address in a message stays inside its sentence, also in a one-line sentence (it moved to the end of the first
//   line, or the sentence broke into side-by-side columns);
// - the reply box is two rows until it has the focus, so a short terminal keeps the thread in view, and the focus and
//   what is typed survive its growing;
// - a possible match of a reply that may have gone through is brought into view, with Show the message instead of an
//   Open it that would open the ticket already on screen;
// - a ticket's status has its own mark (`!` Your turn, `◷` With support), the category is plain words;
// - who wrote a message is followed by " · " and the time, with one blank row between messages;
// - a session Support cannot serve offers Leave the Hub, never focused by itself; New ticket's limits are one warn note, its message box
//   grows with its lines.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import { requestLog } from './fixtures';
import strings from './strings.en.json';
import kitStates from '@kit/states/strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
beforeEach(() => { requestLog.length = 0; });
afterEach(() => { s?.close(); s = null; });

const id = (n: number) => '0000000000000000' + (0x6720a1b2 + n).toString(16);
const WAITING = id(1), OPEN = id(2), CLOSED = id(3), HOSTILE = id(6), LONG = id(7);
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
async function until(ok: () => boolean, n = 20): Promise<void> { for (let i = 0; i < n && !ok(); i++) await s!.settle(); }
async function open(path: string, cols: number, rows: number, fx: string | null = null): Promise<string> {
  s = await renderPage({ page: 'support', fx, cols, rows, path });
  await s.settle();
  // The jump to the newest message runs after layout (two passes, the second 120 ms on).
  await new Promise((r) => setTimeout(r, 200));
  return s.settle();
}
const lines = (frame: string): string[] => frame.split('\n');

test('80x24: a two-message ticket opens at Support\'s answer, both of its sentences in view', async () => {
  const frame = await open(`/support?sel=${WAITING}`, 80, 24);
  expect(frame, frame).toContain('Thanks. We restarted the host; please try starting it again.');
  expect(frame, frame).toContain('If it still hangs, tell us the time you tried.');
}, 120_000);

test('120x40: a 60-message thread opens at its newest message and says how many of the newest are shown', async () => {
  const frame = await open(`/support?sel=${LONG}`, 120, 40);
  expect(frame, frame).toContain('Message number 60 of the long thread.');
  expect(frame, frame).not.toContain('Message number 11 of the long thread.');
  expect(all('button', strings['action.showOlder']).length).toBe(1);
  const tr = tree();
  const said = JSON.stringify(tr);
  expect(said).toContain(strings['thread.newest_other'].replace('{{count}}', '50'));
}, 120_000);

test('a link stays in its sentence: one-line and multi-line bodies', async () => {
  let frame = await open(`/support?sel=${CLOSED}`, 120, 40);
  const doc = lines(frame).find((l) => l.includes('Open Domains in the left menu:'));
  expect(doc, frame).toBeDefined();
  expect(doc!, frame).toMatch(/Open Domains in the left menu: https:\/\/docs\.hoody\.com\/domains ⇗ explains each step\./);
  s!.close(); s = null;
  // Narrower, the sentence wraps as one flow: the words after the address follow it on its own line.
  frame = await open(`/support?sel=${CLOSED}`, 80, 40);
  const wrapped = lines(frame).find((l) => l.includes('Open Domains in the left menu:'));
  expect(wrapped!, frame).toContain('docs.hoody.com/domains ⇗ explains');
  s!.close(); s = null;
  frame = await open(`/support?sel=${HOSTILE}`, 120, 40);
  const real = lines(frame).find((l) => l.includes('A real link:'));
  expect(real, frame).toBeDefined();
  expect(real!, frame).toContain('A real link: https://hoody.com/help');
  // The first line ends where its own text ends: the address is not pulled up into it.
  const first = lines(frame).find((l) => l.includes('<script>alert(1)</script>'));
  expect(first!, frame).not.toContain('https://hoody.com/help');
}, 180_000);

test('messages: the author, " · ", the time; one blank row between two messages', async () => {
  const frame = await open(`/support?sel=${WAITING}`, 120, 40);
  const ls = lines(frame);
  const you = ls.findIndex((l) => /You · Nov 2, 2026/.test(l));
  const support = ls.findIndex((l) => /Hoody support · Nov 2, 2026/.test(l));
  expect(you, frame).toBeGreaterThan(-1);
  expect(support, frame).toBeGreaterThan(you);
  // You: author, two body lines; then one blank row; then Hoody support.
  expect(support - you, frame).toBe(4);
  // The pane's part of the row (the sidebar ends at its first `│`).
  const pane = (l: string): string => l.slice(l.indexOf('│') + 1);
  expect(pane(ls[you + 3]!).trim(), frame).toBe('');
}, 120_000);

test('80x24: the reply box is two rows until it has the focus, then four, and keeps the focus and what is typed', async () => {
  await open(`/support?sel=${OPEN}`, 80, 24);
  const box = () => all('textbox', strings['reply.label'])[0]!;
  expect(box()).toBeDefined();
  expect(box().box[3]).toBe(2);
  act(box(), 'focus');
  await s!.settle();
  expect(box().box[3]).toBe(4);
  await s!.keys.type('abc');
  await s!.settle();
  expect(box().value).toBe('abc');
}, 120_000);

test('a reply that may have gone through: its possible match is brought into view, with Show the message', async () => {
  await open(`/support?sel=${OPEN}`, 80, 24, 'sendUnknownApplied');
  act(all('textbox', strings['reply.label'])[0]!, 'focus');
  await s!.settle();
  await s!.keys.type('Any news on this?');
  act(all('button', strings['action.send'])[0]!, 'press');
  await until(() => all('button', /Check again/).length > 0);
  act(all('button', /Check again/)[0]!, 'press');
  await until(() => all('button', strings['send.showMessage']).length > 0);
  const count = (f: string): number => f.split('Any news on this?').length - 1;
  let frame = await s!.settle();
  for (let i = 0; i < 40 && count(frame) < 2; i++) { await new Promise((r) => setTimeout(r, 50)); frame = await s!.settle(); }
  expect(all('button', strings['send.showMessage']).length, frame).toBe(1);
  expect(all('link', strings['send.matchLink']).length, frame).toBe(0);
  // The message the banner is about is drawn in the thread (and the locked reply box shows the same words).
  expect(count(frame), frame).toBeGreaterThanOrEqual(2);
}, 180_000);

test('the list: each status has its own mark, the category is plain words', async () => {
  const frame = await open('/support', 120, 40);
  expect(frame, frame).toContain('! Your turn');
  expect(frame, frame).toContain('◷ With support');
  // Each mark on its own ticket's row.
  const row = (subject: string) => lines(frame).find((l) => l.includes(subject)) ?? '';
  expect(row('Computer will not start'), frame).toContain('! Your turn');
  expect(row('Invoice shows the wrong country'), frame).toContain('◷ With support');
  expect(row('How do I add a domain?'), frame).toContain('· Closed');
  expect(frame, frame).not.toContain('● Your turn');
  expect(frame, frame).not.toContain('● With support');
  expect(frame, frame).not.toContain('· Computers');
  expect(frame, frame).toContain('Computers');
}, 120_000);

test('a token session: the way out is Leave the Hub, and it does not take the focus', async () => {
  const frame = await open('/support', 80, 24, 'token');
  await until(() => all('button', kitStates['recipe.noAccess.leave']).length > 0);
  const b = all('button', kitStates['recipe.noAccess.leave']);
  expect(b.length, frame).toBe(1);
  // A second Enter or a typed space would leave the Hub (kit/states/Recipes.term.tsx); Tab reaches it.
  expect(b[0]!.states.focused === true, frame).toBe(false);
  expect(all('button', kitStates['recipe.noAccess.signOut']).length, frame).toBe(0);
}, 120_000);

test('New ticket near its limits: one warn note with its mark, and the message box grows with its lines', async () => {
  const frame = await open('/support?new=1', 120, 40, 'nearLimit');
  expect(frame, frame).toMatch(/! Open tickets: /);
  const msg = () => all('textbox', strings['new.message'])[0]!;
  await until(() => !!all('textbox', strings['new.message'])[0]);
  expect(msg().box[3], frame).toBe(3);
  act(msg(), 'focus');
  await s!.settle();
  await s!.keys.type('one');
  for (const w of ['two', 'three', 'four']) { await s!.keys.press('enter'); await s!.keys.type(w); }
  await s!.settle();
  expect(msg().box[3]).toBeGreaterThan(3);
}, 120_000);

test('the row above the messages wraps rather than cut longer words (German), at 100 and 140 columns', async () => {
  const words = strings as Record<string, string>;
  const keep = { newest: words['thread.newest_other']!, older: words['action.showOlder']! };
  words['thread.newest_other'] = 'Die neuesten {{count}} Nachrichten werden angezeigt.';
  words['action.showOlder'] = 'Ältere Nachrichten anzeigen';
  try {
    for (const cols of [100, 140]) {
      const frame = await open(`/support?sel=${LONG}`, cols, 200);
      expect(frame, frame).toContain('Die neuesten 50 Nachrichten werden angezeigt.');
      expect(frame, frame).toContain('[Ältere Nachrichten anzeigen]');
      s!.close();
      s = null;
    }
  } finally {
    words['thread.newest_other'] = keep.newest;
    words['action.showOlder'] = keep.older;
  }
}, 180_000);

