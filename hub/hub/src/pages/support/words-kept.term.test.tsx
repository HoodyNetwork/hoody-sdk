// What a person typed to support is not lost, in a terminal (the web's: words-kept.test.tsx): a reply refused at the
// message cap, New ticket about this starts with its subject and its text. The web's palette case has no twin here: an
// open drawer takes every key but Ctrl+C and Ctrl+Z (term/prim/Overlay.ts), so Ctrl+K opens nothing over it.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import { requestLog } from './fixtures';
import strings from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => { requestLog.length = 0; });
afterEach(() => { s?.close(); s = null; });

/** T_OPEN of the fixtures: "Invoice shows the wrong country", waiting for support (a reply box under it). */
const OPEN = '0000000000000000' + (0x6720a1b2 + 2).toString(16);
const OPEN_SUBJECT = 'Invoice shows the wrong country';
const TEXT = 'One more detail about the invoice.';

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
async function one(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = all(role, name)[0];
  for (let i = 0; i < 8 && !n; i++) { await s!.settle(); n = all(role, name)[0]; }
  expect(n, `${role} ${String(name)}`).toBeDefined();
  return n!;
}
/** Focus, let the field draw focused, then keys: an engine field takes keys only once it draws focused. */
async function typeInto(name: string, text: string): Promise<void> {
  act(await one('textbox', name), 'focus');
  await s!.settle();
  await s!.keys.type(text);
  expect((await one('textbox', name)).value).toBe(text);
}
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
}

test('a reply refused at the message cap: the new ticket about this starts with its text', async () => {
  s = await renderPage({ page: 'support', fx: 'messageCap', cols: 120, rows: 40, path: `/support?sel=${OPEN}` });
  await s.settle();
  await typeInto(strings['reply.label'], TEXT);
  act(await one('button', strings['action.send']), 'press');
  await s.settle();
  const follow = await one('button', strings['action.followUp']);
  expect(requestLog.filter((r) => r.route === 'reply').length).toBe(1);
  expect(s.frame.replace(/\s+/g, ' ')).toContain(strings['thread.unsent']);
  act(follow, 'press');
  await s.settle();
  expect((await one('textbox', strings['new.subject'])).value).toBe(strings['thread.followUp'].replace('{{subject}}', OPEN_SUBJECT));
  expect((await one('textbox', strings['new.message'])).value).toBe(TEXT);
  clean();
}, 240_000);
