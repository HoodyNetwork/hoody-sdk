// A run whose last step's outcome is unknown: the detail warns that the step may have changed things, and its Resume asks
// for a deliberate confirmation (a tick, then the button) before acknowledge_unknown_outcome is sent. A plain Resume the
// agent refuses for that reason (409) says so and asks the same confirmation next time. The page never acknowledges by
// itself; closing the dialog sends nothing.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LeaseHandle, LeaseManager, LeaseRef } from '@kit';
// eslint-disable-next-line no-restricted-imports -- a router harness for the kit's links and action bars, not page code (as Runs.test.tsx)
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import type { Ctx } from '@core';
import { boot, R1 } from '@core/test/env';
import type { Run, RunDetail as Detail } from './runs';
import type { ActionApi, ActionSettled } from './runActions';
import { resetActionStores, RunDetail } from './Runs';
import { resetResumeHolds } from './runsData';
import strings from './Runs.strings.en.json';

const words = (k: keyof typeof strings, v: Record<string, string | number> = {}) => strings[k].replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(v[n] ?? ''));
const settle = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };
const inRouter = (el: ReactElement) => render(<RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => el }), history: createMemoryHistory({ initialEntries: ['/'] }) }) as never} />);

const run = (o: Partial<Run> = {}): Run => ({
  id: 'run-1', workflow: 'deploy', sid: 's-1', realm: 'global', state: 'cancelled', step: 'build', startedAt: 1_700_000_000_000,
  finishedAt: 1_700_000_100_000, cost: 0.5, error: null, lastStep: 'build', resumedFrom: null, cwd: null, ...o,
});
const detail = (r: Run): Detail => ({ run: r, steps: [{ id: 'build', ok: false, timedOut: false, ms: 900, inTok: null, outTok: null, error: 'cancelled' }] });
const REFUSED: ActionSettled = { ok: false, err: { kind: 'failed', code: 'workflow_resume_outcome_unknown', status: 409, notApplied: true } };

function fake(resumes: ActionSettled[] = []) {
  const acks: boolean[] = [];
  const make = (): ActionApi => ({
    cancel: async () => ({ ok: true, body: {} }),
    resume: async (_id, _sid, ctx: Ctx | null, acknowledge?: boolean) => {
      if (!ctx) return { ok: false, err: { kind: 'not_sent', code: '', status: 0 } };
      acks.push(acknowledge === true);
      return resumes.shift() ?? { ok: true, body: { status: 'ok', run_id: 'run-2' } };
    },
    list: async (ctx) => (ctx ? [run()] : null),
    get: async (id, ctx) => (ctx ? detail(run({ id })) : null),
  });
  return { acks, make };
}
function held(): LeaseManager {
  return {
    track(_ref: LeaseRef): LeaseHandle { return { set() {}, close() {} }; },
    ensure: async () => {},
    state: () => ({ phase: 'held' }),
  } as unknown as LeaseManager;
}
function show(r: Run, f: ReturnType<typeof fake>) {
  return inRouter(<RunDetail run={r} runs={[r]} makeApi={f.make} manager={held()} adopt={() => {}} chatHref={(sid, realm) => `/chat/${realm}/${sid}`} />);
}
const dialog = () => screen.getByRole('alertdialog');
const inDialog = (name: string) => Array.from(dialog().querySelectorAll('button')).find((b) => b.textContent === name)!;
const openResume = () => fireEvent.click(screen.getByRole('button', { name: words('act.resume') }));

beforeEach(() => { boot({ realm: R1 }); resetActionStores(); resetResumeHolds(); });
afterEach(cleanup);

describe('a run listed with an unknown outcome', () => {
  it('warns on the detail, and its Resume confirm says so and stays unarmed until the person ticks that they checked', async () => {
    const f = fake();
    show(run({ unknownOutcome: true }), f);
    await settle();
    expect(screen.getByText(words('unknown.note'))).toBeTruthy();
    openResume();
    expect(dialog().textContent).toContain(words('unknown.note'));
    fireEvent.click(inDialog(words('ack.confirm')));
    await settle();
    expect(f.acks).toEqual([]);
    fireEvent.click(screen.getByRole('checkbox', { name: words('ack.tick') }));
    fireEvent.click(inDialog(words('ack.confirm')));
    await settle();
    expect(f.acks).toEqual([true]);
  });
  it('closing the confirm sends nothing, ticked or not', async () => {
    const f = fake();
    show(run({ unknownOutcome: true }), f);
    await settle();
    openResume();
    fireEvent.click(screen.getByRole('checkbox', { name: words('ack.tick') }));
    fireEvent.click(inDialog('Cancel'));
    await settle();
    expect(f.acks).toEqual([]);
    // Opened again, the tick starts empty: an earlier tick never stands for a later confirm.
    openResume();
    expect((screen.getByRole('checkbox', { name: words('ack.tick') }) as HTMLInputElement).checked).toBe(false);
  });
});

describe('a plain run the agent refuses for its unknown outcome (409)', () => {
  it('says why, resends nothing by itself, and asks the deliberate confirm on the next Resume, which alone acknowledges', async () => {
    const f = fake([REFUSED]);
    show(run(), f);
    await settle();
    expect(screen.queryByText(words('unknown.note'))).toBeNull();
    openResume();
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(inDialog(words('resume.confirm')));
    await settle();
    expect(f.acks).toEqual([false]);
    expect(screen.getByText(words('out.unknownOutcome'))).toBeTruthy();
    await settle();
    expect(f.acks).toEqual([false]);
    openResume();
    fireEvent.click(screen.getByRole('checkbox', { name: words('ack.tick') }));
    fireEvent.click(inDialog(words('ack.confirm')));
    await settle();
    expect(f.acks).toEqual([false, true]);
  });
});

describe('a plain run', () => {
  it('resumes with the plain confirm and never acknowledges', async () => {
    const f = fake();
    show(run({ state: 'failed' }), f);
    await settle();
    openResume();
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(inDialog(words('resume.confirm')));
    await settle();
    expect(f.acks).toEqual([false]);
  });
});

describe('the question that explains it', () => {
  it('is linked from the detail\'s note, never for a plain run', async () => {
    show(run({ unknownOutcome: true }), fake());
    await settle();
    expect(screen.getAllByRole('link', { name: words('unknown.more') })).toHaveLength(1);
    cleanup();
    resetActionStores();
    show(run({ state: 'failed' }), fake());
    await settle();
    expect(screen.queryByRole('link', { name: words('unknown.more') })).toBeNull();
  });
});
