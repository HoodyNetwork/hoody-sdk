// Free addresses switched off as a whole, in the terminal: an account without any sees nothing of them on Domains or on
// Ports & aliases, an account with some sees them as off, and an API from before them shows nothing and no error. And the limits refused for too many reads.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { replay, shotSteps } from '../../../../scripts/term/shot-replay';
import { semanticsOf } from '../../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const SIZES = [[80, 60], [120, 60]] as const;
/** The page's own part of the frame as one line of words: a sentence may wrap in its column, beside the left menu (from 120
 *  columns) and before the scroll bar. */
async function words(page: string, fx: string | null, path: string, cols: number, rows: number): Promise<string> {
  s = await renderPage({ page, fx, path, cols, rows });
  const lines = (await s.settle()).split('\n');
  return lines.map((l) => (cols >= 120 ? l.replace(/^[^│]*│/, '') : l)).join(' ').replace(/[\s│█▀▄]+/g, ' ');
}
const OFF_NOTE = strings['note.domainOff'].replace('{{domain}}', 'link.example');
const DOMAINS = '/domains/addresses';
const PORTS = '/programs?tab=ports';

for (const [cols, rows] of SIZES) {
  for (const [name, page, fx, path, there] of [
    ['none there, Domains', 'domains', 'addressesOff', DOMAINS, 'No domains yet'],
    ['none there, Ports & aliases', 'programs', 'ports-addresses-off-none', PORTS, '3000'],
    ['an older API, Domains', 'domains', 'addressesOldApi', DOMAINS, 'ada.dev'],
    ['an older API, Ports & aliases', 'programs', null, PORTS, '3000'],
  ] as const) {
    test(`${cols} columns, ${name}: nothing of them and no error`, async () => {
      const f = await words(page, fx, path, cols, rows);
      expect(f).toContain(there);
      for (const text of [strings.title, strings.get, 'link.example', 'Retry', 'Try again']) expect(f).not.toContain(text);
    }, 240_000);
  }

  test(`${cols} columns, some there: they show as off`, async () => {
    const f = await words('domains', 'addressesOffHave', DOMAINS, cols, rows);
    for (const text of ['corner-bakery.link.example', strings['state.off'], strings['need.domainsFull'], OFF_NOTE]) expect(f).toContain(text);
    expect(f).not.toContain(strings['need.yoursKeep']);
    s?.close();
    const p = await words('programs', 'ports-addresses-off', PORTS, cols, 90);
    for (const text of [strings.title, 'corner-bakery.link.example', strings['need.domainsFull'], OFF_NOTE]) expect(p).toContain(text);
  }, 240_000);
}

test('the limits read too often (429) after a change: the first numbers stay, with no error', async () => {
  const [cols, rows] = [120, 60];
  s = await renderPage({ page: 'domains', fx: 'addressesLimited', path: `${DOMAINS}?address=corner-bakery.link.example`, cols, rows });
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
