import { expect, it } from 'vitest';
import { pageFiles } from '../../scripts/page-chunks';

const chunk = (fileName: string, imports: string[] = [], css: string[] = []) => ({
  fileName, facadeModuleId: fileName, imports, isEntry: fileName === 'entry.js', viteMetadata: { importedCss: new Set(css) },
});
const chunks = [chunk('entry.js', ['base.js'], ['base.css']), chunk('base.js'), chunk('widget.js', ['shared.js', 'base.js']),
  chunk('shared.js', ['view.js'], ['shared.css', 'base.css']), chunk('view.js', [], ['view.css'])];

it('puts widgets and their dependencies after Home, once, without entry assets', () => {
  const result = pageFiles(chunks, new Map([['view.js', 'home']]), ['widget.js', 'widget.js'], '');
  expect(result.pages.home!.map((i) => result.files[i])).toEqual(['view.css', 'view.js', 'widget.js', 'shared.css', 'shared.js']);
});

it('names the missing widget', () => {
  expect(() => pageFiles(chunks, new Map([['view.js', 'home']]), ['absent.js'], '')).toThrow(/widget.*absent.js/i);
});
