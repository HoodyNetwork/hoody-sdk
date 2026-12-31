// The Bots of a realm are counted only as far as its computers answered.
import type { BotList } from '@core';
import { describe, expect, it } from 'vitest';
import { botsIn } from './bots';
import type { PickRow } from './logic';

const A = 'a'.repeat(24);
const B = 'b'.repeat(24);
const pc = (id: string): PickRow => ({ id, name: id, project: '', server: '', status: 'running', realms: [A] });
const list = (items: Record<string, unknown>[], o: Partial<BotList> = {}): BotList => ({ items, bots: [], suspended: 0, hasMore: false, counted: true, ...o });

describe('botsIn', () => {
  it('counts the Bots of this realm only, without those another program serves', () => {
    const lists = new Map([['one', list([{ id: 'x', realm: A }, { id: 'y', realm: B }, { id: 'z', realm: 'global' }, { id: 'w', realm: A, owned_elsewhere: true }])]]);
    expect(botsIn(A, [pc('one')], lists)).toEqual({ n: 1, least: false });
  });
  it('says "at least" while a computer did not answer or has more', () => {
    const lists = new Map([['one', list([{ id: 'x', realm: A }])]]);
    expect(botsIn(A, [pc('one'), pc('two')], lists)).toEqual({ n: 1, least: true });
    expect(botsIn(A, [pc('one')], new Map([['one', list([{ id: 'x', realm: A }], { hasMore: true })]]))).toEqual({ n: 1, least: true });
  });
  it('says none only when every computer answered', () => {
    expect(botsIn(A, [pc('one')], new Map([['one', list([])]]))).toEqual({ n: 0, least: false });
    expect(botsIn(A, [pc('one')], new Map())).toBeUndefined();
  });
});
