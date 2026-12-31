// Cards drawn as rows keep their footer (columns marked card: 'foot'): a Servers card shows its AI use and Wallet &
// usage shows each server's lanes. Each lane is one line, its whole name, then its meter and percent (or its words).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const laneLine = (lines: string[], name: string): string => {
  const l = lines.find((x) => new RegExp(`\\b${name}\\s+\\S`).test(x));
  expect(l, `no lane line for ${name}`).toBeDefined();
  return l!;
};

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: a Servers card shows its AI use, one line per lane`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers/servers', cols, rows });
    let frame = await s.settle();
    for (let i = 0; i < 40 && !frame.includes('AI USE'); i++) { await new Promise((r) => setTimeout(r, 250)); frame = await s.settle(); }
    const lines = frame.split('\n');
    // The first card's server (Bright Lynx): Chat at its limit, Titles and quick checks near it, each with its mark.
    expect(lines.some((l) => l.includes('AI USE'))).toBe(true);
    expect(laneLine(lines, 'Chat')).toMatch(/Chat\s+[█░]+ ✗ 100%/);
    expect(laneLine(lines, 'Titles and quick checks')).toMatch(/Titles and quick checks\s+[█░]+ ! 80%/);
    expect(laneLine(lines, 'Web search')).toMatch(/Web search\s+[█░]+ 20%/);
    expect(lines.join('\n')).not.toMatch(/Chat\d|checks\d|SpeechNot/);
  }, 240_000);
}

// 160 rows: the servers' lanes stand far down the page. The state is named, because the readings
// are its own: in `many` the first server's lane stands at 10%, a bar without a warning mark.
test('120x160: Wallet & usage: each lane name is whole on its line ("Titles and quick checks" never wraps)', async () => {
  s = await renderPage({ page: 'billing', fx: 'many', path: '/billing?view=wallet', cols: 120, rows: 160 });
  const lines = (await s.settle()).split('\n');
  expect(laneLine(lines, 'Titles and quick checks')).toMatch(/Titles and quick checks\s+[█░]+\s+10%/);
  expect(lines.some((l) => l.replace(/^.*│/, '').trim() === 'checks')).toBe(false);
}, 240_000);
