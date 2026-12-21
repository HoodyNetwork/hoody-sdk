// Drawer.term.tsx: a structured footer's reason (or outcome) line is never squeezed under NOTE_MIN cells (MO-M13).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A reason beside a long summary and two buttons: it reads on one line of its own, the buttons stay whole | 'reason keeps a readable line' |
// | 2 | With room, the reason stays on the buttons' line | 'reason beside the buttons' |
// | 3 | No reason: the summary and buttons share one line as before (nothing claims room) | 'no reason claims nothing' |
//
// The case: Keys' new-key drawer at 80x24, where "Give the key a name." sits beside a long summary and two buttons and
// must read on one line, not one word per line.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Button } from '../controls/Button';
import { Drawer } from './Drawer';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const REASON = 'Give the key a name.';
const SUMMARY = 'Only Personal · Tick at least one right. · Never';

const draw = async (reason: string | undefined, summary: string, w: number) => {
  t = await drawTest(
    <FocusRoot><OverlayHost>
      <Drawer isOpen onOpenChange={() => {}} title="New key" size="md" resizeKey="test-foot-reason"
        secondary={<Text colour="muted">{summary}</Text>}
        {...(reason ? { reason } : {})}
        primary={<Button variant="primary" onPress={() => {}}>Make key</Button>}>
        <Text>body</Text>
      </Drawer>
    </OverlayHost></FocusRoot>, { width: w, height: 24 });
  return (await t.settle()).split('\n');
};

test('reason keeps a readable line', async () => {
  const ls = await draw(REASON, SUMMARY, 80);
  expect(ls.some((l) => l.includes(REASON)), ls.join('\n')).toBe(true);
  expect(ls.some((l) => /\[Cancel\]/.test(l))).toBe(true);
  expect(ls.some((l) => l.includes('Make key'))).toBe(true);
});

test('reason beside the buttons', async () => {
  const ls = await draw(REASON, 'Never', 80);
  const row = ls.find((l) => l.includes('[Cancel]'));
  expect(row).toContain(REASON);
});

test('no reason claims nothing', async () => {
  const ls = await draw(undefined, SUMMARY, 80);
  const row = ls.find((l) => l.includes('[Cancel]'));
  expect(row).toContain('Tick at least one right.');
  expect(row).toContain('Make key');
});
