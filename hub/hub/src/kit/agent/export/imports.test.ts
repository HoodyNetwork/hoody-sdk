import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps every project import inside the export folder', () => {
  const folder = import.meta.dirname;
  for (const file of readdirSync(folder).filter(name => name.endsWith('.ts'))) {
    const source = readFileSync(`${folder}/${file}`, 'utf8');
    for (const [, path] of source.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      if (file.endsWith('.test.ts') && (path === 'vitest' || path === 'node:fs')) continue;
      expect(path, file).toMatch(/^\.\/[^/]+\.(?:js|json)$/);
    }
  }
});
