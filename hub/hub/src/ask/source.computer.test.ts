// computerOf: the chat's own computer's state, as the open chat's recovery band reads it (ConvSnapshot.computer). The
// engine's band and its "computer failed" block are the only sources; a lost connection, a busy agent or any other block
// is not the computer's state (the transcript's own line says those), and an ended engine says nothing.
import { describe, expect, it } from 'vitest';
import * as C from './conv';
import type { Snapshot } from './engine';
import { computerOf, convSnapshot, type Host } from './source';

const HOST: Host = { computer: 'cedar', realm: 'Personal' };
function snap(over: Partial<Snapshot> = {}): Snapshot {
  return {
    phase: 'ready', blocked: null, band: null, starting: false, conv: C.emptyConv('s1'), status: null, gates: [], gate: null,
    decision: { pending: false, unknown: false }, dormant: false, checking: false, auto: { cap: false, on: null, busy: false, err: '', note: '' },
    needLogin: false, followUps: true, recent: null, version: 1, sendable: true, dup: null, att: { items: [], refused: [], dropped: '', reading: false },
    ...over,
  };
}
const blocked = (key: string): Snapshot['blocked'] => ({ key, act: 'none', tone: 'bad', agent: false } as Snapshot['blocked']);

describe('computerOf', () => {
  it('a stopped computer, with a start on its way marked', () => {
    expect(computerOf(snap({ phase: 'checking', band: { k: 'stopped' } }))).toEqual({ computer: { k: 'stopped' } });
    expect(computerOf(snap({ phase: 'checking', band: { k: 'stopped' }, starting: true }))).toEqual({ computer: { k: 'stopped', starting: true } });
  });

  it('a refused Start is said (refused) until the next start runs', () => {
    expect(computerOf(snap({ band: { k: 'stopped', refused: true } }))).toEqual({ computer: { k: 'stopped', refused: true } });
    expect(computerOf(snap({ band: { k: 'stopped', refused: true }, starting: true }))).toEqual({ computer: { k: 'stopped', starting: true } });
  });

  it('on its way up, new, or its agent not answering', () => {
    for (const k of ['starting', 'provisioning', 'unreachable'] as const) expect(computerOf(snap({ phase: 'checking', band: { k } }))).toEqual({ computer: { k } });
  });

  it('a failed computer (the engine\'s own block) reads as failed; any other block is not the computer\'s state', () => {
    expect(computerOf(snap({ phase: 'blocked', blocked: blocked('ask.computerFailed') }))).toEqual({ computer: { k: 'failed' } });
    expect(computerOf(snap({ phase: 'blocked', blocked: blocked('ask.unreachable') }))).toEqual({});
  });

  it('a running computer, a lost connection or a busy agent: nothing (the transcript says those)', () => {
    expect(computerOf(snap())).toEqual({});
    expect(computerOf(snap({ band: { k: 'lost' } }))).toEqual({});
    expect(computerOf(snap({ band: { k: 'busy' } }))).toEqual({});
  });

  it('an ended engine says nothing, whatever its last band', () => {
    expect(computerOf(snap({ phase: 'ended', band: { k: 'stopped' } }))).toEqual({});
  });

  it('convSnapshot carries it, and carries no key at all when there is nothing to say', () => {
    expect(convSnapshot(snap({ phase: 'checking', band: { k: 'stopped' } }), HOST, 0).computer).toEqual({ k: 'stopped' });
    expect('computer' in convSnapshot(snap(), HOST, 0)).toBe(false);
  });
});
