// The feed in the terminal (fixture state `feed`: notices as the platform words them). The same groups, fold and
// places to go as on the web. Above the feed stand only the chats that wait for the person: no cards.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | What waits comes first, then the ages; three token notices stand as one row with their count; each row names where it leads | 'groups and a fold' |
// | 2 | The open fold says how many it stands for; Show each one gives every notice its own row again, says so, and offers the way back | 'show each one' |
// | 3 | News from Hoody draws its list lines as written, and its own link is its action | 'news' |
// | 4 | At 80x24 the open notice covers the list, so Show each one closes it: the rows it made are what the person sees | 'show each one, one pane' |
// | 5 | At 80x24 a row keeps its level and tags whatever the length of its title: they start its sentence, which wraps | 'level at 80 columns' |
// | 6 | A notice for every account that the platform marked keeps its level, and files by its time: it is not under "Needs you", nor in that filter | 'marked news' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { frameShows } from '../../../scripts/term/wait-text';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { FEED, INCIDENT } from './fixtures';
import ns from './strings.en.json';
import ks from '../../kit/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const below = (n: SemNode): SemNode[] => n.children.flatMap((c) => [c, ...below(c)]);
const fill = (x: string, v: Record<string, string | number>) => x.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
const flat = (frame: string) => frame.replace(/\s+/g, ' ');
const fold = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();
/** The words are on screen: in one strip of the frame, or as the name of something drawn (a wrapped sentence). */
function shows(text: string): boolean {
  if (frameShows(s!.frame, text)) return true;
  const want = fold(text);
  return tree().flatMap((n) => [n, ...below(n)]).some((n) => fold(n.name).includes(want) || fold(n.description ?? '').includes(want));
}
const rowsWith = (text: string): SemNode[] => queryAllByRole(tree(), 'row').filter((r) => below(r).some((c) => c.name.includes(text)));
async function until(ok: () => boolean, tries = 50): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    await s!.settle();
    if (ok()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  await s!.settle();
  return ok();
}

