// A link that names its computer, in the terminal: Schedules, Logs and Scripts show that computer and not the one of the top bar
// (before, Schedules and Logs ignored the name in the link). Two computers that fit an older link are both shown, told apart by the
// end of their ids, on 80 and 120 columns; nothing of the page is drawn until one is picked. The Computers page asks the same way.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const B = 'c0a7150000000000000000b2';
const TWIN = `${'d'.repeat(20)}00b2`;
type Wrap = NonNullable<Parameters<typeof renderPage>[0]['wrapHoody']>;
/** The shown realm's list with borealis in it. The sample has borealis in another realm, so the list of this one leaves it out; here it
 *  stands beside atlas, as atlas's row under its own id and name. The Computers page's own sample has it already. */
const listed = (more: (b: Record<string, unknown>) => Record<string, unknown>[]): Wrap => (inner) => async (method, url, body, opts, meta) => {
  const answer = await inner(method, url, body, opts, meta);
  const data = (answer as { data?: { computers?: Record<string, unknown>[] } } | undefined)?.data;
  const atlas = data?.computers?.find((c) => c.name === 'atlas');
  if (!data?.computers || !atlas) return answer;
  const had = data.computers.find((c) => c.id === B);
  const b = had ?? { ...atlas, id: B, name: 'borealis' };
  return { ...(answer as object), data: { ...data, computers: [...data.computers, ...(had ? [] : [b]), ...more(b)] } };
};
const alone = listed(() => []);
/** The same with a second computer of borealis's name and last four characters. */
const twins = listed((b) => [{ ...b, id: TWIN }]);
const flat = (frame: string): string => frame.split('\n').map((l) => l.replace(/[│┌┐└┘─█▀▄]/g, ' ').trim()).join(' ').replace(/\s+/g, ' ');
async function until(ok: (f: string) => boolean): Promise<string> {
  let f = flat(s!.frame);
  for (let i = 0; i < 40 && !ok(f); i++) {
    await new Promise((r) => setTimeout(r, 250));
    f = flat(await s!.settle());
  }
  return f;
}

// Scripts by a link of now: a handle in its address is its own Computer filter, never a link's.
for (const [page, link, end] of [['schedules', 'an older link', '00b2'], ['logs', 'an older link', '00b2'], ['scripts', 'a link of now', B.slice(-12)]] as const) {
  test(`${page}: ${link} to borealis shows borealis, not the top bar's atlas`, async () => {
    s = await renderPage({ page, path: `/${page}?computer=borealis.${end}`, cols: 120, rows: 40, wrapHoody: alone });
    const f = await until((x) => x.includes('borealis') && !x.includes(strings['lc.pick.title']));
    expect(f).toContain('borealis');
    expect(f).not.toContain(strings['lc.none.title']);
    expect(s.failures).toEqual([]);
  }, 240_000);
}

for (const [page, key] of [['schedules', 'computer'], ['logs', 'computer'], ['computers', 'sel']] as const) {
  for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
    test(`${page} ${cols}x${rows}: two that fit are both shown, each with the end of its id`, async () => {
      s = await renderPage({ page, path: `/${page}?${key}=borealis.00b2`, cols, rows, wrapHoody: twins });
      const f = await until((x) => x.includes(strings['lc.pick.title']));
      expect(f).toContain(strings['lc.pick.title']);
      expect(f).toContain(B.slice(-12));
      expect(f).toContain(TWIN.slice(-12));
      expect(f).not.toContain(TWIN);
      expect(s.failures).toEqual([]);
      expect(s.trapsAt).toEqual([]);
    }, 240_000);
  }
}
