// The thread's footer in a terminal when there is no reply box: closed for good, the notice says so and New ticket is its
// one action. The kit DetailFooter sits in the DetailPage footer's wrapping row; it was only as wide as its content
// there, so New ticket ended where the notice's words ended (column 93 of 120, mid-row at 80) instead of at the row's
// end (kit/layouts/ListDetailPage.term.tsx DetailFooter `grow`). An open ticket's reply box is the footer's `body`: its
// lines keep their rows (no blank between the status line and the field).
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

setDefaultTimeout(180_000); // the first case loads the whole page: longer than Bun's 5 s on a busy machine

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

/** T_GOOD of the fixtures: closed for good, no reply box. */
const GOOD = '0000000000000000' + (0x6720a1b2 + 5).toString(16);
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const button = (name: string): SemNode | undefined => queryAllByRole(tree(), 'button', { name })[0];

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: closed for good, New ticket ends at the footer row's end, under the notice`, async () => {
    s = await renderPage({ page: 'support', fx: null, cols, rows, path: `/support?sel=${GOOD}` });
    let frame = await s.settle();
    for (let i = 0; i < 20 && !frame.includes(strings['thread.closedForGood']); i++) frame = await s.settle();
    const lines = frame.split('\n');
    const notice = lines.findIndex((l) => l.includes(strings['thread.closedForGood']));
    expect(notice).toBeGreaterThan(-1);
    // the footer's New ticket: the last button of that name on screen (the page header may draw one of its own)
    const named = queryAllByRole(tree(), 'button', { name: strings['action.new'] });
    expect(named.length).toBeGreaterThan(0);
    const b = named.reduce((a, x) => (x.box[1] > a.box[1] ? x : a));
    expect(b.box[1]).toBeGreaterThan(notice);
    // its right edge is the footer row's: the page's last column but its one-column gutter
    const right = b.box[0] + b.box[2];
    expect(right).toBeGreaterThanOrEqual(cols - 2);
    expect(button(strings['action.new'])).toBeDefined();
  });
}

/** T_OPEN of the fixtures: waiting for support, a reply box under it. */
const OPEN = '0000000000000000' + (0x6720a1b2 + 2).toString(16);

test('80x24: an open ticket\'s reply box in the footer body: the status line, then the field\'s label on the next row', async () => {
  // The box's lines are the DetailFooter `body` (one column, no blank between lines, as the web's): a stray blank there
  // costs the thread a message row.
  s = await renderPage({ page: 'support', fx: null, cols: 80, rows: 24, path: `/support?sel=${OPEN}` });
  let frame = await s.settle();
  for (let i = 0; i < 20 && !frame.includes(strings['thread.waitingSupport']); i++) frame = await s.settle();
  const lines = frame.split('\n');
  const status = lines.findIndex((l) => l.includes(strings['thread.waitingSupport']));
  expect(status).toBeGreaterThan(-1);
  expect(lines[status + 1]!.trim()).toBe(strings['reply.label']);
});
