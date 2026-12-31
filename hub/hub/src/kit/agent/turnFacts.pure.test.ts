// The files an older turn names in its result card: from its own steps, never guessed.
import { describe, expect, it } from 'vitest';
import type { StepView } from './source';
import { changedIn, checksOf } from './turnFacts.pure';

const step = (summary: string, more: object = {}) => ({ id: summary, verb: 'edit', state: 'ok', changes: true, summary, ...more }) as unknown as StepView;

it('a check that ended with a code other than 0 did not pass', () => {
  expect(checksOf([step('$ bun test', { ran: { known: true, exit: 1 } }), step('$ bun run lint', { ran: { known: true } })]).map((c) => c.ok)).toEqual([false, true]);
});

describe('changedIn', () => {
  it('names each changed file once, in its order', () => {
    expect(changedIn([step('/p/a.ts'), step('/p/b.ts'), step('/p/a.ts')]).map((x) => x.name)).toEqual(['a.ts', 'b.ts']);
  });
  it('two files of one name get their folder', () => {
    expect(changedIn([step('/p/api/index.ts'), step('/p/web/index.ts'), step('/p/b.ts')]).map((x) => x.name)).toEqual(['api/index.ts', 'web/index.ts', 'b.ts']);
  });
  it('a step that failed or changed nothing names no file', () => {
    expect(changedIn([step('/p/a.ts', { state: 'failed' }), step('$ bun test', { changes: undefined })])).toEqual([]);
  });
  it('none at all where a path was cut short', () => {
    expect(changedIn([step('/p/a.ts'), step('/p/very/long', { cut: true })])).toEqual([]);
  });
});
