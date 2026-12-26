// A long message on a Bot's log is whole in the terminal too: the finished one and the one being written, to their last line.
import { expect, test } from 'bun:test';
import { drawTest } from '../../../term/prim/testing';
import { Box, FocusRoot } from '../../../term/prim';
import type { LogPage, LogRow } from '../data';
import { ActivityLog } from './ActivityTab';

const LAST = 'Last line: check the backup first.';
const LONG = `${Array.from({ length: 120 }, (_, i) => `${i + 1}. Step number ${i + 1} of the plan, with its own words`).join('\n')}\n\n${LAST}`;
const row = (seq: number, text: string): LogRow => ({ seq, kind: 'bot', text, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null });
const noop = () => undefined;

for (const how of ['finished', 'being written'] as const) {
  test(`${how}: a message of more than 4,000 characters shows its last line`, async () => {
    const page: LogPage = { rows: how === 'finished' ? [row(1, LONG)] : [row(1, 'Hello')], live: 'up_to_date', hasOlder: false, archiveRows: 0 };
    const t = await drawTest(
      <FocusRoot><Box dir="column" width={90}>
        <ActivityLog page={page} loading={false} error={false} onRetry={noop} onLoadOlder={noop} loadingOlder={false} olderFailed={false}
          hideTasks={false} onHideTasks={noop} {...(how === 'finished' ? {} : { tail: LONG })} />
      </Box></FocusRoot>, { width: 90, height: 320 });
    try {
      await t.settle();
      const frame = t.captureCharFrame();
      expect(frame).toContain('Step number 120 of the plan');
      expect(frame).toContain(LAST);
    } finally { t.renderer.destroy(); }
  }, 60_000);
}
