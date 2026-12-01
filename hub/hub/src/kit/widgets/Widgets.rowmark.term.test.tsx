// A widget row whose parts do not fit its card takes a second, indented line (widgetRowFit.ts): the label and the
// action stay on the first line, the meta (a date or status phrase) moves down whole, and the pill stays beside the
// label when it fits there, else it leads the second line. Nothing that fits a line of its own is cut. The row's mark
// is its level without colour; a pill of the same tone says it already, so the row then leaves the mark slot blank.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box } from '@term/prim';
import { FocusRoot } from '../../term/prim';
import { Link, TextButton } from '../controls/Link';
import { WidgetList, WidgetRow } from './Widgets';
import { widgetRowFit } from './widgetRowFit';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const LONG = 'Payment received for the yearly plan of server boreal, with its receipt attached and a note from billing';

async function rows(node: Parameters<typeof drawTest>[0], width: number, height: number): Promise<string[]> {
  t = await drawTest(node, { width, height });
  return (await t.settle()).split('\n');
}

test('a row that fits stays one line, whole', async () => {
  const lines = await rows(
    <WidgetList label="Servers">
      <WidgetRow label="n12" tone="ok" meta="Renews Nov 22, 2026" />
    </WidgetList>,
    40,
    2,
  );
  expect(lines[0]).toMatch(/^✓ n12\s+Renews Nov 22, 2026\s*$/);
  expect(lines[1]!.trim()).toBe('');
});

test('a phrase that does not fit beside its label moves to a second line, whole', async () => {
  const lines = await rows(
    <WidgetList label="Servers">
      <WidgetRow label="Singapore M" tone="ok" meta="Runs until Dec 5, 2026, then stops" />
      <WidgetRow label="n12" tone="ok" meta="Renews Nov 22, 2026" />
    </WidgetList>,
    41,
    4,
  );
  expect(lines[0]).toMatch(/^✓ Singapore M\s*$/);
  expect(lines[1]).toMatch(/^ {2}Runs until Dec 5, 2026, then stops\s*$/);
  // The next row follows, on one line.
  expect(lines[2]).toMatch(/^✓ n12\s+Renews Nov 22, 2026\s*$/);
});

test('a label too long for a line of its own is cut there; its time stays whole on the second line', async () => {
  const lines = await rows(
    <WidgetList label="Notifications">
      <WidgetRow label={<Link href="/notifications/n2" variant="plain">{LONG}</Link>} tone="ok" meta="19 days ago" />
      <WidgetRow label={LONG} tone="warn" meta="19 days ago" />
    </WidgetList>,
    40,
    5,
  );
  expect(lines[0]).toMatch(/^✓ Payment received .*…\s*$/);
  expect(lines[1]).toMatch(/^ {2}19 days ago\s*$/);
  expect(lines[2]).toMatch(/^! Payment received .*…\s*$/);
  expect(lines[3]).toMatch(/^ {2}19 days ago\s*$/);
});

test('a pill of the row\'s own tone replaces the leading mark; the pill stays beside the name, the phrase moves down', async () => {
  const lines = await rows(
    <WidgetList label="Servers">
      <WidgetRow label="frankfurt-7" tone="danger" meta="Unpaid since Oct 20, 2026" pill={{ tone: 'danger', text: 'On hold' }} />
    </WidgetList>,
    40,
    3,
  );
  // One mark for the level, the pill's: never "✗ frankfurt-7 … ✗ On hold".
  expect(lines[0]).toMatch(/^ {2}frankfurt-7\s+✗ On hold\s*$/);
  expect(lines[0]!.split('✗')).toHaveLength(2);
  expect(lines[1]).toMatch(/^ {2}Unpaid since Oct 20, 2026\s*$/);
});

test('a pill of another tone leaves the row its own mark', async () => {
  const lines = await rows(
    <WidgetList label="Bots">
      <WidgetRow label="nightly" tone="ok" meta="in 2h" pill={{ tone: 'danger', text: 'Failed' }} />
    </WidgetList>,
    40,
    2,
  );
  expect(lines[0]).toMatch(/^✓ nightly\s+in 2h ✗ Failed\s*$/);
});

test('with no meta, the pill is what moves down: the name and the action stay whole on the first line', async () => {
  const lines = await rows(
    <WidgetList label="Bots">
      <WidgetRow label="Chief · atlas" tone="accent" pill={{ tone: 'accent', text: 'Waiting for you' }} action={<TextButton onPress={() => {}}>Review</TextButton>} />
    </WidgetList>,
    30,
    3,
  );
  expect(lines[0]).toMatch(/^ {2}Chief · atlas\s+Review\s*$/);
  expect(lines[1]).toMatch(/^ {2}◆ Waiting for you\s*$/);
});

