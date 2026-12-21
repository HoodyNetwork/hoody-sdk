// The chat source a page gets (engineActive, through activateSource) carries a requested review's Stop, its Check again and the
// session's review reports: each reaches the engine; Stop only after the capability table allowed it (a closed chat sends nothing);
// Check again and the reports are reads.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as C from './conv';
import type { AskEngine, Snapshot } from './engine';
import { engineActive, type ActiveDeps } from './active';
import { TARGET } from '../core/test/env';

vi.mock('@kit/agent/approver-live', () => ({ approvers: () => ({ state: () => ({ phase: 'none' }), subscribe: () => () => undefined }), resetApproversForTests: () => undefined }));

const REF = { computer: 'atlas.tlas', realm: 'f1f1f1f1f1f1f1f1f1f1f1f1', sid: 'S' };
const SLOT = { account: 'acc', project: 'P1', computer: 'C1', realm: REF.realm, name: 'atlas', server: 'node-amber' };
const host = () => ({ computer: 'atlas', realm: 'Personal' });
const snap = (over: Partial<Snapshot> = {}): Snapshot => ({
  phase: 'ready', blocked: null, band: null, starting: false, conv: { ...C.emptyConv('S'), sid: 'S' }, status: null, gates: [], gate: null,
  decision: { pending: false, unknown: false }, dormant: false, checking: false, auto: { cap: false, on: null, busy: false, err: '', note: '' },
  needLogin: false, followUps: true, recent: null, version: 1, sendable: true, dup: null, att: { items: [], refused: [], dropped: '', reading: false },
  ...over,
});
function fake(over: Partial<Snapshot> = {}) {
  const s = snap(over);
  const stopRequestedReview = vi.fn(async () => ({ k: 'done' as const }));
  const checkRequestedReview = vi.fn(async () => undefined);
  const readReviewReports = vi.fn(async () => ({ ok: true as const, reports: [] }));
  const eng = {
    slot: SLOT, getSnapshot: () => s, subscribe: () => () => undefined,
    activation: () => ({ journal: true, ref: { computer: 'c', realm: REF.realm, sid: 'S', target: TARGET }, strict: false }),
    stopRequestedReview, checkRequestedReview, readReviewReports,
  } as unknown as AskEngine;
  return { eng, stopRequestedReview, checkRequestedReview, readReviewReports };
}
const deps = (): ActiveDeps => ({
  approvers: { state: () => ({ phase: 'none' }), subscribe: () => () => undefined } as any,
  leases: { track: () => ({ set: () => undefined, close: () => undefined }), state: () => ({ phase: 'held' }), subscribe: () => () => undefined } as any,
  pending: () => [], onPending: () => () => undefined,
  set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as any), decode: () => new Uint8Array(), waitMs: 1000,
});
const open = (f: ReturnType<typeof fake>) => engineActive({ current: () => f.eng, release: () => undefined }, REF, host, deps());

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("the page's chat source and a requested review", () => {
  it('carries Stop, Check again and the reports, each reaching the engine', async () => {
    const f = fake();
    const src = open(f);
    expect(typeof src.stopReview).toBe('function');
    expect(typeof src.checkReview).toBe('function');
    expect(typeof src.reviewReports).toBe('function');
    expect(await src.stopReview!('task_R1')).toEqual({ k: 'done' });
    expect(f.stopRequestedReview).toHaveBeenCalledWith('task_R1');
    src.checkReview!();
    expect(f.checkRequestedReview).toHaveBeenCalledTimes(1);
    expect(await src.reviewReports!()).toEqual({ ok: true, reports: [] });
    expect(f.readReviewReports).toHaveBeenCalledTimes(1);
  });

  it('a closed chat refuses the Stop at the call: the engine is asked nothing', async () => {
    const f = fake({ conv: { ...C.emptyConv('S'), sid: 'S' }, phase: 'ended' } as Partial<Snapshot>);
    const src = open(f);
    const r = await src.stopReview!('task_R1');
    expect(src.can('stopReview').ok).toBe(false);
    expect(r.k).toBe('refused');
    expect(f.stopRequestedReview).not.toHaveBeenCalled();
  });
});

