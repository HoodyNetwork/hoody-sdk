// A schedule's Advanced section in a terminal: the cron expression and what it means are one fact of two lines, and both
// start at the column every value starts at. Lined up at their ends (the web's spec sheet) the shorter one stood some
// cells to the right of the other, under nothing.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import shots from './shots';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const name of ['detail-timer', 'detail-web']) {
  test(`${name}: the expression and its meaning start at the same column`, async () => {
    const shot = shots.find((x) => x.name === name)!;
    s = await renderPage({ page: 'schedules', cols: 80, rows: 70, path: `/schedules${shot.path!}` });
    for (let i = 0; i < 20 && !s.frame.includes(strings['e.expr']); i++) await s.settle();
    const lines = s.frame.split('\n');
    const y = lines.findIndex((l) => l.includes(strings['e.expr']));
    expect(y, s.frame).toBeGreaterThan(0);
    // The label, two cells, then the value: "Cron expression  0 8 * * * [copy]".
    const at = lines[y]!.indexOf(strings['e.expr']) + strings['e.expr'].length + 2;
    expect(lines[y]!.slice(at), s.frame).toMatch(/^[\d*/]\S* .*\[copy\]/);
    expect(lines[y]!.slice(at - 2, at)).toBe('  ');
    expect(lines[y + 1]!.slice(0, at).trim(), s.frame).toBe('');
    expect(lines[y + 1]!.slice(at), s.frame).toMatch(/^Every \S/);
  }, 240_000);
}
