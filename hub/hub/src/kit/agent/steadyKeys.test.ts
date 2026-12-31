// Vitest: the saved copy of a finished turn takes over the live turn's elements (steadyKeys.ts); every other turn keeps its own.
import { describe, expect, it } from 'vitest';
import { nextLength } from './pace';
import { steadyTurns } from './steadyKeys';
import type { ConvBlock } from './source';

const user = (key: string, text: string, at = 0): ConvBlock => ({ k: 'user', key, text, at });
const reply = (key: string, text: string, at: number | null = null): ConvBlock => ({ k: 'reply', key, text, streaming: false, final: true, cost: null, at });
const steps = (key: string): ConvBlock => ({ k: 'steps', key, label: '1 step', state: 'ok', rows: [] });
const drawsOf = (x: ReturnType<typeof steadyTurns>) => x.turns.map((n) => [n.draw, ...n.keys]);

describe('steadyTurns', () => {
  it('the saved copy keeps the live turn\'s elements and the times the page knew', () => {
    const live = steadyTurns([], [[user('uu1', 'Hello', 5), steps('t0'), reply('r0', 'Hi', 9)]]);
    const saved = steadyTurns(live.drawn, [[user('saved-u1', 'Hello'), steps('saved-t1'), reply('saved-r1', 'Hi')]]);
    expect(drawsOf(saved)).toEqual(drawsOf(live));
    expect(saved.turns[0]?.blocks.map((b) => ('at' in b ? b.at : undefined))).toEqual([5, undefined, 9]);
    // And again on the next reading, by its own new names.
    expect(drawsOf(steadyTurns(saved.drawn, [[user('saved-u1', 'Hello'), steps('saved-t1'), reply('saved-r1', 'Hi')]]))).toEqual(drawsOf(live));
  });
  it('the same words asked twice: the turn that stays keeps its element, the other goes to the newest copy', () => {
    const was = steadyTurns([], [[user('saved-u1', 'Again'), reply('saved-r1', 'one')], [user('uu1', 'Again'), reply('r0', 'two')]]);
    const now = steadyTurns(was.drawn, [[user('saved-u1', 'Again'), reply('saved-r1', 'one')], [user('saved-u2', 'Again'), reply('saved-r2', 'two')]]);
    expect(drawsOf(now)).toEqual(drawsOf(was));
  });
  it('a new message beside a turn that stays is a new element, and no name is given twice', () => {
    const was = steadyTurns([], [[user('uu1', 'Hello')]]);
    const now = steadyTurns(was.drawn, [[user('saved-u1', 'Hello')], [user('uu1', 'Hello')]]);
    const all = now.turns.map((x) => x.draw);
    expect(new Set(all).size).toBe(2);
    expect(all[1]).toBe('uu1');
  });
  it('a reply that gets another name as it ends keeps its element; the words of the next one do not take it', () => {
    const said = (key: string, text: string): ConvBlock => ({ k: 'reply', key, text, streaming: true, final: false, cost: null, at: null });
    const was = steadyTurns([], [[user('a', 'One'), said('r0:1', 'I made a')]]);
    expect(drawsOf(steadyTurns(was.drawn, [[user('a', 'One'), said('end:1', 'I made a page.')]]))).toEqual([['a', 'a', 'r0:1']]);
    expect(drawsOf(steadyTurns(was.drawn, [[user('a', 'One'), said('end:1', 'Another answer')]]))).toEqual([['a', 'a', 'end:1']]);
  });
  it('another chat\'s turns take nothing over', () => {
    const was = steadyTurns([], [[user('a', 'One')]]);
    expect(drawsOf(steadyTurns(was.drawn, [[user('b', 'Two')]]))).toEqual([['b', 'b']]);
  });
});

describe('nextLength', () => {
  const text = 'The quick brown fox jumps over the lazy dog and runs on';
  it('ends on a whole word and never goes back', () => {
    let n = 0;
    while (n < text.length) {
      const to = nextLength(text, n, 32, false);
      expect(to).toBeGreaterThan(n);
      if (to < text.length) expect(text[to]).toBe(' ');
      n = to;
    }
  });
  it('a long rest of a finished text is drawn within a few steps', () => {
    const long = 'word '.repeat(2000);
    let n = 0, count = 0;
    while (n < long.length) { n = nextLength(long, n, 32, true); count += 1; }
    expect(count * 32).toBeLessThan(1600);
  });
  it('never splits one character', () => {
    const faces = '\u{1F600}'.repeat(60);
    expect(nextLength(faces, 0, 32, false) % 2).toBe(0);
  });
});
