// Vitest: a block that says the same stays the same object; what changed is a new one; a block drawn with the same things is left alone.
import { describe, expect, it } from 'vitest';
import { alike, sameBlocks, sameDrawn } from './sameBlocks';
import type { ConvBlock } from './source';

const reply = (key: string, text: string, o: object = {}): ConvBlock => ({ k: 'reply', key, text, streaming: false, final: true, cost: null, at: 2, ...o });

describe('sameBlocks', () => {
  it('keeps the object of what is told again, and only of that', () => {
    const one = sameBlocks(new Map(), [[reply('a', 'One')], [reply('b', 'Two', { files: [{ path: '/x' }] })]]);
    const two = sameBlocks(one.kept, [[reply('a', 'One')], [reply('b', 'Two', { files: [{ path: '/y' }] })]]);
    expect(two.turns[0]![0]).toBe(one.turns[0]![0]);
    expect(two.turns[1]![0]).not.toBe(one.turns[1]![0]);
  });
  it('a reply whose turn number is taken away stays the same object; the numbers come beside the blocks', () => {
    const one = sameBlocks(new Map(), [[reply('a', 'One', { turn: 3 })]]);
    const two = sameBlocks(one.kept, [[reply('a', 'One')]]);
    expect(one.numbers).toEqual({ a: 3 });
    expect(two.numbers).toEqual({});
    expect(two.turns[0]![0]).toBe(one.turns[0]![0]);
  });
  it('a field that went makes another block, and two functions are the same only when they are one', () => {
    expect(alike(reply('a', 'One', { turn: 3 }), reply('a', 'One'))).toBe(false);
    expect(alike({ f: () => 1 }, { f: () => 1 })).toBe(false);
    expect(alike({ at: undefined }, { other: undefined })).toBe(false);
  });
});

describe('sameDrawn', () => {
  const b = reply('a', 'One');
  it('new lists of the same objects are the same; another block or a line that asks its source is not', () => {
    const step = {};
    expect(sameDrawn({ b, made: [step] }, { b, made: [step] })).toBe(true);
    expect(sameDrawn({ b, made: [step] }, { b, made: [{}] })).toBe(false);
    expect(sameDrawn({ b }, { b: reply('a', 'One') })).toBe(false);
    const line: ConvBlock = { k: 'line', key: 'l', text: 'Stopped', tone: 'muted' };
    expect(sameDrawn({ b: line }, { b: line })).toBe(false);
  });
});
