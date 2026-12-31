// Every word for the looks, in all twelve languages: it never finds System first, and the looks stand right after light,
// dark and system. A part of such a word leaves the looks last.
import { describe, expect, it } from 'vitest';
import { asksForLooks, withLooks } from './looks';
import { prepare, search, words } from './match';

interface Row {
  id: string;
  kind: 'command' | 'faq' | 'page';
  label: string;
  keywords: string;
  body?: string;
}
type Table = Record<string, string>;
const NAV = import.meta.glob<Table>('../navigation/strings.*.json', { eager: true, import: 'default' });
const SHELL = import.meta.glob<Table>('../strings.*.json', { eager: true, import: 'default' });
const TABLE = Object.entries(NAV).map(([file, n]) => {
  const lang = /strings\.(.+)\.json$/.exec(file)![1]!;
  return { lang, n, t: { ...SHELL['../strings.en.json'], ...SHELL[`../strings.${lang}.json`] } as Table };
});

const LOOKS = ['hoody', 'console', 'paper'];
function ask(typed: string, { n, t }: { n: Table; t: Table }, more: Row[] = []): string[] {
  const modes = [
    { id: 'mode:light', kind: 'command', label: t['theme.light']!, keywords: n.lightSearch! },
    { id: 'mode:dark', kind: 'command', label: t['theme.dark']!, keywords: n.darkSearch! },
    { id: 'mode:system', kind: 'command', label: t['theme.system']!, keywords: '', body: n.systemSearch! },
  ] satisfies Row[];
  const looks = LOOKS.map((look): Row => ({ id: `look:${look}`, kind: 'command', label: n.styleNamed!.replace('{{name}}', t[`look.${look}`]!), keywords: n.styleSearch! }));
  const rows = search<Row>([...more, ...modes].map(prepare), typed);
  return withLooks(rows, search<Row>(looks.map(prepare), typed), typed, n.styleSearch!, (r) => r.id.startsWith('mode:')).map((r) => r.id);
}

describe('the looks in the search', () => {
  it('reads twelve languages', () => expect(TABLE).toHaveLength(12));

  it.each(TABLE)('$lang: the Hub’s own word for the style is one of them', ({ n, t }) => expect(asksForLooks(t['account.style']!, n.styleSearch!)).toBe(true));

  it.each(TABLE)('$lang: each word for the looks brings them, never System first', (table) => {
    for (const word of new Set(words(table.n.styleSearch!))) {
      // A help text that holds the word, and one a typo away from it.
      const got = ask(word, table, [
        { id: 'help', kind: 'faq', label: 'Help', keywords: '', body: word },
        { id: 'near', kind: 'faq', label: `${word.slice(0, -1)}x`, keywords: '' },
      ]);
      expect(got[0], word).not.toBe('mode:system');
      const ours = got.filter((k) => /^(mode|look):/.test(k));
      expect(got.slice(0, ours.length), word).toEqual(ours);
      expect(ours.slice(-3).sort(), word).toEqual(LOOKS.map((look) => `look:${look}`).sort());
    }
  });

  it.each(TABLE)('$lang: the word for a theme lists light, dark, system, then the looks', (table) => {
    const word = words(table.n.systemSearch!).find((w) => words(table.n.styleSearch!).includes(w))!;
    const got = ask(word, table);
    expect(got.slice(0, 3)).toEqual(['mode:light', 'mode:dark', 'mode:system']);
    expect(got.slice(3).sort()).toEqual(['look:console', 'look:hoody', 'look:paper']);
  });

  it('what carries the word in its name goes first; a part of the word leaves the looks last', () => {
    const table = TABLE.find((x) => x.lang === 'en')!;
    const more: Row[] = [
      { id: 'computer', kind: 'command', label: 'style lab', keywords: '' },
      { id: 'page', kind: 'page', label: 'Stylesheets', keywords: '' },
      { id: 'help', kind: 'faq', label: 'Help', keywords: '', body: 'style' },
    ];
    expect(ask('style', table, more)).toEqual(['computer', 'page', 'look:hoody', 'look:console', 'look:paper', 'help']);
    expect(ask('styl', table, more)).toEqual(['page', 'computer', 'help', 'look:hoody', 'look:console', 'look:paper']);
    expect(asksForLooks('', 'theme')).toBe(false);
  });
});
