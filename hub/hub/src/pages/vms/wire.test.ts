// Vitest: the VMs page's shared wire readers (wire.ts). An optional field reads absent as null and a present unreadable
// one as BAD; every read of the page fails an answer it cannot read with the same structured BAD_ANSWER error, so the
// images and snapshots reads map like the VM list and the VM's own read.
import { describe, expect, it } from 'vitest';
import { imagesTable } from './images';
import { snapshotsTable } from './snapshots';
import { BAD, BAD_ANSWER, count, flag, isBadAnswer, must, oneOf, opt, rec, text } from './wire';

const thrown = (f: () => unknown): unknown => {
  try { f(); } catch (e) { return e; }
  return undefined;
};

describe('the readers', () => {
  it('read exactly, never coerce', () => {
    expect(rec({ a: 1 })).toEqual({ a: 1 });
    expect([rec([]), rec(null), rec('x')]).toEqual([null, null, null]);
    expect([count(0), count(3), count(-1), count(1.5), count('3'), count(2 ** 53)]).toEqual([0, 3, null, null, null, null]);
    expect([text('ab'), text('abc', 2), text(1)]).toEqual(['ab', null, null]);
    expect([flag(true), flag('true')]).toEqual([true, null]);
    expect([oneOf('a', ['a', 'b'] as const), oneOf('c', ['a', 'b'] as const)]).toEqual(['a', null]);
  });

  it('an optional field: absent is null, valid is its value, present and unreadable is BAD', () => {
    expect(opt({}, 'n', count)).toBeNull();
    expect(opt({ n: undefined }, 'n', count)).toBeNull();
    expect(opt({ n: 4 }, 'n', count)).toBe(4);
    expect(opt({ n: 'four' }, 'n', count)).toBe(BAD);
    expect(opt({ n: null }, 'n', count)).toBe(BAD);
  });
});

describe('an answer a read cannot use', () => {
  it('must fails with the structured BAD_ANSWER error (core\'s shape: kind, status, code)', () => {
    const e = thrown(() => must(null));
    expect(e).toEqual({ kind: 'unavailable', status: 0, code: BAD_ANSWER });
    expect(isBadAnswer(e)).toBe(true);
    expect(must(0)).toBe(0);
  });

  it.each([
    ['images', () => imagesTable.reads!.images!.select!({ nope: true }, undefined)],
    ['downloads', () => imagesTable.reads!.downloads!.select!('nope', undefined)],
    ['catalogue', () => imagesTable.reads!.catalogue!.select!(42, undefined)],
    ['snapshots', () => snapshotsTable.reads!.snaps!.select!({ snapshots: 'nope' }, { name: 'web-1' })],
    ['snapshot VM', () => snapshotsTable.reads!.vm!.select!({ name: 7 }, { name: 'web-1' })],
  ])('the %s read fails a malformed answer with the same error as the VM reads', (_, read) => {
    const e = thrown(read);
    expect(e).not.toBeInstanceOf(Error);
    expect(e).toMatchObject({ kind: 'unavailable', code: BAD_ANSWER });
    expect(isBadAnswer(e)).toBe(true);
  });
});
