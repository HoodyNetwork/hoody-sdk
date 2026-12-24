// Vitest: Home's card footprints. The fixture seam reads ?fxfp= and nothing else; each sized card gets exactly the
// footprint the theme asked for (never a wider one), the install offer and unsized cards get none, and nothing is
// reordered (rows are closed by the kit's row fill, which widens only the grid span).
import { describe, expect, it } from 'vitest';
import { cardFootprints, parseFootprintParam } from './footprints';

describe('parseFootprintParam (fixture seam)', () => {
  it('nothing, or anything unreadable: no footprints', () => {
    for (const v of [null, '', 'huge', 'home:realms=huge', 'home:realms', '=s']) expect(parseFootprintParam(v), String(v)).toBeUndefined();
  });
  it('one class for every card, or one per key (keys hold a colon)', () => {
    expect(parseFootprintParam('m')!('anything')).toBe('m');
    const f = parseFootprintParam('computers:your-computer=xs,home:realms=s')!;
    expect([f('computers:your-computer'), f('home:realms'), f('mail:summary')]).toEqual(['xs', 's', undefined]);
  });
});

describe('cardFootprints', () => {
  type Item = { key: string } | 'install';
  const items: Item[] = ['install', { key: 'a:x' }, { key: 'b:y' }, { key: 'c:z' }];
  const keyOf = (i: Item) => (i === 'install' ? i : i.key);
  it('the install offer is never sized; every sized card gets its footprint back', () => {
    const fp = cardFootprints(items, keyOf, () => 'm', (i) => i === 'install');
    expect(fp.has('install')).toBe(false);
    expect([...fp.entries()]).toEqual([['a:x', 'm'], ['b:y', 'm'], ['c:z', 'm']]);
  });
  it('a theme sizing one card: only that card, at the size asked (an m left alone on its row stays an m)', () => {
    const fp = cardFootprints(items, keyOf, (k) => (k === 'b:y' ? 'm' : undefined), (i) => i === 'install');
    expect([...fp.entries()]).toEqual([['b:y', 'm']]);
  });
  it('every class is kept as asked, in the cards\' own order', () => {
    const asked: Record<string, 'xs' | 's' | 'm' | 'l' | 'xl' | 'full'> = { 'a:x': 'xs', 'b:y': 'full', 'c:z': 's' };
    const fp = cardFootprints(items, keyOf, (k) => asked[k]);
    expect([...fp.entries()]).toEqual([['a:x', 'xs'], ['b:y', 'full'], ['c:z', 's']]);
  });
});
