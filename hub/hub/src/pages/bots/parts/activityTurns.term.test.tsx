// A Bot's Activity gives an event message the full row below its heading. A blank row separates adjacent turns.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: an event's message is under its label, and a blank row parts the turns`, async () => {
    s = await renderPage({ page: 'bots', cols, rows });
    await s.settle();
    await s.keys.press('enter');
    let f = await s.settle();
    const at = (x: string) => f.split('\n').findIndex((l) => l.includes(x));
    const whole = () => at('Task report') > Math.max(1, at('‹ Bots')) + 1 && at('The deploy failed because the build step') > 0;
    // The report row is above the log's end, which is where the log opens.
    const input = (s.renderer as unknown as { stdin: { emit(event: 'data', data: Buffer): void } }).stdin;
    const wheel = Buffer.from(`\x1b[<64;${Math.floor(cols / 2)};${Math.floor(rows / 2)}M`);
    for (let i = 0; i < 16 && !whole(); i++) { input.emit('data', wheel); f = await s.settle(); }
    // Its label can stand right under the tabs then: once more, so that what is above it is in sight too.
    if (/━━/.test(f.split('\n').slice(Math.max(0, at('Task report') - 2), at('Task report')).join())) { input.emit('data', wheel); f = await s.settle(); }
    const lines = f.split('\n');
    const label = at('Task report');
    const body = at('The deploy failed because the build step');
    expect(label, f).toBeGreaterThan(0);
    expect(body, f).toBeGreaterThan(label);
    expect(body, f).toBeLessThanOrEqual(label + 2);
    expect(lines[body]!.indexOf('The deploy failed')).toBe(lines[label]!.search(/i\s+Task report/));
    expect(lines.slice(label, body).join(' ')).toMatch(/days? ago/);
    expect(lines[label - 1]!.replace(/^.*│/, '').replace(/[█▄▀]/g, '').trim()).toBe('');
    expect(lines[label - 2]!.replace(/^.*│/, '').replace(/[█▄▀]/g, '').trim()).not.toBe('');
    expect(s.trapsAt).toEqual([]);
  }, 240_000);
}
