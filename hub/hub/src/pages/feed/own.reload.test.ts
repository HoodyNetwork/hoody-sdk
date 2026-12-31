/* eslint-disable no-restricted-globals -- these tests look at what a reload of the tab would find; the page reaches storage only through core */
// Vitest: the answer written in a card of the Feed over a reload of the tab (forgetTyped empties the memory, as a reload does).
import { bump } from '@core/ctx';
import { boot } from '@core/test/env';
import { beforeEach, describe, expect, it } from 'vitest';
import { forgetTyped, keepTyped, openTyped, sentTyped, typedFor } from './own';

beforeEach(() => { sessionStorage.clear(); boot(); forgetTyped(); });

describe('an answer in a card', () => {
  it('is found again after a reload, until it was sent', () => {
    keepTyped('c1', 'Blue, please');
    forgetTyped();
    expect(typedFor('c1')).toBe('Blue, please');
    sentTyped('c1');
    forgetTyped();
    expect(typedFor('c1')).toBeNull();
  });

  it('a field that was only opened is no field after a reload', () => {
    keepTyped('c1', '');
    expect(typedFor('c1')).toBe('');
    forgetTyped();
    expect(typedFor('c1')).toBeNull();
  });

  it('the first questions of a Feed and words about one result are not kept', () => {
    keepTyped('begin/x/1', 'A site about maps');
    keepTyped('c2', 'plain');
    openTyped('c2', 3);
    keepTyped('c2', 'about the third', 3);
    expect(sessionStorage).toHaveLength(0);
    forgetTyped();
    expect(typedFor('begin/x/1')).toBeNull();
    expect(typedFor('c2')).toBeNull();
  });

  it('goes with the account', () => {
    keepTyped('c1', 'Blue, please');
    bump('logout');
    forgetTyped();
    expect(typedFor('c1')).toBeNull();
  });
});