test('groups and a fold', async () => {
  s = await renderPage({ page: 'notifications', fx: 'feed', cols: 120, rows: 40 });
  const frame = flat(await s.settle());
  const at = (text: string) => frame.indexOf(text);
  // The group headings with their counts: the same words also name the waiting chats above the list.
  const needs = `${ns['period.needs']} · 2`;
  const today = `${ns['period.today']} · 3`;
  expect(at(needs)).toBeGreaterThan(0);
  expect(at('Computer failed')).toBeGreaterThan(at(needs));
  expect(at('Notice about one of your servers')).toBeGreaterThan(at('Computer failed'));
  expect(at(today)).toBeGreaterThan(at('Notice about one of your servers'));
  expect(at('API token created')).toBeGreaterThan(at(today));
  expect(frame).toContain(fill(ns['fold.count'], { n: 3 }));
  expect(rowsWith('API token created')).toHaveLength(1);
  // The failed computer stands in a realm that is not shown: its row leads to the list over all realms, as on the web (feed.page.test.tsx).
  for (const lead of [ns['action.computers'],ns['action.notices'], ns['action.keys'], 'Release notes']) expect(frame).toContain(`[${lead}]`);
  // No cards in a terminal: the feed has the lines.
  expect(frame).not.toContain(ns['cards.where']);
  expect(frame).not.toContain(ns['cards.showNeeds']);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);

test('show each one', async () => {
  s = await renderPage({ page: 'notifications', fx: 'feed', path: `/notifications?sel=${FEED.token}`, cols: 200, rows: 50 });
  const more = fill(ns['fold.metaMore'], { n: 3 });
  expect(await until(() => shows(more))).toBe(true);
  expect(rowsWith('API token created')).toHaveLength(1);
  const b = queryAllByRole(tree(), 'button', { name: ns['fold.showAll'] }).filter((n) => !n.states.disabled)[0];
  expect(b).toBeDefined();
  act(b!, 'press');
  expect(await until(() => rowsWith('API token created').length === 3)).toBe(true);
  expect(shows(more)).toBe(false);
  // The press is answered where it was made, with the way back beside it.
  expect(shows(fill(ns['fold.metaEach'], { n: 3 }))).toBe(true);
  const back = queryAllByRole(tree(), 'button', { name: ns['fold.showOne'] }).filter((n) => !n.states.disabled)[0];
  expect(back).toBeDefined();
  act(back!, 'press');
  expect(await until(() => rowsWith('API token created').length === 1 && shows(more))).toBe(true);
  expect(s.failures).toEqual([]);
}, 240_000);

test('show each one, one pane', async () => {
  s = await renderPage({ page: 'notifications', fx: 'feed', path: `/notifications?sel=${FEED.token}`, cols: 80, rows: 24 });
  const more = fill(ns['fold.metaMore'], { n: 3 });
  expect(await until(() => shows(more))).toBe(true);
  // One pane: the open notice is all there is, no list beside it.
  expect(flat(s.frame)).not.toContain(ns['period.today']);
  const b = queryAllByRole(tree(), 'button', { name: ns['fold.showAll'] }).filter((n) => !n.states.disabled)[0];
  expect(b).toBeDefined();
  act(b!, 'press');
  // Back on the list, where each of the three has its row: the one in view no longer says it stands for three.
  expect(await until(() => flat(s!.frame).includes(ns['period.today']) && rowsWith('API token created').length > 0)).toBe(true);
  expect(flat(s.frame)).not.toContain(fill(ns['fold.count'], { n: 3 }));
  expect(queryAllByRole(tree(), 'button', { name: ns['fold.showAll'] })).toHaveLength(0);
  expect(shows(more)).toBe(false);
  expect(s.failures).toEqual([]);
}, 240_000);

test('level at 80 columns', async () => {
  s = await renderPage({ page: 'notifications', fx: 'many', cols: 80, rows: 24 });
  const title = 'Server cedar rental ends in 3 days';
  // The waiting chats stand above the list at this size: go to the row, as the arrow keys do, so that it is in view.
  expect(await until(() => rowsWith(title).length > 0)).toBe(true);
  act(rowsWith(title)[0]!, 'focus');
  expect(await until(() => flat(s!.frame).includes(title))).toBe(true);
  const lines = s.frame.split('\n');
  const at = lines.findIndex((l) => l.includes(title));
  expect(at).toBeGreaterThan(0);
  // Its level starts the sentence under the title, whole: nothing on the title's line can push it out of the frame.
  expect(lines[at + 1]).toContain(ns['sev.WARNING']);
  expect(lines[at + 1]!.indexOf(ns['sev.WARNING'])).toBeLessThan(lines[at + 1]!.indexOf('Your rental'));
  expect(s.failures).toEqual([]);
}, 240_000);

test('marked news', async () => {
  s = await renderPage({ page: 'notifications', fx: 'incident', cols: 80, rows: 24 });
  expect(await until(() => flat(s!.frame).includes('Network incident in Frankfurt'))).toBe(true);
  const frame = flat(s.frame);
  expect(frame).toContain(ns['sev.ERROR']);
  expect(frame).toContain(ns['kind.news']);
  // "Needs you" stands once, over the waiting chats. The notice is not among them: it is in the list, under its search.
  expect(frame.split(ns['period.needs'])).toHaveLength(2);
  expect(frame).not.toContain(`${ns['period.needs']} ·`);
  const list = frame.indexOf(`/ ${ks['search.label']}`);
  expect(list).toBeGreaterThan(frame.indexOf(ns['period.needs']));
  expect(frame.indexOf('Network incident in Frankfurt')).toBeGreaterThan(list);
  expect(rowsWith('Network incident in Frankfurt')[0]).toBeDefined();
  expect(INCIDENT).toBeTruthy();
  expect(s.failures).toEqual([]);
  s.close();
  // The filter for what needs a look does not hold it either.
  s = await renderPage({ page: 'notifications', fx: 'incident', path: '/notifications?look=1', cols: 80, rows: 24 });
  expect(await until(() => shows(ks['table.noMatch']))).toBe(true);
  expect(rowsWith('Network incident in Frankfurt')).toEqual([]);
  expect(s.failures).toEqual([]);
}, 240_000);

test('news', async () => {
  s = await renderPage({ page: 'notifications', fx: 'feed', path: `/notifications?sel=${FEED.news}`, cols: 120, rows: 40 });
  expect(await until(() => flat(s!.frame).includes('- The SDK for TypeScript and JavaScript.'))).toBe(true);
  const frame = flat(s.frame);
  expect(frame).toContain('- The hoody command for your terminal.');
  expect(frame).toContain('Release notes');
  expect(frame).toContain(ns['kind.news']);
  expect(s.failures).toEqual([]);
}, 240_000);
