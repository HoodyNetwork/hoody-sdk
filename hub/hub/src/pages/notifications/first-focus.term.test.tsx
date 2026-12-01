// Notifications in the terminal: an access-key session's view has one action and no list, so that action starts
// focused and Enter does what the key line says (parts/noticeBits.term.tsx FIRST_FOCUS). An open server notice draws
// "Reply" once: the box under it is named for a screen reader and draws no second label (REPLY_LABEL_DRAWN).
//
// | # | View | Pins |
// |---|---|---|
// | 1 | An access-key session, Inbox | Leave the Hub has the focus |
// | 2 | An access-key session, Notices | Leave the Hub has the focus |
// | 3 | An open server notice that takes replies | the reply box is named "Your reply", and no "Your reply" line is drawn |
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { resetAttempts } from '@core/attempts';
import { resetDraftsForTests } from './abuse';
import { NOTICE_PLAIN, resetAbuseFixtures } from './fixtures';
import strings from './strings.en.json';

// The account menu's word for the way out of the terminal Hub, which this page's button takes there.
const LEAVE = 'Leave the Hub';

let s: PageSession | null = null;
beforeEach(() => { resetAbuseFixtures(); resetAttempts(); resetDraftsForTests(); });
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Draws the view, waits for `words`, then for a focused control; the frame and that control. */
async function focusAfter(o: { fx?: string; path?: string }, words: string): Promise<{ frame: string; focused: SemNode | null }> {
  s = await renderPage({ page: 'notifications', cols: 80, rows: 24, fx: o.fx ?? null, ...(o.path ? { path: o.path } : {}) });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes(words); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(words);
  for (let i = 0; i < 8 && !focusedNode(tree(p)); i++) { await pause(250); frame = await p.settle(); }
  expect(p.failures).toEqual([]);
  return { frame, focused: focusedNode(tree(p)) };
}

test('an access-key session: the Inbox starts on Leave the Hub', async () => {
  const { focused } = await focusAfter({ fx: 'access-key' }, 'Notifications are kept in the account');
  expect(focused?.name).toBe(LEAVE);
}, 240_000);

test('an access-key session: the Notices view starts on Leave the Hub', async () => {
  const { focused } = await focusAfter({ fx: 'access-key', path: '/notifications/notices' }, 'Sign in with your account');
  expect(focused?.name).toBe(LEAVE);
}, 240_000);

test('an open server notice draws "Reply" once; the box under it keeps its name', async () => {
  const { frame } = await focusAfter({ path: `/notifications/notices?sel=${NOTICE_PLAIN}` }, 'characters. You can send');
  const box = queryAllByRole(tree(s!), 'textbox', { name: strings['an.reply.label'] });
  expect(box.length).toBe(1);
  // The box is named for a screen reader; the drawer draws "Reply" once and no "Your reply" line under it.
  expect(frame).not.toContain(strings['an.reply.label']);
  expect(frame).toContain(strings['an.s.reply']);
}, 240_000);
