// page-styles.ts: the served Hub's order of its style files, and the one-file Hub put into that order. Two rules of the same
// weight on one element are decided by their order: with another one a Bot's tile took the menu's rule for links.
import { expect, test } from 'bun:test';
import type { OutputBundle } from 'rolldown';
import { inServedOrder, pageStyles, servedStyleOrder } from './page-styles';

const name = (id: string): string => id.replace(/^\/hub\//, '').split('?')[0]!;
const chunk = (modules: string[], css: string[]) => ({ type: 'chunk', modules: Object.fromEntries(modules.map((m) => [m, {}])), viteMetadata: { importedCss: new Set(css) } });
const bundle = {
  'assets/menu.js': chunk(['/hub/src/pages/ai/menu.tsx', '/hub/src/pages/ai/menu/Team.module.css', '/hub/src/pages/ai/menu/Chats.module.css'], ['assets/menu-1.css']),
  'assets/files.js': chunk(['/hub/src/pages/files/view.module.css'], ['assets/files-1.css']),
  'assets/boot-1.js': chunk(['/hub/src/kit/tokens.css', '/hub/src/shell/AreasMenu.module.css', '/hub/src/shell/AreasMenu.tsx'], ['assets/boot-1.css']),
} as unknown as OutputBundle;
const ORDER = ['src/kit/tokens.css', 'src/shell/AreasMenu.module.css', 'src/pages/files/view.module.css', 'src/pages/ai/menu/Team.module.css', 'src/pages/ai/menu/Chats.module.css'];

test("the start's styles come first, then the pages' sheets as they are joined, each file in its sheet's order", () => {
  expect(servedStyleOrder(bundle, ['assets/files-1.css', 'assets/menu-1.css'], name)).toEqual(ORDER);
});

test("the one file's styles take the served order, whatever order its modules run in", () => {
  const ran = ['/hub/src/pages/ai/menu/Team.module.css', '/hub/src/pages/ai/menu.tsx', '/hub/src/shell/AreasMenu.module.css', '/hub/src/standalone/Card.module.css', '/hub/src/kit/tokens.css'];
  const { ids, unknown } = inServedOrder(ran, ORDER, name);
  expect(unknown).toEqual([]);
  expect(ids.filter((id) => id.endsWith('.css')).map(name)).toEqual(['src/kit/tokens.css', 'src/shell/AreasMenu.module.css', 'src/pages/ai/menu/Team.module.css', 'src/standalone/Card.module.css']);
  expect([...ids].sort()).toEqual([...ran].sort());
});

test('a style the served Hub does not have is named, unless it is the one file’s own', () => {
  expect(inServedOrder(['/hub/src/kit/New.module.css', '/hub/src/standalone/Card.module.css', '/hub/src/kit/New.tsx'], ORDER, name).unknown).toEqual(['src/kit/New.module.css']);
});

test('other hashes in the file names give the same order', () => {
  const parts = ['one', 'two', 'three', 'four'];
  const built = (hash: (part: string) => string): string[] => {
    const js = (part: string) => `assets/view-${hash(part)}.js`, css = (part: string) => `assets/view-${hash(part)}.css`;
    const made = parts.map((part) => [js(part), { ...chunk([`/hub/src/pages/${part}/view.module.css`], [css(part), 'assets/shared-0.css']), imports: [], dynamicImports: [] }] as const);
    const sheets = parts.map((part) => [css(part), { type: 'asset', fileName: css(part), source: `/* ${part} */` }] as const);
    sheets.push(['assets/shared-0.css', { type: 'asset', fileName: 'assets/shared-0.css', source: '/* shared by four */' }]);
    const start = { ...chunk(['/hub/src/app/boot.tsx'], []), imports: [], dynamicImports: parts.map(js) };
    const all = Object.fromEntries(([['assets/boot-0.js', start], ...made, ...sheets] as const).slice().sort(([a], [b]) => (a < b ? -1 : 1)));
    for (const [file, out] of Object.entries(all)) Object.assign(out, { fileName: file });
    return [...pageStyles(all as unknown as OutputBundle, { home: [0] }, [css('one').slice('assets/'.length)]).values()];
  };
  const first = built((part) => `aaaa${parts.indexOf(part)}`), other = built((part) => `aaaa${9 - parts.indexOf(part)}`);
  expect(first).toHaveLength(5);
  expect(other).toEqual(first);
});
