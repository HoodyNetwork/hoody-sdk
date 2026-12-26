// A task's report in the terminal: the web's words, folded to a few lines, opened and folded with `o`; opening it at the log's
// end moves nothing that is being read, and it stays open when the log is read again.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { Box, FocusRoot, Scroll } from '../../../term/prim';
import { OverlayHost } from '../../../term/prim/Overlay';
import type { LogPage, LogRow } from '../data';
import { ActivityLog } from './ActivityTab';

const ID = '3f2a9c14-7b0e-4d58-9a61-c27e5b8f4d10';
const LAST = 'Nothing was changed on the computer.';
const LONG = `[report] ${ID} "Check the deploy token" (self, default) completed: Both checks succeeded.\n\n${Array.from({ length: 12 }, (_, i) => `- Check ${i + 1}: **fine**`).join('\n')}\n\n${LAST}`;
const row = (seq: number, kind: LogRow['kind'], text: string): LogRow => ({ seq, kind, text, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: kind === 'report' ? 'Check the deploy token' : null, sender: null });
const noop = () => undefined;
const page = (rows: LogRow[]): LogPage => ({ rows, live: 'up_to_date', hasOlder: false, archiveRows: 0 });

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });

async function draw(rows: LogRow[], height: number): Promise<string> {
  t = await drawTest(
    <FocusRoot><OverlayHost><Box dir="column" width={90} height={height}>
      <Scroll grow={1} dir="column">
        <ActivityLog page={page(rows)} loading={false} error={false} onRetry={noop} onLoadOlder={noop} loadingOlder={false} olderFailed={false} hideTasks={false} onHideTasks={noop} />
      </Scroll>
    </Box></OverlayHost></FocusRoot>, { width: 90, height });
  return t.settle();
}
const key = async (k: string): Promise<string> => { t!.mockInput.pressKey(k); return t!.settle(); };

test('folded, opened with o, and folded again', async () => {
  let f = await draw([row(1, 'report', LONG)], 60);
  expect(f).toContain('Both checks succeeded.');
  expect(f).toContain('Done');
  expect(f).not.toContain(ID);
  expect(f).not.toContain('**');
  expect(f).toContain('Show all');
  expect(f).not.toContain(LAST);
  f = await key('o');
  expect(f).toContain(LAST);
  expect(f).toContain('Show less');
  f = await key('o');
  expect(f).not.toContain(LAST);
}, 60_000);

test('opened at the log\'s end, the report\'s first words stay on screen', async () => {
  const before = await draw([...Array.from({ length: 12 }, (_, i) => row(i + 1, 'bot', `Reply ${i + 1}`)), row(20, 'report', LONG)], 20);
  const line = (f: string) => f.split('\n').findIndex((l) => l.includes('Both checks succeeded.'));
  expect(line(before), before).toBeGreaterThanOrEqual(0);
  const after = await key('o');
  expect(line(after), after).toBe(line(before));
  await key('o');
}, 60_000);

test('a short report has no Show all', async () => {
  const f = await draw([row(1, 'report', `[report] ${ID} "Check the deploy token" (self, default) failed: No answer.`)], 30);
  expect(f).toContain('No answer.');
  expect(f).toContain('Failed');
  expect(f).not.toContain('Show all');
}, 60_000);
