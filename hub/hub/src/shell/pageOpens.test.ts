// Both shells say at the press that a page was called (core/newVersion.ts pageOpens): without it the versions of a hundred
// computers are read into the page change. What the word does is tested in core/versionsHeard.test.ts.
import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

it.each([['controller.ts', 'path'], ['../term/shell/TermShell.tsx', 'pagePath']])('%s says which page was called, when its address changes', (file, address) => {
  const src = fs.readFileSync(path.join(__dirname, file), 'utf8');
  const says = `useLayoutEffect(() => { if (calledBefore.current !== ${address}) { pageOpens(${address}, calledBefore.current); calledBefore.current = ${address}; } }, [${address}]);`;
  expect(src.includes(says)).toBe(true);
});
