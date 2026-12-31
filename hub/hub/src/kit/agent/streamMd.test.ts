// Vitest: a reply that is still being written never shows a marker that changes its form a moment later, and what stands is not made
// again (streamMd.pure.ts). Every prefix of a real answer is drawn.
import { describe, expect, it } from 'vitest';
import { parseMd, plain, type MdBlock } from './md';
import { LIVE_NONE, closedLine, liveMd, type LiveMd } from './streamMd.pure';

const ANSWER = [
  '## What I changed', '', 'The **login page** now reads `config.ts` and *waits* for the [answer](https://example.com/docs) first.', '',
  '- one **bold** point', '- another `piece` of code', '', '| File | Lines |', '| --- | ---: |', '| a.ts | 12 |', '| b.ts | 40 |', '',
  '```ts', 'const a = 1;', '', 'const b = a * 2;', '```', '', '1. first', '2. second', '', 'Done.', '',
].join('\n');

const words = (b: MdBlock): string => b.k === 'p' || b.k === 'h' ? plain(b.c) : b.k === 'ul' || b.k === 'ol' ? b.items.map(plain).join('\n')
  : b.k === 'table' ? [b.head, ...b.rows].map((r) => r.map(plain).join(' ')).join('\n') : b.k === 'code' ? '' : b.k === 'quote' ? b.c.map(words).join('\n') : '';

describe('liveMd', () => {
  it('no prefix of an answer shows a raw marker, and a block never changes its kind', () => {
    let live: LiveMd = LIVE_NONE;
    let kinds: string[] = [];
    for (let n = 1; n <= ANSWER.length; n += 1) {
      const now = liveMd(ANSWER.slice(0, n), live);
      live = now.live;
      const shown = now.blocks.map(words).join('\n');
      expect(shown, JSON.stringify(ANSWER.slice(0, n).slice(-30))).not.toMatch(/\*|`|\||\]\(|https?:|^#|---/);
      const next = now.blocks.map((b) => b.k);
      expect(next.slice(0, kinds.length)).toEqual(kinds);
      kinds = next;
    }
    expect(liveMd(ANSWER, live).blocks).toEqual(parseMd(ANSWER));
  });
  it('what stands keeps its objects while the last paragraph grows', () => {
    const a = liveMd('One.\n\nTwo.\n\nThr', LIVE_NONE), b = liveMd('One.\n\nTwo.\n\nThree four', a.live);
    expect(b.blocks[0]).toBe(a.blocks[0]);
    expect(b.blocks[1]).toBe(a.blocks[1]);
    expect(b.blocks[2]).not.toBe(a.blocks[2]);
  });
  it('another text starts anew', () => {
    const a = liveMd('One.\n\nTwo', LIVE_NONE);
    expect(liveMd('Else.\n\nTwo', a.live).blocks).toEqual(parseMd('Else.\n\nTwo'));
  });
});

describe('closedLine', () => {
  it.each([
    ['a **bo', 'a **bo**'], ['a **bold*', 'a **bold**'], ['a **', 'a '], ['a *it', 'a *it*'], ['use `co', 'use `co`'], ['use `', 'use '],
    ['see [the docs](https://ex', 'see the docs'], ['see [the', 'see the'], ['2 * 3', '2 * 3'], ['snake_case_na', 'snake_case_na'], ['**a** b', '**a** b'], ['[1] note', '[1] note'],
  ])('%s', (from, to) => { expect(closedLine(from)).toBe(to); });
});
