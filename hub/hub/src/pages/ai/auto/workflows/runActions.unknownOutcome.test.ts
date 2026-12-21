// A run that ended on a step whose outcome is unknown (outcome_unknown) is resumed only after a person checked what that
// step did: the agent refuses a plain Resume of it (409 workflow_resume_outcome_unknown), and the page sends
// acknowledge_unknown_outcome only when the person confirmed it. Nothing here acknowledges by itself.
import { describe, expect, it, vi } from 'vitest';
import type * as core from '@core';
import { parseRun, type Run } from './runs';
import { actionRoutes, createActionStore, runActionApi, storeOffers, type ActionApi, type ActionSettled } from './runActions';

const run = (o: Partial<Run> = {}): Run => ({
  id: 'r1', workflow: 'deploy', sid: 's1', realm: 'global', state: 'cancelled', step: null, startedAt: 1_000, finishedAt: 2_000,
  cost: null, error: null, lastStep: 'build', resumedFrom: null, cwd: null, ...o,
});
const CTX = {} as never;
const H = vi.hoisted(() => ({ api: null as null | ((...a: unknown[]) => Promise<unknown>) }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof core>();
  return { ...real, api: ((...a: unknown[]) => (H.api ? H.api(...a) : (real.api as (...x: unknown[]) => Promise<unknown>)(...a))) as typeof real.api };
});
const REFUSED: ActionSettled = { ok: false, err: { kind: 'failed', code: 'workflow_resume_outcome_unknown', status: 409, notApplied: true } };

function fake(resumes: ActionSettled[]) {
  const acks: boolean[] = [];
  const api: ActionApi = {
    cancel: async () => ({ ok: true, body: {} }),
    resume: async (_id, _sid, ctx, acknowledge) => {
      if (!ctx) return { ok: false, err: { kind: 'not_sent', code: '', status: 0 } };
      acks.push(acknowledge === true);
      return resumes.shift() ?? { ok: true, body: { run_id: 'r2' } };
    },
    list: async (ctx) => (ctx ? [run()] : null),
    get: async () => null,
  };
  return { api, acks };
}

describe('the resume route', () => {
  it('may carry the acknowledgement and declares the agent\'s refusal of an unacknowledged resume', () => {
    expect(actionRoutes.resume.body).toEqual(['session_id', 'acknowledge_unknown_outcome']);
    expect(actionRoutes.resume.refuses).toContain('workflow_resume_outcome_unknown');
  });
  it('sends acknowledge_unknown_outcome only when asked to, and then only as true', async () => {
    const bodies: unknown[] = [];
    try {
      H.api = async (_route, input) => { bodies.push((input as { body?: unknown }).body); return { run_id: 'r2' }; };
      await runActionApi('global').resume('r1', 's1', CTX);
      await runActionApi('global').resume('r1', 's1', CTX, false);
      await runActionApi('global').resume('r1', 's1', CTX, true);
    } finally {
      H.api = null;
    }
    expect(bodies).toEqual([{ session_id: 's1' }, { session_id: 's1' }, { session_id: 's1', acknowledge_unknown_outcome: true }]);
  });
});

describe('a run listed with outcome_unknown', () => {
  const row = { run_id: 'r1', workflow_name: 'deploy', session_id: 's1', started_at: '2026-11-11T00:00:00Z', finished_at: '2026-11-11T00:01:00Z', current_idx: 1, total_steps: 2, status: 'cancelled', realm: 'global' };
  it('is read as such; false or absent is a plain run; any other value makes the row unreadable', () => {
    expect(parseRun({ ...row, outcome_unknown: true })?.unknownOutcome).toBe(true);
    expect(parseRun({ ...row, outcome_unknown: false })).not.toHaveProperty('unknownOutcome');
    expect(parseRun(row)).not.toHaveProperty('unknownOutcome');
    expect(parseRun({ ...row, outcome_unknown: 'yes' })).toBeNull();
  });
});

describe('the store', () => {
  it('a plain Resume never carries the acknowledgement', async () => {
    const f = fake([]);
    const s = createActionStore(f.api);
    await s.resume(run(), CTX);
    expect(f.acks).toEqual([false]);
  });
  it('the agent\'s 409: said as its own refusal, sent once, nothing acknowledged by itself; Resume stays offered', async () => {
    const f = fake([REFUSED]);
    const s = createActionStore(f.api);
    await s.resume(run(), CTX);
    expect(s.view()).toEqual({ phase: 'refused', kind: 'resume', why: 'unknownOutcome' });
    expect(f.acks).toEqual([false]);
    expect(s.fenced('resume')).toBe(false);
    expect(storeOffers(s, 'resume')).toBe(true);
  });
  it('the confirmed Resume carries it', async () => {
    const f = fake([REFUSED]);
    const s = createActionStore(f.api);
    await s.resume(run(), CTX);
    s.clear();
    await s.resume(run(), CTX, { acknowledge: true });
    expect(f.acks).toEqual([false, true]);
    expect(s.view().phase).toBe('unsure');
  });
});
