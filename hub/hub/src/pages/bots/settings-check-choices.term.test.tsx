// A Bot's settings, Guardrails and limits: the Check row's three choices are drawn whole in the drawer. The drawer's
// first layout is narrower than its last, and a one-of control that folded for it must not stay folded.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

for (const [cols, rows] of [[80, 24], [80, 40], [120, 40]] as const) {
  test(`${cols}x${rows}: Check shows its three choices side by side`, async () => {
    s = await renderPage({ page: 'bots', fx: 'idle', cols, rows, path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&settings=guardrails' });
    let frame = await s.settle();
    for (let i = 0; i < 20 && !frame.includes(strings['guard.mode']); i++) { await pause(250); frame = await s.settle(); }
    // At 80x24 the list of sections and the group's own words fill the drawer: the row stands further down.
    for (let i = 0; i < 6 && !frame.includes(`(•) ${strings['guard.mode.strict']}`); i++) { await s.keys.press('pagedown'); frame = await s.settle(); }
    const row = frame.split('\n').find((l) => l.includes(strings['guard.mode.strict']));
    expect(row, frame).toBeDefined();
    expect(row).toContain(`(•) ${strings['guard.mode.strict']}`);
    expect(row).toContain(`( ) ${strings['guard.mode.lenient']}`);
    expect(row).toContain(`( ) ${strings['guard.mode.off']}`);
    expect(s.failures).toEqual([]);
  }, 240_000);
}
