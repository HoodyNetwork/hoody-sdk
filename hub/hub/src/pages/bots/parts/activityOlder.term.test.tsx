// Load older keeps the reader's place in the terminal as on the web: the message on screen before the older rows arrive
// stays on the same screen row once they are drawn above it (ActivityTab.tsx's anchor; here the scroll box holds the row,
// activityScroll.term.ts keepRowInPlace).
import { expect, test } from 'bun:test';
import { useRef, useState, type MutableRefObject } from 'react';
import { drawTest } from '../../../term/prim/testing';
import { Box, FocusRoot, Scroll } from '../../../term/prim';
import { act, queryAllByRole, semanticsOf } from '../../../term/prim/semantics';
import type { LogPage, LogRow } from '../data';
import strings from '../strings.en.json';
import { ActivityLog } from './ActivityTab';
import type { ChatBoxHandle } from './chatBox';

const row = (seq: number): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null });
const rows = (from: number, to: number): LogRow[] => Array.from({ length: to - from + 1 }, (_, i) => row(from + i));
const noop = () => undefined;
const jump: MutableRefObject<(() => void) | null> = { current: null };

function Tab() {
  const chatBox = useRef<ChatBoxHandle | null>(null);
  const [page, setPage] = useState<LogPage>({ rows: rows(41, 60), live: 'up_to_date', hasOlder: true, archiveRows: 0 });
  const [loading, setLoading] = useState(false);
  const older = () => {
    setLoading(true);
    setTimeout(() => { setPage((p) => ({ ...p, rows: [...rows(21, 40), ...p.rows], hasOlder: false })); setLoading(false); }, 10);
  };
  return (
    <Box dir="column" width={80} height={20}>
      <Scroll grow={1} dir="column">
        <ActivityLog page={page} loading={false} error={false} onRetry={noop} onLoadOlder={older} loadingOlder={loading} olderFailed={false}
          hideTasks={false} onHideTasks={noop} jumpRef={jump} chatBox={chatBox} />
      </Scroll>
    </Box>
  );
}

const lineOf = (frame: string, text: RegExp): number => frame.split('\n').findIndex((l) => text.test(l));

test('Load older keeps the message the reader was on at the same screen row', async () => {
  const t = await drawTest(<FocusRoot><Tab /></FocusRoot>, { width: 80, height: 20 });
  try {
    await t.settle();
    // Read from the log's start: the first message and Load older on screen (five rows a message here: this bare log has no page
    // styles, so each part of a sender line is a row of its own).
    const wheelUp = (): void => { (t.renderer as unknown as { stdin: { emit(e: 'data', b: Buffer): unknown } }).stdin.emit('data', Buffer.from('\x1b[<64;10;5M')); };
    let f = await t.settle();
    for (let i = 0; i < 100 && lineOf(f, /Reply 41\b/) < 0; i++) { wheelUp(); f = await t.settle(); }
    // Two notches further: the reader sits a little below the log's start, Load older still on screen.
    wheelUp(); wheelUp();
    f = await t.settle();
    const before = lineOf(f, /Reply 41\b/);
    expect(before, f).toBeGreaterThanOrEqual(0);
    const btn = queryAllByRole(semanticsOf(t.renderer), 'button', { name: strings['activity.older'] })[0];
    expect(btn, f).toBeDefined();
    act(btn!, 'press', undefined, { force: true });
    await new Promise((r) => setTimeout(r, 40));
    f = await t.settle();
    expect(f).not.toContain(strings['activity.older']);
    expect(lineOf(f, /Reply 41\b/), f).toBe(before);
  } finally { t.renderer.destroy(); }
});
