// Schedules, a schedule whose newest run timed out with its error kept as output, while the row's own last result
// (read before that run) still says Worked: the failed-run line says what History holds for that run (Timed out,
// never "Worked" over a timeout's output), and See output opens that run in History with its output.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const OUTPUT = 'restic: Timed out after 30 s waiting for the repository lock';

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

test('120x40: the timed-out run\'s line says Timed out, and See output opens its output in History', async () => {
  s = await renderPage({ page: 'schedules', fx: 'history-timeout', path: '/schedules?sel=cron%3Auser%2Fa1', cols: 120, rows: 40, settleMs: 3000 });
  let f = await until((x) => x.includes('See output'));
  const line = f.split('\n').find((l) => l.includes('See output'));
  expect(line, f).toBeDefined();
  expect(line).toContain('Timed out');
  expect(line).not.toContain('Worked');
  expect(line).not.toContain('Failed');
  // The output is not on screen until the run is opened (the line shows its first line under it: count the places).
  const before = f.split(OUTPUT).length - 1;
  const r = s.renderer as unknown as { root: never; stdin: never };
  const [see] = queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'button', { name: 'See output' });
  expect(see, f).toBeDefined();
  act(see!, 'press');
  f = await until((x) => x.split(OUTPUT).length - 1 > before);
  expect(f.split(OUTPUT).length - 1, f).toBeGreaterThan(before);
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
  expect(f).not.toContain('could not be drawn');
}, 180_000);
