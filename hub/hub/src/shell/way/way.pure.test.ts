import { describe, expect, it } from 'vitest';
import { around, lastLeft, leftAt, listsAll, move, openIn, parseTrail, saysAll, type Spot, type Trail } from './way.pure';

const spot = (i: number, path: string, search: Record<string, string> = {}, more: Partial<Spot> = {}): Spot => ({
  i, key: `k${i}`, path, to: `/${path}`, open: openIn(search), realm: 'r', computer: 'c', name: search.sel ?? path, sign: { kind: 'sign', sign: 'home' }, at: i, ...more,
});
const walk = (...s: Spot[]): Trail => s.reduce<Trail | null>((t, x) => move(t, x), null)!;
const names = (t: Trail) => around(t).back.map((p) => p.name);

describe('the way back', () => {
  it('counts jumps, not clicks: a tab, a filter and a window stay the same place', () => {
    const t = walk(spot(0, 'home'), spot(1, 'mail'), spot(2, 'mail', { tab: 'sent' }), spot(3, 'mail', { sel: 'a' }), spot(4, 'files'));
    expect(names(t)).toEqual(['a', 'home']);
    expect(around(t).back[0]!.stood).toBe(3);
  });
  it('finds the list an arrow back returns to: the nearest one with that address, in the same realm and on the same computer', () => {
    const t = walk(spot(0, 'vault'), spot(1, 'apps'), spot(2, 'apps', { sel: 'a' }, { to: '/apps?sel=a', whole: true }));
    expect(leftAt(t, { to: '/apps', realm: 'r', computer: 'c' })?.from).toBe(1);
    expect(leftAt(t, { to: '/apps', realm: 'r2', computer: 'c' })).toBeUndefined();
    expect(leftAt(t, { to: '/apps', realm: 'r', computer: 'c2' })).toBeUndefined();
    expect(leftAt(t, { to: '/files', realm: 'r', computer: 'c' })).toBeUndefined();
    // A computer's own page makes it the chosen one: the list of all computers is still the one that was left.
    const all = walk(spot(0, 'computers', {}, { lists: true }), spot(1, 'computers', { sel: 'm' }, { to: '/computers?sel=m', whole: true, computer: 'm' }));
    expect(leftAt(all, { to: '/computers', realm: 'r', computer: 'm' })?.from).toBe(0);
  });
  it('counts another thing on the same page', () => {
    expect(names(walk(spot(0, 'bots', { sel: 'a' }), spot(1, 'bots', { sel: 'b' })))).toEqual(['a']);
  });
  it('steps to a known entry and offers the way forward; a new jump drops it', () => {
    const t = move(walk(spot(0, 'home'), spot(1, 'mail'), spot(2, 'files')), spot(1, 'mail'));
    expect(names(t)).toEqual(['home']);
    expect(around(t).ahead.map((p) => p.name)).toEqual(['files']);
    const on = move(t, { ...spot(2, 'notes'), key: 'new' });
    expect(names(on)).toEqual(['mail', 'home']);
    expect(around(on).ahead).toEqual([]);
  });
  it('makes a change of computer on the page a place of its own, in one step or two', () => {
    const before = walk(spot(0, 'programs'));
    const once = move(before, spot(1, 'programs', {}, { computer: 'd' }), { split: true });
    const twice = move(move(before, spot(1, 'programs'), { split: true }), spot(1, 'programs', {}, { computer: 'd' }), { split: true });
    for (const t of [once, twice]) expect(around(t).back.map((p) => p.computer)).toEqual(['c']);
  });
  it('goes back and forth between the last two places', () => {
    const t = walk(spot(0, 'home'), spot(1, 'mail'), spot(2, 'files'));
    expect(lastLeft(t)?.name).toBe('mail');
    const back = move(t, { ...spot(1, 'mail'), at: 3 });
    expect(lastLeft(back)?.name).toBe('files');
    expect(lastLeft(move(back, { ...spot(2, 'files'), at: 4 }))?.name).toBe('mail');
    expect(lastLeft(walk(spot(0, 'home')))).toBeUndefined();
  });
  it('says "All computers" of a list one comes back to, and names only the computer picked on it', () => {
    const list = (i: number, computer = 'c') => spot(i, 'browsers', {}, { computer, lists: true });
    const once = move(walk(list(0)), list(1, 'd'), { split: true });
    const twice = move(move(walk(list(0)), list(1), { split: true }), list(1, 'd'), { split: true });
    for (const t of [once, twice]) {
      expect(saysAll(around(t).here!)).toBe(false);
      expect(around(t).back.map(saysAll)).toEqual([true]);
      const on = move(t, list(2, 'e'), { split: true });
      expect(around(on).back.map(saysAll)).toEqual([false, true]);
      expect(saysAll(around(move(on, list(0, 'e'))).here!)).toBe(true);
    }
    expect([listsAll('browsers', {}), listsAll('browsers', { sel: 'x' }), listsAll('notes', {}), listsAll('notes', { all: '1' }), listsAll('files', {})]).toEqual([true, false, false, true, false]);
  });
  it('keeps the realm and computer of a place while they are being brought back', () => {
    const t = move(move(walk(spot(0, 'home'), spot(1, 'mail', {}, { computer: 'd' })), spot(0, 'home', {}, { computer: 'd' })), spot(0, 'home', {}, { computer: 'd' }), { owed: true });
    expect(around(t).here?.computer).toBe('c');
  });
  it('passes what is gone', () => {
    const t = walk(spot(0, 'home'), spot(1, 'mail'), spot(2, 'files'));
    expect(names({ ...t, list: t.list.map((p) => (p.name === 'mail' ? { ...p, gone: true } : p)) })).toEqual(['home']);
  });
  it('takes a kept trail only for the same account and the same browser entry', () => {
    const t = walk(spot(0, 'home'), spot(1, 'mail'));
    const raw = JSON.stringify({ mark: 'me', trail: t });
    expect(parseTrail(raw, 'me', 1, 'k1')).toEqual(t);
    expect(parseTrail(raw, 'you', 1, 'k1')).toBeNull();
    expect(parseTrail(raw, 'me', 0, 'other')).toBeNull();
    expect(parseTrail('{', 'me', 1, 'k1')).toBeNull();
  });
});
