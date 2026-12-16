// The kit DetailFooter in a terminal DetailPage `footer`: the footer row wraps its parts, so a DetailFooter in it was only
// as wide as its content and its `justify="end"` and `start` did nothing (Support's closed-for-good New ticket ended where
// the notice's words ended, mid-row; the Mail Reader's Archive sat packed against Forward). The footer takes the row's
// whole width, as it does under a ListDetailPage pane: the actions end at the row's end and `start` stays at its start.
// Its `body` (a reply box's lines and field) takes whole lines above the actions, the action wrapping under it at the end.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Text } from '@term/prim';
import { routed } from './termHarness';
import { __resetKeptScroll } from './termScroll';
import { DetailPage } from './Layouts';
import { DetailFooter } from './ListDetailPage';
import { Button } from '../controls/Button';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; __resetKeptScroll(); });
const draw = async (node: () => React.ReactNode, w: number, h: number) => {
  t = await drawTest(routed(node, '/page').element, { width: w, height: h });
  return await t.settle();
};
/** The frame's line holding `words`, with its trailing blanks cut. */
const lineWith = (frame: string, words: string): string => {
  const l = frame.split('\n').find((x) => x.includes(words));
  expect(l).toBeDefined();
  return l!.trimEnd();
};
const page = (footer: React.ReactNode) => () => (
  <DetailPage header={{ title: 'Ticket' }} footer={footer}>
    <Text>the messages</Text>
  </DetailPage>
);

for (const w of [80, 120]) {
  test(`DetailPage footer at ${w} columns: a notice's one action ends at the row's end, not where the notice's words end`, async () => {
    const frame = await draw(page(
      <DetailFooter notice="This ticket is closed for good.">
        <Button variant="primary">New ticket</Button>
      </DetailFooter>,
    ), w, 16);
    const notice = lineWith(frame, 'closed for good');
    const action = lineWith(frame, 'New ticket');
    expect(action).not.toBe(notice);
    // The page draws one column of gutter each side: the action's last cell is the row's last one.
    expect(action.length).toBeGreaterThanOrEqual(w - 2);
  });

  test(`DetailPage footer at ${w} columns: \`start\` keeps the row's start, the other actions its end`, async () => {
    const frame = await draw(page(
      <DetailFooter start={<Button>Archive</Button>}>
        <Button>Delete</Button>
        <Button>Forward</Button>
      </DetailFooter>,
    ), w, 16);
    const row = lineWith(frame, 'Archive');
    expect(row).toContain('Forward');
    expect(row.length).toBeGreaterThanOrEqual(w - 2);
    // Archive at the start, a run of blanks between it and Delete (the web's margin-inline-end: auto).
    expect(row.indexOf('Archive')).toBeLessThan(4);
    expect(row).toMatch(/Archive\S*\s{10,}\S*Delete/);
  });
}

test('DetailFooter `body`: whole lines above the actions, the action under them at the row\'s end', async () => {
  const frame = await draw(page(
    <DetailFooter body={<><Text>Waiting for support.</Text><Text>second body line</Text></>}>
      <Button variant="primary">Send</Button>
    </DetailFooter>,
  ), 80, 16);
  const lines = frame.split('\n');
  const at = (words: string) => lines.findIndex((l) => l.includes(words));
  const status = at('Waiting for support.');
  const second = at('second body line');
  const send = at('Send');
  expect(status).toBeGreaterThan(-1);
  // One line each, in order, the action on a line of its own after them (never beside a body line).
  expect(second).toBe(status + 1);
  expect(send).toBeGreaterThan(second);
  expect(lines[send]!.trimEnd().length).toBeGreaterThanOrEqual(78);
  expect(lines[status]!.indexOf('Waiting')).toBeLessThan(4);
});
