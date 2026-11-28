// programViewTitle.ts: the terminal program view finds its computer with core's collision-safe lookup, as the web view
// does (computers.ts findByHandle). A handle two listed computers share (one recreated under the same name, ids ending
// alike) names neither: no computer in the title, and the hand-off carries the Board, never "the program".
import { describe, expect, it } from 'vitest';
import { programViewTitle, viewTravels, type ListedComputer } from './programViewTitle';
import type { T } from './text';

const t = ((key: string, vars?: Record<string, unknown>) => `${key}:${JSON.stringify(vars ?? {})}`) as unknown as T;
const s = (key: 'term.view.title', vars: { name: string; computer: string }) => `${vars.name} on ${vars.computer}`;
const A = 'a'.repeat(20) + '00a1';
const B = 'b'.repeat(20) + '00a1';
const program = { handle: 'atlas.00a1', program: 'terminal', session: 1 } as never;
const name = t('tile.name' as never, { program: 'terminal', session: 1 } as never);

describe('the terminal program view title', () => {
  it('one listed computer has the handle: its name is in the title and the view travels', () => {
    const known: ListedComputer[] = [{ id: A, name: 'atlas' }, { id: 'c'.repeat(24), name: 'other' }];
    expect(programViewTitle(program, t, s, known)).toBe(`${name} on atlas`);
    expect(viewTravels(program, known)).toBe(true);
  });
  it('two listed computers share the handle: no computer is named and the hand-off carries the Board', () => {
    const known: ListedComputer[] = [{ id: A, name: 'atlas' }, { id: B, name: 'atlas' }];
    expect(programViewTitle(program, t, s, known)).toBe(name);
    expect(viewTravels(program, known)).toBe(false);
  });
  it('a row that is not a listed computer (no 24-hex id, no name) is never matched, and does not make a handle ambiguous', () => {
    const odd = [{ id: 'x.00a1', name: 'atlas' }, { id: A, name: '' }, null, { id: 7, name: 'atlas' }] as unknown as ListedComputer[];
    expect(viewTravels(program, odd)).toBe(false);
    expect(programViewTitle(program, t, s, [...odd, { id: A, name: 'atlas' }])).toBe(`${name} on atlas`);
  });
  it('no listed computer has the handle: the program alone', () => {
    expect(programViewTitle(program, t, s, [{ id: A, name: 'other' }])).toBe(name);
    expect(viewTravels(program, [])).toBe(false);
  });
});
