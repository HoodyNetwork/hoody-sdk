// Vitest: the Bot's parallel-helpers setting (Settings > Helpers): how the helpers inside each task the Bot hands out run (at the same
// time, or one at a time) and how many at once. The Bot read is parsed at the boundary: each member absent (unset) or in the agent's
// vocabulary, else the setting is unknown (never guessed). The PATCH names only what changed; null sets a field back to unset. A 2xx is a
// save only when its answer shows the pair sent; a lost save is proved by a fresh view (Check again).
import { answers, bootFixtureCore, reply } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { IDENTITIES, PROVES, ROUTES, parallelHelpersOf, parallelKept, registerTargets, saveSettingsSend, viewOf, workersOf, type Workers } from './data';
import { rawViewOk } from './parts/proofs';
import { workersAfter, workersDirty, workersFormOf, workersPatch, workersRefusalKey } from './logic';

const base = { worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_delegated_agent: '', worker_delegated_model: '' };
const unset: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', parallel: { mode: '', max: null } };
const off4: Workers = { ...unset, parallel: { mode: 'off', max: 4 } };
const form = (w: Workers, over: Partial<ReturnType<typeof workersFormOf>> = {}) => ({ ...workersFormOf(w), ...over });

describe('the Bot read', () => {
  it('reads the agent\'s real shapes: an absent member is unset; auto/off and 0 to 16 as they are', () => {
    const rows: Array<[Record<string, unknown>, { mode: string; max: number | null }]> = [
      [{}, { mode: '', max: null }],
      [{ parallel_helpers: 'auto', max_parallel_helpers: 4 }, { mode: 'auto', max: 4 }],
      [{ parallel_helpers: 'off', max_parallel_helpers: 0 }, { mode: 'off', max: 0 }],
      [{ parallel_helpers: 'off', max_parallel_helpers: 16 }, { mode: 'off', max: 16 }],
      [{ parallel_helpers: 'off' }, { mode: 'off', max: null }],
      // A limit with no mode of its own (the agent's default is at the same time); 0 shows as set.
      [{ max_parallel_helpers: 3 }, { mode: '', max: 3 }],
      [{ max_parallel_helpers: 0 }, { mode: '', max: 0 }],
    ];
    for (const [raw, want] of rows) {
      expect(parallelHelpersOf(raw)).toEqual(want);
      expect(workersOf({ ...base, ...raw }).parallel).toEqual(want);
    }
  });
  it('a member outside the vocabulary, "" and null included, leaves the setting unknown, and the rest of the policy as read', () => {
    const ok = { parallel_helpers: 'auto', max_parallel_helpers: 4 };
    const bad: Array<Record<string, unknown>> = [
      // parallel_helpers
      { ...ok, parallel_helpers: '' },
      { ...ok, parallel_helpers: null },
      { ...ok, parallel_helpers: 'on' },
      { ...ok, parallel_helpers: 'AUTO' },
      { ...ok, parallel_helpers: 1 },
      { ...ok, parallel_helpers: undefined },
      // max_parallel_helpers
      { ...ok, max_parallel_helpers: null },
      { ...ok, max_parallel_helpers: -1 },
      { ...ok, max_parallel_helpers: 17 },
      { ...ok, max_parallel_helpers: 2.5 },
      { ...ok, max_parallel_helpers: '4' },
      { ...ok, max_parallel_helpers: true },
      { ...ok, max_parallel_helpers: undefined },
    ];
    for (const raw of bad) {
      expect(parallelHelpersOf(raw)).toBeUndefined();
      const w = workersOf({ ...base, ...raw });
      expect(w.known).toBe(true);
      expect(w.parallel).toBeUndefined();
    }
    expect(parallelHelpersOf(undefined)).toBeUndefined();
  });
});

describe('the form', () => {
  it('starts as the Bot holds it and is not a change', () => {
    for (const w of [unset, off4]) {
      expect(workersDirty(workersFormOf(w), w)).toBe(false);
      expect(workersPatch(workersFormOf(w), w)).toEqual({});
    }
  });
  it('a mode or a limit that differs is a change', () => {
    expect(workersDirty(form(unset, { pMode: 'off' }), unset)).toBe(true);
    expect(workersDirty(form(unset, { pMax: 0 }), unset)).toBe(true);
    expect(workersDirty(form(off4, { pMax: null }), off4)).toBe(true);
  });
  it('an agent that reports no setting is never a change and sends none of it', () => {
    const none: Workers = { ...unset, parallel: undefined };
    expect(workersDirty(form(none, { pMode: 'off', pMax: 2 }), none)).toBe(false);
    expect(workersPatch(form(none, { pMode: 'off', pMax: 2 }), none)).toEqual({});
  });
});

