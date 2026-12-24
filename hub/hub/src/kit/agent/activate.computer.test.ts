// The activated source's Start (the chat's stopped computer) and Try again (the computer and its agent read again): the host's
// own, passed through only when the host has them, each a call to the host per press and never a send; a chat that is gone
// starts and reads nothing. A source that dropped them left the open chat's recovery band with no Start (the page offers Start
// only when the source has it).
import { describe, expect, it, vi } from 'vitest';
import { activateSource, type ActivationDeps, type Readiness, type SourceOps } from './activate';
import type { CapFacts } from './capability';
import type { ConvSnapshot, ConversationSource } from './source';

const facts: CapFacts = {
  mode: 'read', backend: 'native', reach: 'unreachable', state: 'loading', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: false, recovery: false, attachment: false, approver: 'notNeeded' },
};
const READY: Readiness = { journal: true, recovery: true, attachment: true, approver: 'notNeeded' };

function host(withOps: boolean) {
  let snap: ConvSnapshot = { facts: { ...facts }, title: 't', blocks: [], gates: [], computer: { k: 'stopped' } };
  const read: ConversationSource = {
    kind: 'session', ref: { computer: 'cedar.00c3', realm: 'global', sid: 's1' },
    snapshot: () => snap, subscribe: () => () => undefined, watch: vi.fn(), can: () => ({ ok: false, reason: 'read_only' }),
  };
  const startComputer = vi.fn();
  const reopen = vi.fn();
  const ops: SourceOps = {
    send: vi.fn(), stop: vi.fn(), decide: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: vi.fn(), canDismiss: vi.fn((): number | false => false),
    ...(withOps ? { startComputer, reopen } : {}),
  };
  const deps: ActivationDeps = { read, ops, readiness: () => ({ ...READY }), onReadiness: () => () => undefined };
  return { src: activateSource(deps), ops, startComputer, reopen, setFacts: (o: Partial<CapFacts>) => { snap = { ...snap, facts: { ...snap.facts, ...o } }; } };
}

describe('Start and Try again for the chat\'s computer on the activated source', () => {
  it('a host without them gives a source without them', () => {
    const { src } = host(false);
    expect(src.startComputer).toBeUndefined();
    expect(src.reopen).toBeUndefined();
  });

  it('each press calls the host once and sends nothing, though the chat itself cannot send now', () => {
    const h = host(true);
    h.src.startComputer!();
    h.src.reopen!();
    expect(h.startComputer).toHaveBeenCalledTimes(1);
    expect(h.reopen).toHaveBeenCalledTimes(1);
    expect(h.ops.send).not.toHaveBeenCalled();
    expect(h.ops.stop).not.toHaveBeenCalled();
    expect(h.ops.check).not.toHaveBeenCalled();
  });

  it('a chat that is gone starts and reads nothing', () => {
    const h = host(true);
    h.setFacts({ state: 'gone' });
    h.src.startComputer!();
    h.src.reopen!();
    expect(h.startComputer).not.toHaveBeenCalled();
    expect(h.reopen).not.toHaveBeenCalled();
  });
});
