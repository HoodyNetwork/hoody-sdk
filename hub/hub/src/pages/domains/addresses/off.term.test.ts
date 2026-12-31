// Free addresses switched off as a whole, in the terminal: an account without any sees nothing of them on Domains or on
// Ports & aliases, an account with some sees them as off, and an API from before them shows nothing and no error. And the limits refused for too many reads.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { replay, shotSteps } from '../../../../scripts/term/shot-replay';
import { queryAllByRole, semanticsOf, type SemNode } from '../../../term/prim/semantics';
import strings from './strings.en.json';

type WrapHoody = NonNullable<Parameters<typeof renderPage>[0]['wrapHoody']>;

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const SIZES = [[80, 60], [120, 60]] as const;
/** The page's own part of the frame as one line of words: a sentence may wrap in its column, beside the left menu (from 120
 *  columns) and before the scroll bar. */
async function words(page: string, fx: string | null, path: string, cols: number, rows: number, wrapHoody?: WrapHoody): Promise<string> {
  s = await renderPage({ page, fx, path, cols, rows, ...(wrapHoody ? { wrapHoody } : {}) });
  const lines = (await s.settle()).split('\n');
  return lines.map((l) => (cols >= 120 ? l.replace(/^[^│]*│/, '') : l)).join(' ').replace(/[\s│█▀▄]+/g, ' ');
}
const OFF_NOTE = strings['note.domainOff'].replace('{{domain}}', 'hoody.link');
const DOMAINS = '/domains/addresses';
const PORTS = '/programs?tab=ports';

/** An API from before free addresses: it has none of their routes (fixtures.ts addressStates.old). `asked` keeps each
 *  refused path, so a case can tell that the page did ask. */
function olderApi(asked: string[]): WrapHoody {
  return (inner) => (method, url, body, opts, meta) => {
    if (!/^\/addresses(\/|$)/.test(meta.path)) return inner(method, url, body, opts, meta);
    asked.push(meta.path);
    return Promise.reject({ status: 404, code: 'NOT_FOUND', data: { error: 'NOT_FOUND' }, retryAfter: null });
  };
}

const below = (n: SemNode): SemNode[] => n.children.flatMap((c) => [c, ...below(c)]);
/** What is drawn in each part of the table row that holds `text`, one line of words a part: a sentence wraps inside its
 *  column, so a line of the frame mixes it with its neighbours. Read from the frame, so words that are cut are missing. */
async function rowParts(text: string): Promise<string[]> {
  const lines = (await s!.settle()).split('\n').map((l) => [...l]);
  const r = s!.renderer as unknown as { root: never; stdin: never };
  const row = queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'row').find((x) => below(x).some((c) => c.name.includes(text)));
  return (row ? below(row) : []).map(({ box: [x, y, w, h] }) => lines.slice(y, y + h).map((l) => l.slice(x, x + w).join('')).join(' ').replace(/\s+/g, ' ').trim());
}

for (const [cols, rows] of SIZES) {
  for (const [name, page, fx, path, there] of [
    ['none there, Domains', 'domains', 'addressesOff', DOMAINS, 'No domains yet'],
    ['none there, Ports & aliases', 'programs', 'ports-addresses-off-none', PORTS, '3000'],
    ['an older API, Domains', 'domains', 'addressesOldApi', DOMAINS, 'ada.dev'],
    ['an older API, Ports & aliases', 'programs', null, PORTS, '3000'],
  ] as const) {
    test(`${cols} columns, ${name}: nothing of them and no error`, async () => {
      // Without a state, Ports & aliases has free addresses: there the older API is this case's own.
      const asked: string[] = [];
      const f = await words(page, fx, path, cols, rows, fx === null ? olderApi(asked) : undefined);
      if (fx === null) expect(asked).toContain('/addresses/limits');
      expect(f).toContain(there);
      for (const text of [strings.title, strings.get, 'hoody.link', 'Retry', 'Try again']) expect(f).not.toContain(text);
    }, 240_000);
  }

  test(`${cols} columns, some there: they show as off`, async () => {
    const f = await words('domains', 'addressesOffHave', DOMAINS, cols, rows);
    for (const text of ['release-notes.hoody.link', strings['state.off'], strings['need.domainsFull']]) expect(f).toContain(text);
    // The reason, whole, in the address's own row.
    expect((await rowParts('release-notes.hoody.link')).filter((x) => x.includes(OFF_NOTE))).not.toEqual([]);
    expect(f).not.toContain(strings['need.yoursKeep']);
    s?.close();
    const p = await words('programs', 'ports-addresses-off', PORTS, cols, 90);
    for (const text of [strings.title, 'release-notes.hoody.link', strings['need.domainsFull']]) expect(p).toContain(text);
    expect((await rowParts('release-notes.hoody.link')).filter((x) => x.includes(OFF_NOTE))).not.toEqual([]);
  }, 240_000);
}

test('the limits read too often (429) after a change: the first numbers stay, with no error', async () => {
  const [cols, rows] = [120, 60];
  s = await renderPage({ page: 'domains', fx: 'addressesLimited', path: `${DOMAINS}?address=release-notes.hoody.link`, cols, rows });
  await s.settle();
  const r0 = (s as unknown as { renderer: { root: unknown; stdin?: unknown } }).renderer;
  const tree = () => semanticsOf({ root: r0.root, stdin: r0.stdin } as never) as never;
  const steps = shotSteps({ act: [
    { click: `role=dialog >> role=button[name="${strings['act.off']}"s]` },
    { click: `role=alertdialog >> role=button[name="${strings['act.off']}"s]` },
    { waitFor: `text=${strings['note.off']}` },
    { press: 'Escape' },
  ] });
  expect(await replay(s, steps, { tree, cols, rows })).toBeNull();
  const f = (await s.settle()).replace(/\s+/g, ' ');
  // The change used one of the 21: a second good read would say 20.
  for (const text of [strings['limit.usedOf'].replace('{{used}}', '7').replace('{{total}}', '25'), '21', strings['note.off'].split('.')[0]!]) expect(f).toContain(text);
  for (const text of ['Retry', 'Try again', strings['need.domainsFull']]) expect(f).not.toContain(text);
}, 240_000);
