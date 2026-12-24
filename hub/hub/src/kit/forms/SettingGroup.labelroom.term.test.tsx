// The label column of a terminal setting row takes the room its row has: a switch row (no value) gives its help the whole
// line up to the switch, and a value row widens its label column with the row, the same for every row of the group.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { SettingGroup } from './SettingGroup';
import { SettingRow } from './SettingRow';
import { SettingSwitch } from './SettingGroup';
import { Button } from '../controls/Button';

const HELP = 'When a computer or a schedule needs you, a short mail tells you what happened and where.';

const draw = async (width: number) => {
  const t = await drawTest(
    <FocusRoot>
      <SettingGroup title="Emails">
        <SettingSwitch label="Service mail" help={HELP} isSelected onChange={() => {}} />
        <SettingRow label="Address" help="Where these mails go to." actions={<Button>Change</Button>}>ada@example.com</SettingRow>
        <SettingRow label="Language">English</SettingRow>
      </SettingGroup>
    </FocusRoot>,
    { width, height: 24 },
  );
  const lines = (await t.settle()).split('\n').map((l) => l.trimEnd());
  t.renderer.destroy();
  return lines;
};

test('a switch row keeps its help on one or two lines in a wide card', async () => {
  const lines = await draw(96);
  const from = lines.findIndex((l) => l.includes('Service mail'));
  const to = lines.findIndex((l) => l.includes('where.'));
  expect(from).toBeGreaterThan(-1);
  expect(to - from).toBeLessThanOrEqual(2);
});

// The page's scroll bar is drawn right at the end of an open card, so an end control that reached it read "[□ off]█".
test('a switch or an action at the row\'s end keeps a clear cell before the edge, framed or open, side by side or stacked', async () => {
  for (const width of [50, 80, 96, 120]) {
    const lines = await draw(width);
    // Open, the row ends at the drawing's last cell; framed, the frame's own line and clear cell stand there.
    const framed = lines.some((l) => l.includes('┐'));
    for (const end of ['[■ on ]', '[Change]']) {
      const line = lines.find((l) => l.includes(end));
      expect(line, `${end} at ${width}`).toBeDefined();
      const after = width - (line!.indexOf(end) + end.length);
      expect(after, `${end} at ${width}`).toBe(framed ? 2 : 1);
    }
  }
});

// A group of fields gave its help 30 cells at every width: four or five short lines beside a field with room to spare.
test('a group of fields widens its label column too, one column for all, and a row whose field needs the room gives it back', async () => {
  const LONG = 'a field of fifty cells, whole on the line of its name';
  const field = async (width: number) => {
    const t = await drawTest(
      <FocusRoot>
        <SettingGroup variant="field" title="How it runs">
          <SettingRow label="Time limit" help={HELP}>30s</SettingRow>
          <SettingRow label="Model">Default</SettingRow>
          <SettingRow label="Long one"><Box dir="row" shrink={0} width={56}><Text>{LONG}</Text></Box></SettingRow>
        </SettingGroup>
      </FocusRoot>,
      { width, height: 24 },
    );
    const lines = (await t.settle()).split('\n').map((l) => l.trimEnd());
    t.renderer.destroy();
    return lines;
  };
  const lines = await field(96);
  const col = (s: string) => lines.find((l) => l.includes(s))?.indexOf(s) ?? -1;
  expect(lines.findIndex((l) => l.includes('where.')) - lines.findIndex((l) => l.includes('Time limit'))).toBeLessThanOrEqual(3);
  expect(col('30s')).toBeGreaterThan(40);
  expect(col('Default')).toBe(col('30s'));
  // The wide field stands whole on its label's line, before the column of the others.
  expect(lines.find((l) => l.includes('Long one'))).toContain(LONG);
  expect(col(LONG)).toBeLessThan(col('30s'));
});

// Words wrap and never say that they need more (a field does, and its row stacks), so the wider label column left them 18
// cells at 88 columns beside a long action.
test('a value in words beside a long action keeps a usable width', async () => {
  const ACTION = '[Actions for Remote keys]';
  for (const width of [76, 80, 84, 88, 96, 104, 120]) {
    const t = await drawTest(
      <FocusRoot>
        <SettingGroup variant="field" title="Access">
          <SettingRow label="Remote keys" help={HELP} actions={<Button>Actions for Remote keys</Button>}>Every key of this account and of its other computers</SettingRow>
        </SettingGroup>
      </FocusRoot>,
      { width, height: 24 },
    );
    const lines = (await t.settle()).split('\n').map((l) => l.trimEnd());
    t.renderer.destroy();
    const line = lines.find((l) => l.includes(ACTION));
    expect(line, `the action whole at ${width}\n${lines.join('\n')}`).toBeDefined();
    // The name, the value and the action share this line at every one of these widths.
    const start = line!.indexOf('Every');
    expect(start, `side by side at ${width}\n${lines.join('\n')}`).toBeGreaterThan(line!.indexOf('Remote keys'));
    // 24 cells and the gap; under 84 columns the label column is at its least already.
    expect(line!.indexOf(ACTION) - start, `the value at ${width}\n${lines.join('\n')}`).toBeGreaterThanOrEqual(width >= 84 ? 26 : 18);
  }
});

test('the values of a group keep one column at every width', async () => {
  for (const width of [80, 96, 120]) {
    const lines = await draw(width);
    const col = (s: string) => lines.find((l) => l.includes(s))?.indexOf(s) ?? -1;
    expect(col('ada@example.com')).toBeGreaterThan(-1);
    expect(col('English')).toBe(col('ada@example.com'));
  }
});
