// Claude's sign-in in a small terminal: once it waits for the code, the code field has the keyboard and stands on the screen (Enter sends
// the code). The button that started the sign-in is gone by then, and at 80x24 the field was drawn below the edge, with nothing that
// said so.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { replay, replayEnvOf, shotSteps } from '../../../scripts/term/shot-replay';
import * as sem from '../../term/prim/semantics';
import shots from './shots';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const name of ['claude-signin-link', 'claude-signin-no-link'] as const) {
  for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
    test(`${cols}x${rows}: ${name}: the code field has the keyboard, on the screen`, async () => {
      const shot = (shots as readonly { name: string; state: string; path: string }[]).find((x) => x.name === name);
      expect(shot).toBeDefined();
      s = await renderPage({ page: 'ai', path: `/ai${shot!.path}`, fx: shot!.state, cols, rows });
      expect(await replay(s, shotSteps(shot as never), replayEnvOf(s, cols, rows, sem as never))).toBeNull();
      const f = await s.settle();
      const on = sem.focusedNode(sem.semanticsOf(s.renderer as unknown as sem.SemRoot));
      expect(on?.name, f).toBe(strings['claude.code']);
      // Drawn on the screen: its label, then its row with the rail of a field that has the keyboard.
      const lines = f.split('\n');
      const y = on!.box[1];
      expect(lines[y - 1], f).toContain(strings['claude.code']);
      expect(lines[y], f).toContain('┃');
      // Its button is the next stop, and comes onto the screen with the focus.
      await s.keys.press('s'); await s.keys.press('tab'); await s.settle();
      expect(sem.focusedNode(sem.semanticsOf(s.renderer as unknown as sem.SemRoot))?.name, s.frame).toBe(strings['claude.codeSend']);
      expect(s.frame).toContain(strings['claude.codeSend']);
    }, 240_000);
  }
}