test('a card that starts on a half cell keeps the name and the phrase whole', async () => {
  // Two cards side by side in 82 cells: each is 40.5 wide and the right one starts at 41.5, as Home's two-track cards
  // do at 120 columns.
  const card = { grow: 1, shrink: 1, basis: 0, minWidth: 0 } as const;
  const lines = await rows(
    <Box dir="row" gap={1}>
      <Box {...card}>
        <WidgetList label="Left"><WidgetRow label="left" meta="now" /></WidgetList>
      </Box>
      <Box {...card}>
        <WidgetList label="Servers">
          <WidgetRow label="frankfurt-7" tone="danger" meta="Unpaid since Oct 20, 2026" pill={{ tone: 'danger', text: 'On hold' }} />
        </WidgetList>
      </Box>
    </Box>,
    82,
    3,
  );
  expect(lines[0]).toContain('frankfurt-7');
  expect(lines[0]).toContain('✗ On hold');
  expect(lines[1]).toContain('Unpaid since Oct 20, 2026');
});

test('a meta given as a node moves down whole too', async () => {
  const lines = await rows(
    <WidgetList label="Servers">
      <WidgetRow label="frankfurt-7" tone="danger" meta={<>Unpaid since {'Oct 20, 2026'}</>} pill={{ tone: 'danger', text: 'On hold' }} />
    </WidgetList>,
    40,
    3,
  );
  expect(lines[0]).toMatch(/^ {2}frankfurt-7\s+✗ On hold\s*$/);
  expect(lines[1]).toMatch(/^ {2}Unpaid since Oct 20, 2026\s*$/);
});

test('the fit rule: one line when all fits or nothing can move; else two, the pill up only beside a meta', () => {
  expect(widgetRowFit({ width: 0, label: 30, meta: 30, pill: 0, action: 0 })).toEqual({ lines: 1, pillFirst: true });
  expect(widgetRowFit({ width: 41, label: 3, meta: 19, pill: 0, action: 0 })).toEqual({ lines: 1, pillFirst: true });
  expect(widgetRowFit({ width: 41, label: 11, meta: 33, pill: 0, action: 0 })).toEqual({ lines: 2, pillFirst: false });
  expect(widgetRowFit({ width: 40, label: 11, meta: 25, pill: 9, action: 0 })).toEqual({ lines: 2, pillFirst: true });
  expect(widgetRowFit({ width: 20, label: 11, meta: 25, pill: 9, action: 0 })).toEqual({ lines: 2, pillFirst: false });
  expect(widgetRowFit({ width: 30, label: 13, meta: 0, pill: 17, action: 6 })).toEqual({ lines: 2, pillFirst: false });
  // A label alone (or with its action) has nothing to move down: it is cut on its one line.
  expect(widgetRowFit({ width: 20, label: 60, meta: 0, pill: 0, action: 6 })).toEqual({ lines: 1, pillFirst: true });
  // Exactly the row's width fits.
  expect(widgetRowFit({ width: 2 + 5 + 1 + 4, label: 5, meta: 4, pill: 0, action: 0 }).lines).toBe(1);
  expect(widgetRowFit({ width: 2 + 5 + 1 + 4 - 1, label: 5, meta: 4, pill: 0, action: 0 }).lines).toBe(2);
});

// A row that goes from one line to two (a narrower window, a time phrase that grew) keeps the focus on its action: the
// action, the name and the first line stay mounted in both shapes.
for (const [name, to] of [['one line to two', 40], ['one line, still one line', 70]] as const) {
  test(`the focused action keeps the focus and still presses after a resize (${name})`, async () => {
    let pressed = 0;
    t = await drawTest(
      <FocusRoot>
        <WidgetList label="Bots">
          <WidgetRow label="Chief on atlas" tone="warn" meta="Waiting for you since this morning" action={<TextButton onPress={() => { pressed++; }}>Review</TextButton>} />
        </WidgetList>
      </FocusRoot>,
      { width: 80, height: 4 },
    );
    expect((await t.settle()).split('\n')[0]).toMatch(/Chief on atlas\s+Waiting for you since this morning\s+Review/);
    t.mockInput.pressTab();
    await t.settle();
    t.resize(to, 4); await t.settle(); await t.settle();
    const lines = (await t.settle()).split('\n');
    if (to === 40) expect(lines[1]).toMatch(/^ {2}Waiting for you since this morning\s*$/);
    else expect(lines[1]!.trim()).toBe('');
    t.mockInput.pressEnter();
    await t.settle();
    expect(pressed).toBe(1);
  });
}
