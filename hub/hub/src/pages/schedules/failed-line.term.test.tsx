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

/** When the newest run of a command began, as the sample has it, on the computer's clock ("Today 16:53"). The sample's times follow
 *  the real day, so the words are worked out from it. Loaded only once the page is drawn: the page's own copy of the sample. */
async function newestRun(fx: string, id: string): Promise<string> {
  const { default: fixtures } = await import('./fixtures');
  const state = (fixtures.states as unknown as Record<string, Record<string, { data: unknown }>>)[fx]!;
  const { now, utcOffset } = state.schedules!.data as { now: number; utcOffset: number };
  const { runs } = state[`history:cron:user/${id}`]!.data as { runs: { at: number }[] };
  const [ran, today] = [runs[0]!.at + utcOffset * 1000, now + utcOffset * 1000];
  const days = Math.floor(today / 86_400_000) - Math.floor(ran / 86_400_000);
  // Every newest run of the cases is less than a day old.
  expect([0, 1]).toContain(days);
  return `${days === 0 ? 'Today' : 'Yesterday'} ${new Date(ran).toISOString().slice(11, 16)}`;
}

const CASES = [
  { what: 'a failed run', fx: undefined, id: 'a3', said: '✗ Failed · exit 1', why: 'rclone: Failed to sync' },
  { what: 'a run that timed out', fx: 'history-timeout', id: 'a1', said: '✗ Timed out', why: 'restic: Timed out after 30 s' },
  { what: 'a run without a sign-in', fx: 'history-sign-in', id: 'a1', said: '✗ Failed · exit 77', why: 'This command needs a sign-in.' },
] as const;

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  for (const c of CASES) {
    test(`${cols}x${rows}: ${c.what}: no dot is left at a line's end, and the reason is on the next line`, async () => {
      s = await renderPage({ page: 'schedules', ...(c.fx ? { fx: c.fx } : {}), path: `/schedules?sel=cron%3Auser%2F${c.id}`, cols, rows, settleMs: 3000 });
      const f = await until((x) => x.includes(c.why));
      const lines = f.split('\n');
      const head = `${c.said} · ${await newestRun(c.fx ?? 'many', c.id)}`;
      const at = lines.findIndex((l) => l.includes(head));
      expect(at, f).toBeGreaterThan(-1);
      // After the time: nothing but the button and the frame.
      const rest = lines[at]!.slice(lines[at]!.indexOf(head) + head.length).replace('See output', '').replace(/[█▀▄│┃]/g, '').trim();
      expect(rest, f).toBe('');
      expect(lines[at + 1], f).toContain(c.why);
      expect(s.failures).toEqual([]);
      expect(f).not.toContain('could not be drawn');
    }, 180_000);
  }
}
