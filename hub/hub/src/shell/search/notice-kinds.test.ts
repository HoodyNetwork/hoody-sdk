// Every kind of notice of "Get notified" is found by the Hub's search, by the sentence the page shows, and lands on that
// list. The kinds come from the page's own groups, not from the reader of the index: when the list moved into a component
// of its own, the reader no longer saw it and all of them were gone from the search.
import { DEEP } from 'virtual:hub-search-index';
import { expect, it } from 'vitest';
import { searchIndex } from '../../../scripts/search-index-gen';
import { GROUPS } from '../../pages/notifications/logic';
import strings from '../../pages/notifications/strings.en.json';
import { prepare, search } from './match';

const kinds = GROUPS.flatMap((g) => g.items);
const prepared = DEEP.map((e) => prepare({ ...e, body: e.words }));

it('there are 17 kinds of notice, each named once', () => {
  expect(new Set(kinds).size).toBe(17);
  expect(kinds).toHaveLength(17);
});

it.each(kinds)('the search finds the notice "%s" first, and opens its list', (kind) => {
  const label = strings[`h.item.${kind}`];
  expect(search(prepared, label)[0]).toMatchObject({ page: 'notifications', kind: 'setting', label, to: '/learn?section=kinds' });
});

it.each(kinds)('the search finds the notice "%s" by the short name the browser shows', (kind) => {
  const label = strings[`h.item.${kind}`];
  const found = search(prepared, strings[`h.name.${kind}`]);
  expect(found.filter((e) => e.page === 'notifications' && e.to === '/learn?section=kinds').map((e) => e.label)).toContain(label);
});

/** The labels the reader finds on a page whose only section draws one KindLines with these rows. */
const read = (rows: string) => {
  const files: Record<string, string> = {
    'pages/x/page.ts': "export default definePage({ id: 'x', path: '/x' });",
    'pages/x/strings.en.json': JSON.stringify({ 's.a': 'Alpha', 'r.a': 'One', 'r.b': 'Two' }),
    'pages/x/view.tsx': `import strings from './strings.en.json';\nconst t = useStrings(strings);\nconst kinds = { a: { label: t('r.a') }, b: { label: t('r.b') } };\n<SettingsPage sections={[{ id: 'a', title: t('s.a'), content: <KindLines label={name} ${rows} /> }]} />`,
  };
  return () => searchIndex(Object.keys(files).filter((f) => !f.endsWith('.json')), (f) => files[f], { hosts: { 'pages/x/view.tsx': '' }, tabHosts: {} })
    .filter((e) => e.kind === 'setting').map((e) => e.label);
};

it('the reader takes the rows of the list, and refuses a list it can not read', () => {
  expect(read('rows={ids.map((id) => ({ id, label: kinds[id].label, email: true }))}')()).toEqual(['One', 'Two']);
  expect(read('')).toThrow(/a KindLines without rows/);
  for (const label of ['name', 'kinds[id].label + suffix', 'kinds[id].label ?? name', 'kinds[id].label\n + suffix', 'kinds[id].label\n ?? name'])
    expect(read(`rows={ids.map((id) => ({ id, label: ${label}, email: true }))}`), label).toThrow(/KindLines rows need one label/);
  expect(read('rows={ids.map((id) => ({ id, email: true }))}')).toThrow(/KindLines rows need one label/);
});
