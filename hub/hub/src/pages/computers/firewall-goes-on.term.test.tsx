// "Block internet access" in a terminal, left for another tab of the computer while its rules are being set: the run goes on
// to its end and says so in the terminal's toast (the web: parts/NoInternet.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { leaveCount } from '@core';
import { closeToast, toastQueue } from '../../kit/states/Toast.store';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import fw from './parts/Firewall.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
const toasts = () => toastQueue().visibleToasts.map((x) => x.content);
afterEach(() => { s?.close(); s = null; for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
async function find(role: Role, name: string | RegExp): Promise<SemNode> {
  for (let i = 0; i < 8 && !all(role, name)[0]; i++) await s!.settle();
  const n = all(role, name)[0];
  expect(n, `${role} ${String(name)}`).toBeDefined();
  return n!;
}
const opening = (x: string) => new RegExp(`^${x}…?$`);

test('Block internet access goes on when another tab is opened, and its end is told there', async () => {
  // Every added rule is set at once; its answer waits until the other tab is shown.
  let added = 0;
  let answer = () => {};
  const shown = new Promise<void>((ok) => { answer = ok; });
  const held: NonNullable<Parameters<typeof renderPage>[0]['wrapHoody']> = (inner) => async (method, url, body, opts, meta) => {
    const r = await inner(method, url, body, opts, meta);
    if (method === 'POST' && url.includes('/firewall/egress')) { added++; await shown; }
    return r;
  };
  s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1&tab=network', fx: 'netDirect', cols: 200, rows: 50, wrapHoody: held });
  await s.settle();
  act(await find('button', opening(fw['ni.blockGo'])), 'press');
  await s.settle();
  act(await find('button', fw['ni.ask.go']), 'press');
  for (let i = 0; i < 20 && added === 0; i++) await s.settle();
  expect(added, 'the first rule is on its way').toBe(1);
  expect(leaveCount(), 'the run is on').toBe(1);
  act(await find('tab', strings['tab.overview']), 'press');
  const blockOrAllow = () => all('button', opening(fw['ni.blockGo'])).length + all('button', opening(fw['ni.allowGo'])).length;
  for (let i = 0; i < 20 && blockOrAllow() > 0; i++) await s.settle();
  expect(blockOrAllow(), 'the Network tab is gone').toBe(0);
  expect(toasts()).toEqual([]);
  answer();
  for (let i = 0; i < 20 && toasts().length === 0; i++) await s.settle();
  expect(added).toBe(3);
  expect(leaveCount()).toBe(0);
  expect(toasts()).toHaveLength(1);
  expect(toasts()[0]).toMatchObject({ title: fw['ni.done.on'].replaceAll('{{name}}', 'atlas'), tone: 'ok' });
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
  expect(s.placeholders.rendered).toEqual([]);
}, 240_000);