describe('the PATCH', () => {
  it('names only the field that changed', () => {
    expect(workersPatch(form(unset, { pMode: 'off' }), unset)).toEqual({ parallel_helpers: 'off' });
    expect(workersPatch(form(off4, { pMode: 'auto' }), off4)).toEqual({ parallel_helpers: 'auto' });
    expect(workersPatch(form(unset, { pMax: 4 }), unset)).toEqual({ max_parallel_helpers: 4 });
    expect(workersPatch(form(unset, { pMax: 0 }), unset)).toEqual({ max_parallel_helpers: 0 });
  });
  it('an emptied limit or mode goes back to unset with null', () => {
    expect(workersPatch(form(off4, { pMax: null }), off4)).toEqual({ max_parallel_helpers: null });
    expect(workersPatch(form(off4, { pMode: '' }), off4)).toEqual({ parallel_helpers: null });
  });
  it('a limit outside 0 to 16 is never sent', () => {
    expect(workersPatch(form(unset, { pMax: 17 }), unset)).toEqual({});
    expect(workersPatch(form(unset, { pMax: -1 }), unset)).toEqual({});
    expect(workersPatch(form(unset, { pMax: 2.5 }), unset)).toEqual({});
  });
  it('does not name the delegated agent: the setting is not part of the worker policy the agent merges', () => {
    const noAgent: Workers = { known: true, backend: 'acp', allowed: ['llm', 'acp'], agent: '', model: 'claude-sonnet-5-5', parallel: { mode: '', max: null } };
    expect(workersPatch(form(noAgent, { pMode: 'off' }), noAgent)).toEqual({ parallel_helpers: 'off' });
  });
  it('goes with the other Helpers fields in one save', () => {
    expect(workersPatch(form(unset, { acp: true, pMax: 2 }), unset)).toEqual({ allowed_worker_backends: ['llm', 'acp'], worker_delegated_agent: 'claude', max_parallel_helpers: 2 });
  });
});

describe('after a save', () => {
  it('the setting is what the form sent, and a second edit is worked out against it', () => {
    const after = workersAfter(form(unset, { pMode: 'off', pMax: 2 }), unset);
    expect(after.parallel).toEqual({ mode: 'off', max: 2 });
    expect(workersPatch(form(after, { pMode: 'auto' }), after)).toEqual({ parallel_helpers: 'auto' });
  });
  it('an unknown setting stays unknown', () => {
    const none: Workers = { ...unset, parallel: undefined };
    expect(workersAfter(form(none, { pMode: 'off' }), none).parallel).toBeUndefined();
  });
});

describe('a refused save', () => {
  it('is told from the field the agent names', () => {
    expect(workersRefusalKey('bad_request', { field: 'parallel_helpers' })).toBe('workers.refused.parallel_helpers');
    expect(workersRefusalKey('bad_request', { field: 'max_parallel_helpers' })).toBe('workers.refused.max_parallel_helpers');
  });
});

