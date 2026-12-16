import { useState } from 'react';
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, Text } from '../../term/prim';
import { layoutFaults } from '../../term/prim/layoutcheck';
import { Meter, Sparkline, WidgetProgress, WidgetRow, WidgetStat, WidgetTitle } from './Widgets';

test('Meter lights whole blocks; warn and danger carry their mark', async () => {
  const t = await drawTest(<><Meter value={10} label="CPU" /><Meter value={0.1} label="x" /><Meter value={80} label="x" /><Meter value={95} label="x" /><Meter indeterminate label="x" /></>, { width: 20, height: 6 });
  const f = (await t.settle()).split('\n');
  expect(f[0]).toBe('█░░░░░░░░░'.padEnd(20));
  expect(f[1]?.startsWith('█░░░░░░░░░')).toBe(true);
  expect(f[2]?.trimEnd()).toBe('████████░░ !');
  expect(f[3]?.trimEnd()).toBe('██████████ ✗');
  expect(f[4]?.trimEnd()).toBe('▒▒▒▒▒▒▒▒▒▒');
  t.renderer.destroy();
});

test('Sparkline draws one block per point on the web scale', async () => {
  const t = await drawTest(<Sparkline points={[0, 1, 2, 3, 4, 5, 6, 7]} label="x" />, { width: 20, height: 1 });
  expect((await t.settle()).trimEnd()).toBe('▁▂▃▄▅▆▇█');
  t.renderer.destroy();
});

test('title, row, stat and progress', async () => {
  const t = await drawTest(
    <>
      <WidgetTitle count={3} note="1 failed today" noteTone="danger">Bots</WidgetTitle>
      <WidgetRow label="nightly" tone="ok" meta="in 2h" pill={{ tone: 'danger', text: 'Failed' }} />
      <WidgetStat value="12" caption="failed in the last hour" tone="warn" />
      <WidgetProgress done={2} total={4} />
    </>,
    { width: 50, height: 8 },
  );
  const f = await t.settle();
  expect(f).toContain('Bots 3 ✗ 1 failed today');
  expect(f).toMatch(/✓ nightly\s+in 2h ✗ Failed/);
  expect(f).toContain('! 12');
  expect(f).toContain('█████░░░░░ 2 of 4');
  t.renderer.destroy();
});

// A fill meter in a box narrower than ten cells, each tone: nothing drawn past the box, its first frame included (the
// box's width is known only once laid out), and no mark under four cells.
for (const width of [1, 2, 3, 5, 9]) {
  for (const [tone, value] of [['neutral', 50], ['warn', 80], ['danger', 95]] as const) {
    test(`fill meter in ${width} cells, ${tone}: drawn cells stay within the box`, async () => {
      const t = await drawTest(<Box dir="row"><Box dir="row" width={width} shrink={0}><Meter size="fill" value={value} label="x" /></Box><Text>|</Text></Box>, { width: 20, height: 1 });
      const inBox = (frame: string) => {
        expect(layoutFaults((t.renderer as unknown as { root: never }).root, { cols: 20, rows: 1 }), `${width} ${tone}`).toEqual([]);
        const line = frame.split('\n')[0] ?? '';
        // The sentinel sits right after the box, and nothing of the meter is drawn past it.
        expect(line.indexOf('|'), `${width} ${tone}: ${JSON.stringify(line)}`).toBe(width);
        expect(line.slice(width + 1).trim(), `${width} ${tone}: ${JSON.stringify(line)}`).toBe('');
        return line.slice(0, width);
      };
      await t.renderOnce();
      inBox(t.captureCharFrame());
      const drawn = inBox(await t.settle());
      expect(drawn.trimEnd().length, `${width} ${tone}: the meter fills its box`).toBe(width);
      if (width < 4) expect(drawn).toMatch(/^[█░]+$/);
      t.renderer.destroy();
    });
  }
}

// A fill meter beside its label in a wrapping row takes the room the line leaves it, whatever widths the row had
// before. Its box was once as wide as the bar it drew: a row made ONE cell narrower no longer held bar and label, the
// bar wrapped onto a line of its own, grew to the whole line and stayed there when the cell came back (and a screen
// whose pane was measured after the meter opened like that: the same state drew two frames).
test('fill meter beside a label in a wrapping row: the frame depends on the width, not on the widths before', async () => {
  let setWidth: (w: number) => void = () => {};
  function Row({ start }: { start: number }): React.ReactElement {
    const [w, set] = useState(start);
    setWidth = set;
    return <Box dir="row" wrap gap={1} width={w} shrink={0}><Meter size="fill" value={50} label="CPU" /><Text shrink={0}>CPU 50%</Text></Box>;
  }
  const still = async (t: Awaited<ReturnType<typeof drawTest>>): Promise<string> => {
    let f = await t.settle();
    for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 20)); f = await t.settle(); }
    return f;
  };
  const t = await drawTest(<Row start={30} />, { width: 40, height: 3 });
  const fresh = await still(t);
  // 30 cells: the label's 7 and the gap leave the bar 22, half of them lit; one line.
  expect(fresh.split('\n')[0]?.trimEnd()).toBe('█'.repeat(11) + '░'.repeat(11) + ' CPU 50%');
  expect(fresh.split('\n')[1]?.trim()).toBe('');
  setWidth(29);
  const narrow = await still(t);
  expect(narrow.split('\n')[0]?.trimEnd()).toBe('█'.repeat(11) + '░'.repeat(10) + ' CPU 50%');
  setWidth(30);
  expect(await still(t)).toBe(fresh);
  expect(layoutFaults((t.renderer as unknown as { root: never }).root, { cols: 40, rows: 3 })).toEqual([]);
  t.renderer.destroy();
});
