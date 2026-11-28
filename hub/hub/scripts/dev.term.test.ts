// scripts/dev.ts pagePathOf: the page's route is read from its own directory (lib.ts pageDir) from any working
// directory (was: hub/src/pages/… relative to the caller, which failed from hub/ after the server had started).
import { afterEach, expect, test } from 'bun:test';
import path from 'node:path';
import { pagePathOf } from './dev';

const here = process.cwd();
afterEach(() => process.chdir(here));

test('the page route is found from the package root and from hub/', () => {
  const hub = path.resolve(import.meta.dir, '..');
  for (const dir of [path.dirname(hub), hub, path.join(hub, 'scripts')]) {
    process.chdir(dir);
    expect(pagePathOf('keys'), dir).toMatch(/^\/keys/);
  }
});

test('a page with no manifest throws before any server could start', () => {
  expect(() => pagePathOf('no-such-page-x')).toThrow();
});
