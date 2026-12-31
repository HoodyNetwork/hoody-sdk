// "Run a program", Docker image, in the terminal: the same form, its fields by keyboard, and the same line sent.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../../../term/prim/semantics';
import { defaultAdds } from '../../sandbox/fixtures';
import st from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const SLOW = 240_000;
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): string => focusedNode(tree())?.name ?? '';
async function tabTo(want: RegExp): Promise<void> {
  const seen: string[] = [];
  for (let i = 0; i < 80 && !want.test(focused()); i++) { await s!.keys.press('tab'); seen.push(focused()); }
  expect({ want: String(want), found: want.test(focused()), seen: want.test(focused()) ? [] : seen }).toEqual({ want: String(want), found: true, seen: [] });
}
let before = 0;
async function open(cols: number, rows: number): Promise<string> {
  s = await renderPage({ page: 'programs', path: '/programs?win=run&way=image', cols, rows });
  before = defaultAdds.length;
  return s.settle();
}
async function until(good: (frame: string) => boolean): Promise<string> {
  let f = await s!.settle();
  for (let i = 0; i < 40 && !good(f); i++) { await new Promise((r) => { setTimeout(r, 250); }); f = await s!.settle(); }
  return f;
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`drawn ${cols}x${rows}`, async () => {
    expect(await open(cols, rows)).toContain(st.which);
    expect(s!.placeholders.rendered).toEqual([]);
    expect(s!.failures).toEqual([]);
    expect(s!.traps).toEqual([]);
  }, SLOW);
}

test('postgres by keyboard: its password is hidden, and the line names it only', async () => {
  await open(120, 60);
  await tabTo(new RegExp(`^${st.which.replace('?', '\\?')}`));
  await s!.keys.type('postgres');
  expect(await until((f) => f.includes('POSTGRES_PASSWORD'))).toContain('POSTGRES_PASSWORD');
  await tabTo(/POSTGRES_PASSWORD/);
  await s!.keys.type('hush-hush');
  expect(await s!.settle()).not.toContain('hush-hush');
  await until((f) => f.includes('5433'));
  await tabTo(/^Run postgres/);
  await s!.keys.press('enter');
  await s!.settle();
  expect(defaultAdds.slice(before).map((a) => a.body)).toMatchObject([{
    command: expect.stringContaining("' postgres --rm --name postgres -p 127.0.0.2:5433:5432 --env POSTGRES_PASSWORD -v postgres-data:/var/lib/postgresql postgres"),
    environment: { POSTGRES_PASSWORD: 'hush-hush' },
  }]);
}, SLOW);

test('without its password nothing is sent', async () => {
  await open(120, 60);
  await tabTo(new RegExp(`^${st.which.replace('?', '\\?')}`));
  await s!.keys.type('postgres');
  await until((f) => f.includes('5433'));
  await tabTo(/^Run postgres/);
  await s!.keys.press('enter');
  expect(await until((f) => f.includes(st.fix))).toContain(st.fix);
  expect(defaultAdds.slice(before)).toEqual([]);
}, SLOW);
