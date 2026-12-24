// A Claude sign-in that waits in its terminal: the page settles, and two pictures of it are the same. The link watch
// reads the terminal's output again and again while the sign-in waits, and a fixture sign-in waits for ever. Fixtures at
// instant latency shortened the watch's slow step (5 s) to 5 ms, so the page was busy for the whole watch and a picture
// came out settled or not by chance. The slow step now keeps its real length (view.tsx); the quick reads before it end.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps } from '../../../scripts/term/shot-replay';
import * as sem from '../../term/prim/semantics';
import { LINK_SLOW_MS } from './parts/Claude';
import shots from './shots';

let s: PageSession | null = null;
const setTimer = globalThis.setTimeout;
afterEach(() => { globalThis.setTimeout = setTimer; s?.close(); s = null; });

/** Every wait armed from now on, in ms. On a quick machine the shortened watch ran out by itself within seconds, and the
 *  page then settled too: what tells the two apart every time is the shortened slow step itself, 180 waits of 5 ms.
 *  (A wait of the full 5 s proves nothing: the setup watch on the same screen arms one of its own.) */
function armed(): number[] {
  const waits: number[] = [];
  const before = globalThis.setTimeout;
  globalThis.setTimeout = ((run: () => void, ms?: number, ...rest: unknown[]) => {
    waits.push(ms ?? 0);
    return (before as (...a: unknown[]) => unknown)(run, ms, ...rest);
  }) as typeof setTimeout;
  return waits;
}

const NAMES = ['claude-signin-link', 'claude-signin-no-link', 'connect-plan-signin-link'] as const;

for (const name of NAMES) {
  for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
    test(`${cols}x${rows}: ${name} settles, and stays as it is`, async () => {
      const shot = (shots as readonly { name: string; state: string; path: string; act?: readonly unknown[] }[]).find((x) => x.name === name);
      expect(shot).toBeDefined();
      s = await renderPage({ page: 'ai', path: `/ai${shot!.path}`, fx: shot!.state, cols, rows });
      const waits = armed();
      expect(await replay(s, shotSteps(shot as never), replayEnvOf(s, cols, rows, sem as never))).toBeNull();
      const first = await s.settle();
      // Fixtures at instant latency divide a wait by 1,000. A few: a library may arm a wait of this length of its own.
      expect(waits.filter((ms) => ms === LINK_SLOW_MS / 1_000).length, 'slow steps of the link watch cut to 5 ms').toBeLessThan(10);
      expect(s.settled, s.pendingText).toBe(true);
      const second = await s.settle();
      expect(s.settled, s.pendingText).toBe(true);
      expect(second).toBe(first);
    }, 240_000);
  }
}
