// The ports tables in the terminal (parts/listPlan.term.ts): the Ports & aliases tab and a program's own Ports.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | 80x24: a Hoody kit program's tag shows whole under its name, and no Open ports cell ends in "…" | 'kit tag' |
// | 2 | 120x40: Open ports keeps its Kind column | 'kind stays' |
// | 3 | A program's Ports has no Alias column while no port shown has an alias, so "(not running yet)" is not cut; with an alias the column is there | 'alias column' |
// | 4 | Start a port is the open program's one accent, in sight at every size (never folded into the ⋯ menu); the header's Launch an app turns quiet beside it, and is the accent again for a program with no range | 'start a port' |
// | 5 | 120x40: every Kind cell has its word, "Local only" too | 'kind stays' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';
import sb from './sandbox/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function draw(o: { fx?: string; path: string; cols: number; rows: number }): Promise<string[]> {
  s = await renderPage({ page: 'programs', fx: o.fx ?? null, path: o.path, cols: o.cols, rows: o.rows });
  return (await s.settle()).split('\n');
}
const head = (...cols: string[]) => new RegExp(cols.join('\\s+'));

test('kit tag', async () => {
  const f = await draw({ path: '/programs?tab=ports', cols: 80, rows: 24 });
  const row = f.findIndex((l) => l.includes('hoody-notes'));
  expect(row, f.join('\n')).toBeGreaterThan(-1);
  expect(f[row]).not.toContain('…');
  expect(f[row + 1]).toContain(strings['pa.ports.kit']);
}, 240_000);

test('kind stays', async () => {
  const f = await draw({ path: '/programs?tab=ports', cols: 120, rows: 40 });
  expect(f.some((l) => head(strings['pa.ports.col.port'], strings['pa.ports.col.program'], strings['pa.ports.col.kind'], strings['pa.ports.col.address']).test(l)), f.join('\n')).toBe(true);
  // Every row's Kind cell has its word: the longest one too.
  const local = f.find((l) => /\b9229\b/.test(l));
  expect(local, f.join('\n')).toContain(strings['pa.ports.kind.local']);
}, 240_000);

const QUIET_LAUNCH = `[+ ${strings.runApp}]`;
const QUIET_NEW = `[+ ${sb['np.new']}]`;
for (const cols of [80, 120, 200]) {
  test(`start a port: ${cols} columns`, async () => {
    const f = await draw({ path: '/programs?sel=prog%3A2', cols, rows: 50 });
    const all = f.join('\n');
    expect(all).toContain(strings['port.startA']);
    // The accent is Start a port: no brackets on it, and the header's own creation button is the bracketed, quiet one.
    expect(all).not.toContain(`[${strings['port.startA']}]`);
    if (cols === 120) expect(all).toContain(QUIET_LAUNCH);
    if (cols === 200) expect(all).toContain(QUIET_NEW);
  }, 240_000);
}

test('start a port: no range', async () => {
  const f = await draw({ path: '/programs?sel=prog%3A1', cols: 120, rows: 40 });
  expect(f.join('\n')).toContain(strings.runApp);
  expect(f.join('\n')).not.toContain(QUIET_LAUNCH);
}, 240_000);

test('alias column', async () => {
  const none = await draw({ fx: 'big-range', path: '/programs?sel=prog%3A41', cols: 120, rows: 40 });
  expect(none.some((l) => l.includes('9100') && l.includes(strings['address.notStarted'])), none.join('\n')).toBe(true);
  expect(none.some((l) => l.includes(strings['address.idlePlain'])), none.join('\n')).toBe(true);
  expect(none.some((l) => l.includes(strings['address.showAll'].replace('{{n}}', '40'))), none.join('\n')).toBe(true);
  expect(none.some((l) => l.includes(strings['pa.ports.col.aliases']))).toBe(false);
  s!.close(); s = null;
  const some = await draw({ path: '/programs?sel=prog%3A1', cols: 120, rows: 40 });
  expect(some.some((l) => l.includes(strings['pa.ports.col.aliases']) && l.includes('shop-front')), some.join('\n')).toBe(true);
}, 240_000);
