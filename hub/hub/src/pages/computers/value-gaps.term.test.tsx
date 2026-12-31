// Two lines of Computers in a terminal that keep their values apart and whole:
//   - a finished command: its exit code and its time are parted by the dot the rest of the line has (side by side,
//     "Exit code 127 40 ms" reads as one number);
//   - the counts above the list with Agent open beside it (about 46 cells): a count and its state wrap as one, and the
//     label and its number never break.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps, type ActingShot } from '../../../scripts/term/shot-replay';
import { openAskDock } from '../../kit/ask';
import * as sem from '../../term/prim/semantics';
import shots from './shots';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('a finished command: the exit code and the time are two values', async () => {
  const shot = shots.find((x) => x.name === 'detail-run-exit-error')!;
  s = await renderPage({ page: 'computers', fx: shot.state ?? null, cols: 80, rows: 24, path: `/computers${shot.path ?? ''}` });
  expect(await replay(s as never, shotSteps(shot as ActingShot), replayEnvOf(s, 80, 24, sem as never))).toBe(null);
  const code = strings['run.exit.code'].replace('{{code}}', '127');
  for (let i = 0; i < 100 && !s.frame.includes(code); i++) { await new Promise((r) => setTimeout(r, 200)); await s.settle(); }
  expect(s.frame, s.frame).toMatch(/✗ Exit code 127 · [\d.]+ m?s · /);
}, 240_000);

test('the counts beside an open Agent pane: each count with its state, the label whole', async () => {
  s = await renderPage({ page: 'computers', cols: 120, rows: 40 });
  openAskDock();
  for (let i = 0; i < 10 && !/│[^│]*│/.test(s.frame.split('\n')[8] ?? ''); i++) await s.settle();
  const pane = s.frame.split('\n').map((l) => (l.split('│')[1] ?? '').replace(/[█░▀▄]/g, ' ').trimEnd());
  // The pane is the narrow one this is about, or the test proves nothing.
  expect(Math.max(...pane.map((l) => l.length)), s.frame).toBeLessThan(60);
  const at = pane.findIndex((l) => l.includes('5 running'));
  expect(pane[at], s.frame).toMatch(/^ *Computers 10 · 5 running/);
  // The next stat ends the counts. Not found, slice() would take -1 as "up to the last line".
  const end = pane.findIndex((l) => l.includes(`${strings['strip.servers']} 4`));
  expect(end, s.frame).toBeGreaterThan(at);
  const said = pane.slice(at, end).map((l) => l.trim()).join(' ');
  expect(said, s.frame).toBe('Computers 10 · 5 running · 2 stopped · 1 failed · 1 starting · 1 other');
}, 240_000);
