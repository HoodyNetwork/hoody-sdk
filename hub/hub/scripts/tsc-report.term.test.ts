// hub:check's tsc verdict (tsc-report.ts): only an exit fully explained by other pages' diagnostics passes.
import { expect, test } from 'bun:test';
import { reportTsc } from './tsc-report';

const quiet = (): void => undefined;
const other = 'hub/src/pages/keys/view.tsx(3,1): error TS2322: Type x.';
const mine = 'hub/src/pages/notes/view.tsx(3,1): error TS2322: Type x.';

test('a clean run passes', () => {
  expect(reportTsc(0, '', 'notes', quiet)).toBe(0);
});

test('a signal or crash fails whatever it printed', () => {
  expect(reportTsc(128, '', 'notes', quiet)).toBe(128);
  expect(reportTsc(128, '', undefined, quiet)).toBe(128);
  expect(reportTsc(134, other, 'notes', quiet)).toBe(134);
});

test('a non-zero exit with no diagnostic fails', () => {
  expect(reportTsc(1, '', 'notes', quiet)).toBe(1);
  expect(reportTsc(2, '\n\n', undefined, quiet)).toBe(1);
});

test('only another page\'s errors do not block a page run; the page\'s own and unplaced output do', () => {
  expect(reportTsc(2, other, 'notes', quiet)).toBe(0);
  expect(reportTsc(2, `${other}\n${mine}`, 'notes', quiet)).toBe(1);
  expect(reportTsc(2, other, undefined, quiet)).toBe(1);
  expect(reportTsc(1, `${other}\nerror TS5083: Cannot read file.`, 'notes', quiet)).toBe(1);
});