describe('on the wire', () => {
  const KEY = 'c-atlas~global~chief';
  const seen: Array<{ body: unknown }> = [];
  let answer: Record<string, unknown> = {};
  const view = (over: Record<string, unknown> = {}) => ({ id: 'chief', uid: 'u-1', revision: 8, ...base, ...over });
  beforeEach(() => {
    seen.length = 0;
    registerTargets([{ id: 'c-atlas', project_id: 'p-1', server_name: 'atlas-srv' }]);
    bootFixtureCore({ rules: [reply(ROUTES.patch, (req) => { seen.push({ body: req.body }); return answers.ok(answer); })] });
  });
  it('both fields reach the agent in the Bot\'s PATCH body, null included, and an answer holding them is a save', async () => {
    const patch = workersPatch(form(off4, { pMode: 'auto', pMax: null }), off4);
    answer = view({ parallel_helpers: 'auto' });
    expect(await saveSettingsSend({ botKey: KEY, uid: 'u-1', revision: 7, patch })).toEqual({ revision: 8 });
    expect(seen[0]?.body).toEqual({ parallel_helpers: 'auto', max_parallel_helpers: null });
  });
  it('an answer that does not show the pair sent, another Bot, or no newer revision is a change that may have gone through', async () => {
    const patch = { max_parallel_helpers: 4 };
    for (const a of [view(), view({ max_parallel_helpers: 5 }), view({ max_parallel_helpers: '' }), view({ max_parallel_helpers: 4, uid: 'u-2' }), view({ max_parallel_helpers: 4, revision: 7 }), { revision: 8 }]) {
      answer = a;
      await expect(saveSettingsSend({ botKey: KEY, uid: 'u-1', revision: 7, patch })).rejects.toEqual({ kind: 'pending' });
    }
    answer = view({ max_parallel_helpers: 4 });
    expect(await saveSettingsSend({ botKey: KEY, uid: 'u-1', revision: 7, patch })).toEqual({ revision: 8 });
  });
  it('parallelKept reads null as unset and needs a readable pair', () => {
    expect(parallelKept({}, { parallel_helpers: null, max_parallel_helpers: null })).toBe(true);
    expect(parallelKept({ parallel_helpers: 'off' }, { parallel_helpers: 'off' })).toBe(true);
    expect(parallelKept({ parallel_helpers: 'off' }, { parallel_helpers: null })).toBe(false);
    expect(parallelKept({ parallel_helpers: 'off', max_parallel_helpers: 99 }, { parallel_helpers: 'off' })).toBe(false);
  });
});

describe('a save that may have gone through', () => {
  const KEY = `c1~${'a'.repeat(23)}1~chief`;
  const raw = (over: Record<string, unknown> = {}) => ({
    id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', yolo: false, turn_running: false, revision: 7,
    guardrail_check: 'strict', guardrails: '', allowed_computers: [], allowed_agents: [], pending_gate: null, session_id: 's-1', ...base, ...over,
  });
  const viewAnswer = (r: Record<string, unknown>) => ({ [KEY]: { ...viewOf(r, KEY), ok: rawViewOk(r) } });
  const identity = IDENTITIES.saveSettings!({ botKey: KEY, uid: 'u-chief', revision: 6, patch: { parallel_helpers: 'off', max_parallel_helpers: null } });
  const proves = (r: Record<string, unknown>) => PROVES.saveSettings!(identity, [[viewAnswer(r)]]);
  it('Check again proves a pair-only save on a fresh view of the same Bot at a newer revision showing the pair', () => {
    expect(proves(raw({ parallel_helpers: 'off' }))).toBe('applied');
  });
  it('and nothing else proves it', () => {
    expect(proves(raw())).toBeUndefined();
    expect(proves(raw({ parallel_helpers: 'off', max_parallel_helpers: 2 }))).toBeUndefined();
    expect(proves(raw({ parallel_helpers: 'off', revision: 6 }))).toBeUndefined();
    expect(proves(raw({ parallel_helpers: 'off', uid: 'u-other' }))).toBeUndefined();
    expect(proves(raw({ parallel_helpers: 'off', max_parallel_helpers: null }))).toBeUndefined();
  });
  it('a save of the settings for programs is proved by the values it sent, and by no others', () => {
    const programs = IDENTITIES.saveSettings!({ botKey: KEY, uid: 'u-chief', revision: 6, patch: { wait_seconds: 45, realtime_max_items: 300 } });
    const reads = (r: Record<string, unknown>) => PROVES.saveSettings!(programs, [[viewAnswer(raw(r))]]);
    expect(reads({ wait_seconds: 45, realtime_items: { max: 300, used: 2 } })).toBe('applied');
    expect(reads({ wait_seconds: 30, realtime_items: { max: 300, used: 2 } })).toBeUndefined();
    expect(reads({ wait_seconds: 45 })).toBeUndefined();
  });
  it('a Runs on save that also sent the pair is not proved by Runs on alone', () => {
    const both = IDENTITIES.saveSettings!({ botKey: KEY, uid: 'u-chief', revision: 6, patch: { backend: 'acp', parallel_helpers: 'off' } });
    expect(PROVES.saveSettings!(both, [[viewAnswer(raw({ backend: 'acp' }))]])).toBeUndefined();
  });
});
