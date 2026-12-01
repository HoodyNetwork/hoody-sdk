// A link written in a notice's message (the 'formatted' announcement: "…where you see it: https://hoody.com/notifications.")
// drew in the terminal as a terminal hyperlink inside the run of words (the web's raw <a>, through the compat runtime):
// no Tab stop, no press, so a person on the keyboard could not open it. It is now a kit Link under the message; Enter
// opens the address outside the Hub (openOutside -> TermHostServices.openExternal), whole. renderPage's `openExternal`
// records it, as the notes "Open note" test does. The message already shows the address where it was written, so the
// link is named by its site and path ("Open hoody.com/notifications"), and opens the whole address.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, queryAllByText, semanticsOf } from '../../term/prim/semantics';
import { INCIDENT } from './fixtures';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('a link in a notice is a control that opens its address outside the Hub', async () => {
  const opened: string[] = [];
  s = await renderPage({ page: 'notifications', path: '/notifications?sel=4e0007000000000000000000', cols: 120, rows: 40, openExternal: (u) => { opened.push(u); } });
  const frame = await s.settle();
  const r = s.renderer as unknown as { root: never; stdin: never };
  const tree = semanticsOf({ root: r.root, stdin: r.stdin });
  // The message still holds its address where it was written (with the sentence's full stop, which the link leaves out).
  // Read from the message's own text: the pane wraps the sentence, and a wrap may fall inside the address.
  expect(queryAllByText(tree, 'where you see it: https://hoody.com/notifications.').length).toBe(1);
  // The link under the message is named by its site and path, on its own line; the address is not drawn a second time.
  expect(frame).toContain('Open hoody.com/notifications');
  const links = queryAllByRole(tree, 'link', { name: 'Open hoody.com/notifications' });
  expect(links.length).toBe(1);
  expect(links[0]!.actions).toContain('press');
  act(links[0]!, 'press');
  await s.settle();
  expect(opened).toEqual(['https://hoody.com/notifications']);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);

// An address in a notice's text goes by the rule of a notice's own link: a control only where the Hub may open it.
// Any other address stays in the sentence as written, with nothing to press.
test('an address the Hub may not open stays plain text: no control, nothing to press', async () => {
  const opened: string[] = [];
  s = await renderPage({ page: 'notifications', fx: 'incident', path: `/notifications?sel=${INCIDENT}`, cols: 120, rows: 40, openExternal: (u) => { opened.push(u); } });
  await s.settle();
  const r = s.renderer as unknown as { root: never; stdin: never };
  const tree = semanticsOf({ root: r.root, stdin: r.stdin });
  const links = queryAllByRole(tree, 'link').map((l) => l.name);
  expect(links).toContain('Open status.hoody.com/incidents');
  expect(links.filter((l) => l.includes('example.org'))).toEqual([]);
  // Still there to read, in the sentence.
  expect(queryAllByText(tree, 'status.hoody.com.example.org/incidents').length).toBeGreaterThan(0);
  expect(s.failures).toEqual([]);
}, 240_000);
