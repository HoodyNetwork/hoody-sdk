// Vitest: as a log follows its end, only what moved in sight glides: never the card or the line that stand under a growing reply.
import { describe, expect, it } from 'vitest';
import { waysOf } from './glide';

const rows = (o: Record<string, number>) => Object.entries(o).reverse().map(([el, now]) => ({ el, now }));

describe('waysOf', () => {
  it('a reply grows by a line: the rows above and the reply come from a line lower, the card under it stays', () => {
    const was = new Map([['ask', 0], ['reply', 100], ['card', 200]]);
    expect(Object.fromEntries(waysOf(rows({ ask: 0, reply: 100, card: 226 }), was, 26))).toEqual({ ask: 26, reply: 26, card: 0 });
  });
  it('a new row at the end comes along with the others', () => {
    const was = new Map([['ask', 0], ['reply', 100]]);
    expect(Object.fromEntries(waysOf(rows({ ask: 0, reply: 100, next: 160 }), was, 60))).toEqual({ ask: 60, reply: 60, next: 60 });
  });
  it('a new row over the card is simply there; the card stays', () => {
    const was = new Map([['ask', 0], ['card', 100]]);
    expect(Object.fromEntries(waysOf(rows({ ask: 0, reply: 100, card: 150 }), was, 50))).toEqual({ ask: 50, reply: 0, card: 0 });
  });
  it('a new row over the line at the end, where a card just went, comes from the card\'s place; one far from it does not', () => {
    const was = new Map([['ask', 0], ['card', 100], ['line', 140]]);
    const now = rows({ ask: 0, said: 100, line: 108 });
    expect(Object.fromEntries(waysOf(now, was, -32, [100]))).toEqual({ ask: -32, said: -32, line: 0 });
    expect(Object.fromEntries(waysOf(now, was, -32, [300]))).toEqual({ ask: -32, said: 0, line: 0 });
  });
});
