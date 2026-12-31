// A computer that is being made, in the terminal Hub: its row says so and, once that takes long, one sentence says why. The web's
// own cases are making.test.tsx.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';
import strings from './strings.en.json';

setDefaultTimeout(120_000);

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

/** The page's words as one line: borders and the scroll bar out, so a wrapped sentence reads whole. */
const main = (): string => s!.frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1).replace(/[│┃║└┘┌┐─╭╮╰╯█▀▄]/g, ' ')).join(' ').replace(/\s+/g, ' ');

/** The fixture world's list with atlas in this status, the account's for three minutes (a wait is long after one). The time
 *  is taken at the answer, on the clock the page is drawn on: the world's created_at follows the real clock, which can be
 *  ahead of the page's, and a start ahead of now is no wait at all. */
const wrap = (status: string) => (inner: (...a: never[]) => Promise<unknown>) => async (method: string, url: string, ...rest: unknown[]): Promise<unknown> => {
  const got = await (inner as unknown as (...a: unknown[]) => Promise<unknown>)(method, url, ...rest);
  if (method.toUpperCase() !== 'GET' || !/\/computers(\?|$)/.test(url)) return got;
  const body = got as { data?: { computers?: { name?: string }[] } };
  const owned_since = new Date(Date.now() - 3 * 60_000).toISOString();
  return { ...body, data: { ...body.data, computers: (body.data?.computers ?? []).map((c) => (c.name === 'atlas' ? { ...c, status, owned_since } : c)) } };
};

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols} columns: being made for long: the row says so and one sentence says why, nothing cut`, async () => {
    s = await renderPage({ page: 'computers', path: '/computers', cols, rows, settleMs: 1500, wrapHoody: wrap('creating') as never });
    await s.settle();
    const says = strings['making.long'].replace('{{name}}', 'atlas');
    // The list's answer can come after the screen first stands still, on a busy machine: up to ten seconds for it.
    for (let i = 0; i < 40 && !main().includes(says); i++) { await new Promise((r) => setTimeout(r, 250)); await s.settle(); }
    expect(main()).toContain(says);
    // Both sizes draw list rows: they have the status at their end and no action column, so not the web table's "Being made…".
    expect(s.frame, s.frame).toMatch(/atlas .*Starting/);
    expect(layoutFaults(s.renderer.root as never, { cols, rows }).filter((f) => f.path.includes('MakingNote'))).toEqual([]);
  });
}

test('one that starts again says nothing of the kind', async () => {
  s = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40, settleMs: 1500, wrapHoody: wrap('starting') as never });
  await s.settle();
  expect(main()).not.toContain(strings['making.long'].replace('{{name}}', 'atlas'));
  expect(main()).not.toContain(strings['making.note']);
});
