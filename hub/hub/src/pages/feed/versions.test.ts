// A thing that was made again: which of its versions is shown, opened and offered.
import { describe, expect, it } from 'vitest';
import { currentOf, hasNewer, hasText, lyingFor, newestFor } from './versions';
import type { Made } from './types';

const made = (id: string, more: Partial<Made> = {}): Made => ({ id, title: id, kind: 'page', file: 'page.html', state: 'draft', version: 1, before: '', restsOn: [], open: [], stale: false, since: [], madeFor: '', why: '', seen: true, at: 1, putInPath: '', ...more });
const ids = (list: readonly Made[]): string[] => list.map((m) => m.id);

const first = made('first');
const second = made('second', { before: 'first', version: 2, at: 2 });
const third = made('third', { before: 'second', version: 3, at: 3 });

describe('the versions of a made thing', () => {
  it('shows only the newest', () => {
    expect(ids(currentOf([third, second, first, made('other')], hasText))).toEqual(['third', 'other']);
    expect(hasNewer(first, [first, second])).toBe(true);
    expect(hasNewer(second, [first, second])).toBe(false);
  });
  it('keeps showing the old one while the new one is written, or when it failed', () => {
    for (const state of ['writing', 'not_finished'] as const) expect(ids(currentOf([made('second', { before: 'first', state }), first], hasText))).toEqual(['first']);
  });
  it('finds the newest however often it was made again', () => {
    expect(newestFor('first', [first, second, third])?.id).toBe('third');
    expect(newestFor('second', [first, second, third])?.id).toBe('third');
    expect(newestFor('third', [first, second, third])).toBeUndefined();
  });
  it('ends when two name each other', () => {
    expect(newestFor('a', [made('a', { before: 'b' }), made('b', { before: 'a' })])?.id).toBe('b');
  });
  it('finds the version that lies in the folder under the same name', () => {
    const lies = made('first', { state: 'put_in', putInPath: '/shop/page.html' });
    expect(lyingFor(second, [second, lies], '/shop')).toEqual({ made: lies, is: 'older' });
    expect(lyingFor(third, [third, second, lies], '/shop/')).toEqual({ made: lies, is: 'older' });
    expect(lyingFor(lies, [second, lies], '/shop')).toBeUndefined();
  });
  it('says when the one in the folder is the newer one', () => {
    const lies = made('third', { ...third, state: 'put_in', putInPath: '/shop/page.html' });
    expect(lyingFor(first, [lies, second, first], '/shop')).toEqual({ made: lies, is: 'newer' });
  });
  it('finds none in another folder than the one it would go to, and no other thing with that name', () => {
    expect(lyingFor(second, [second, made('first', { state: 'put_in', putInPath: '/old/page.html' })], '/shop')).toBeUndefined();
    expect(lyingFor(second, [second, first, made('other', { state: 'put_in', putInPath: '/shop/page.html' })], '/shop')).toBeUndefined();
  });
});
