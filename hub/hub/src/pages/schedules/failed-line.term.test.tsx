// Schedules, the notice over a schedule whose newest run did not end well: what happened and when on one line, why on the
// next. The " · " stands only between two things on one line, never at a line's end with the reason under it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

const CASES = [
  { what: 'a failed run', fx: undefined, id: 'a3', head: '✗ Failed · exit 1 · Today 16:53', why: 'rclone: Failed to sync' },
  { what: 'a run that timed out', fx: 'history-timeout', id: 'a1', head: '✗ Timed out · Today 02:00', why: 'restic: Timed out after 30 s' },
  { what: 'a run without a sign-in', fx: 'history-sign-in', id: 'a1', head: '✗ Failed · exit 77 · Today 02:00', why: 'This command needs a sign-in.' },
] as const;

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  for (const c of CASES) {
    test(`${cols}x${rows}: ${c.what}: no dot is left at a line's end, and the reason is on the next line`, async () => {
      s = await renderPage({ page: 'schedules', ...(c.fx ? { fx: c.fx } : {}), path: `/schedules?sel=cron%3Auser%2F${c.id}`, cols, rows, settleMs: 3000 });
      const f = await until((x) => x.includes(c.why));
      const lines = f.split('\n');
      const at = lines.findIndex((l) => l.includes(c.head));
      expect(at, f).toBeGreaterThan(-1);
      // After the time: nothing but the button and the frame.
      const rest = lines[at]!.slice(lines[at]!.indexOf(c.head) + c.head.length).replace('See output', '').replace(/[█▀▄│┃]/g, '').trim();
      expect(rest, f).toBe('');
      expect(lines[at + 1], f).toContain(c.why);
      expect(s.failures).toEqual([]);
      expect(f).not.toContain('could not be drawn');
    }, 180_000);
  }
}
