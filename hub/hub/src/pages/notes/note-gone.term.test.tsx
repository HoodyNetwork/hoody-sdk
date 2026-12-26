// A link to a note that is not there any more, in the terminal: Notes' own "not found" for it brings the sentence and the way
// back to the list, in place of a hand-off to a page that stays empty.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, queryAllByText, semanticsOf, type SemNode } from '../../term/prim/semantics';
import notesTerm from './parts/notesTerm.strings.en.json';
import strings from './strings.en.json';

const ATLAS = 'c0a7150000000000000000a1';
const NOTE = '0a1b2c3d4e5f6a7b8c9d0e1fff'; // in no list

let s: PageSession | null = null;
let restore: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; restore?.(); restore = null; });

const tree = (): SemNode[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const said = (text: string): number => queryAllByText(tree(), text).length;

/** The page's fixture Api, whose one-note read answers "not found". */
async function noteIsGone(): Promise<void> {
  await import('./fixtures');
  const { fixtureApi } = await import('./fixtureApi');
  const { installFixtureApi } = await import('./fixtureApiSeam');
  installFixtureApi(() => ({
    ...fixtureApi(),
    present: async () => ({ ok: false, err: { kind: 'not_found', status: 404, code: 'not_found', data: { code: 'not_found', message: 'Node not found.' } } }),
  }));
  restore = () => installFixtureApi(fixtureApi);
}

test('says the note is gone and leads back to the list', async () => {
  s = await renderPage({ page: 'notes', path: `/notes?sel=${ATLAS}~${NOTE}`, cols: 120, rows: 40, afterBoot: noteIsGone });
  await s.settle();
  expect(said(strings['note.goneTitle'])).toBe(1);
  expect(said(strings['note.goneBody'])).toBe(1);
  expect(said(notesTerm['term.note.reason'])).toBe(0);
  const back = queryAllByRole(tree(), 'button', { name: strings['note.back'] });
  expect(back).toHaveLength(1);
  act(back[0]!, 'press');
  await s.settle();
  expect(said(strings['note.goneTitle'])).toBe(0);
  expect(await s.settle()).toContain('Weekly plan');
  expect(s.failures).toEqual([]);
  expect(s.trapsAt).toEqual([]);
}, 180_000);
