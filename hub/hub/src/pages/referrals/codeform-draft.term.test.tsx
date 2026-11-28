// A custom code made from the terminal while the person typed on: the create is held on its way, a newer draft is typed
// into the New code field, then the create answers. The code is listed, and the field keeps the newer draft and the
// focus (only a field that still holds the draft that was sent empties). The web form's test is writes.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const FIELD = strings['create.label'];
const retire = (code: string): string => strings['release.label'].replace('{{code}}', code);
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
async function one(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = all(role, name)[0];
  for (let i = 0; i < 5 && !n; i++) { await s!.settle(); n = all(role, name)[0]; }
  expect(n).toBeDefined();
  return n!;
}
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 5 && !ok(); i++) await s!.settle();
}

test('a newer draft typed while the create was out keeps its text and the focus once the code is made', async () => {
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  let held = 0;
  s = await renderPage({
    page: 'referrals', fx: null, cols: 120, rows: 40,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (method.toUpperCase() === 'POST' && url.includes('/referrals/me/codes')) {
        held++;
        await gate;
      }
      return inner(method, url, body, opts, meta);
    },
  });
  await s.settle();
  act(await one('textbox', FIELD), 'type', 'maya-new1');
  await s.settle();
  await until(() => (all('textbox', FIELD)[0]?.description ?? '').includes(strings['check.available']));
  act(await one('button', strings['create.action']), 'press');
  await s.settle();
  expect(held).toBe(1);

  // The person goes on typing while the create is out.
  act(await one('textbox', FIELD), 'setValue', 'next-one');
  await s.settle();
  expect((await one('textbox', FIELD)).value).toBe('next-one');

  open();
  await until(() => all('button', retire('maya-new1')).length > 0);
  // Positive control: the create answered and its code is listed.
  expect(all('button', retire('maya-new1')).length).toBe(1);
  await s.settle();
  expect((await one('textbox', FIELD)).value).toBe('next-one');
  expect(focusedNode(tree())?.role).toBe('textbox');
  expect(focusedNode(tree())?.name).toBe(FIELD);
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
}, 240_000);
