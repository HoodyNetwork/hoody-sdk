// Vitest: Change program / Change session keeps the picker's whole pick; only a session change keeps the tile's view
// (with its parameters), and only when the pick names none of its own.
import { describe, expect, it } from 'vitest';
import type { Tile } from '../model/boards';
import { changedPick } from './changePick';

const base = { project: 'p1', computer: 'c1', program: 'notes' as const, session: 1 };
const pageTile: Tile = { ...base, view: 'node', params: { userId: 'u'.repeat(24), nodeId: 'n'.repeat(24) } };
const whole: Tile = { ...base };
const otherPage: Tile = { ...base, view: 'node', params: { userId: 'u'.repeat(24), nodeId: 'm'.repeat(24) } };

describe('changedPick', () => {
  it('a Notes page tile changed to the whole Notes app opens the whole app', () => {
    expect(changedPick(pageTile, whole, 'program')).toEqual(whole);
    expect(changedPick(pageTile, whole, 'notes')).toEqual(whole);
  });
  it('a whole Notes tile changed to a page keeps the page and its parameters', () => {
    expect(changedPick({ ...whole, view: 'home' }, otherPage, 'program')).toEqual(otherPage);
    expect(changedPick(pageTile, otherPage, 'session')).toEqual(otherPage);
  });
  it('an extension pick keeps its own view and parameters', () => {
    const ext: Tile = { ...base, program: 'code', view: 'extension', params: { id: 'a.b' } };
    expect(changedPick({ ...base, program: 'code', view: 'files' }, ext, 'program')).toEqual(ext);
  });
  it('a session change keeps the tile\'s view with its parameters', () => {
    const s2: Tile = { ...base, session: 2 };
    expect(changedPick(pageTile, s2, 'session')).toEqual({ ...s2, view: 'node', params: pageTile.params });
  });
  it('a session change to another computer or program keeps the pick as is', () => {
    expect(changedPick(pageTile, { ...base, computer: 'c2', session: 2 }, 'session')).toEqual({ ...base, computer: 'c2', session: 2 });
    expect(changedPick(pageTile, { ...base, program: 'files', session: 2 }, 'session')).toEqual({ ...base, program: 'files', session: 2 });
  });
});
