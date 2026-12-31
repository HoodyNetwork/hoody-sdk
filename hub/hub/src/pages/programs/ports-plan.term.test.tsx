// The ports in the terminal: the list of every open port (?tab=ports) and an open program's own Ports.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A Hoody kit program says so beside its name; a port no web address leads to says that in words | 'open ports' |
// | 2 | Start a port stands in the program's Ports at every size, and not where the program has no range to start one from | 'start a port' |
// | 3 | A port with a short address names it; one without says only whether it runs | 'short address' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

async function draw(o: { fx?: string; path: string; cols: number; rows?: number }): Promise<string[]> {
  s?.close();
  s = await renderPage({ page: 'programs', fx: o.fx ?? null, path: o.path, cols: o.cols, rows: o.rows ?? 90 });
  return (await s.settle()).split('\n');
}
const buttons = (name: string): number => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'button', { name }).length;
};

for (const cols of [80, 100, 120]) {
  test(`open ports ${cols}`, async () => {
    const f = await draw({ path: '/programs?tab=ports', cols });
    const all = f.join('\n');
    const row = f.findIndex((l) => l.includes('hoody-notes'));
    expect(row, all).toBeGreaterThan(-1);
    expect(f.slice(row, row + 2).join(' ')).toContain(strings['pa.ports.kit']);
    const inside = f.findIndex((l) => /\b9229\b/.test(l));
    expect(inside, all).toBeGreaterThan(-1);
    // The words may wrap in a narrow cell.
    expect(f.slice(inside, inside + 2).join(' '), all).toContain('Only inside');
  }, 240_000);
}

for (const cols of [80, 120, 200]) {
  test(`start a port ${cols}`, async () => {
    const f = await draw({ path: '/programs?sel=prog%3A2', cols });
    expect(buttons(strings['port.startA']), f.join('\n')).toBe(1);
    const one = await draw({ path: '/programs?sel=prog%3A1', cols });
    expect(one.join('\n')).toContain('3000');
    expect(buttons(strings['port.startA'])).toBe(0);
  }, 240_000);
}

test('short address', async () => {
  const none = (await draw({ fx: 'big-range', path: '/programs?sel=prog%3A41', cols: 120 })).join('\n');
  expect(none).toMatch(new RegExp(`9100\\s.*${strings['address.notStarted']}`));
  expect(none).toContain(strings['address.idlePlain']);
  expect(none).toContain(strings['address.showAll'].replace('{{n}}', '40'));
  expect(none).not.toContain(strings['pa.ports.col.aliases']);
  const some = (await draw({ path: '/programs?sel=prog%3A1', cols: 120 })).join('\n');
  expect(some).toContain(strings['pa.ports.col.aliases']);
  expect(some).toContain('my-app-web');
}, 240_000);
