// The line of computers: the one in use first, many failed ones as one piece, and a computer that gives no answer never looks well.
import { describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@app/testing';
import type { YardPlace } from '../parts/useYard';
import { ComputersRow } from './ComputersRow';

const place = (id: string, displayState: string, state: YardPlace['state'] = displayState === 'running' ? 'ok' : 'off'): YardPlace => ({
  computer: { id, name: id, handle: `${id}.00a1`, state: displayState, displayState, running: displayState === 'running' } as YardPlace['computer'],
  state,
  bots: [],
  again: () => undefined,
});
const row = (places: YardPlace[], inUse?: string) => {
  render(<ComputersRow places={places} inUse={inUse} />);
  return screen.queryAllByRole('listitem').map((x) => `${x.dataset.light}:${within(x).getByRole('link').textContent}`);
};

describe('the line of computers', () => {
  it('starts with the one in use, then those in trouble, those that run, and last those that are off', () => {
    const seen = row([place('idle', 'stopped'), place('second', 'running'), place('broken', 'failed'), place('mine', 'running')], 'mine');
    expect(seen.map((x) => x.split(':')[0])).toEqual(['on', 'bad', 'on', 'off']);
    expect(seen[0]).toContain('mine');
    expect(seen[1]).toContain('broken');
  });

  it('three failed ones are one piece with their number, right after the one in use, and lead to the computers with a problem', () => {
    const seen = row([place('f1', 'failed'), place('f2', 'failed'), place('f3', 'failed'), place('mine', 'running'), place('second', 'running')], 'mine');
    expect(seen).toHaveLength(3);
    expect(seen[0]).toContain('mine');
    // A sentence, never a number beside a sign: that read as a computer called 3.
    expect(seen[1]).toBe('bad:3 failed');
    expect(screen.getByRole('link', { name: '3 failed' }).getAttribute('href')).toContain('/computers?state=problems');
    expect(seen[2]).toContain('second');
  });

  it('the one in use stays a piece of its own when it failed too', () => {
    const seen = row([place('f1', 'failed'), place('f2', 'failed'), place('f3', 'failed'), place('mine', 'failed')], 'mine');
    expect(seen).toHaveLength(2);
    expect(seen[0]).toContain('mine');
    expect(seen[1]).toBe('bad:3 failed');
  });

  it('one in a state the Hub does not know among them: they need a look, not all of them failed', () => {
    const seen = row([place('f1', 'failed'), place('f2', 'failed'), place('odd', 'attention'), place('mine', 'running')], 'mine');
    expect(seen[1]).toBe('bad:3 computers need a look');
  });

  it('one that runs and gives no answer says so, before those that answer', () => {
    const seen = row([place('well', 'running'), place('mute', 'running', 'failed')]);
    expect(seen[0]).toBe('silent:muteNo answer');
    expect(seen[1]).toContain('on:well');
  });

  it('of a hundred computers only the cells that have room are drawn, the failed ones among them', () => {
    const many = Array.from({ length: 100 }, (_, i) => place(`c${i}`, 'running'));
    expect(row(many, 'c60')).toHaveLength(8);
    cleanup();
    const seen = row([...many, place('f1', 'failed'), place('f2', 'failed'), place('f3', 'failed')], 'c60');
    expect(seen).toHaveLength(8);
    expect(seen[0]).toContain('c60');
    expect(seen[1]).toBe('bad:3 failed');
  });

  it('no computer: nothing', () => {
    expect(row([])).toEqual([]);
  });
});
