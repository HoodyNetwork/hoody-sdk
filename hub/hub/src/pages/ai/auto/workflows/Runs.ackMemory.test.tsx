// The deliberate confirm of a run whose last step's outcome is unknown, kept honest across time:
//   - the agent's refusal of a plain Resume for that reason is remembered for the run (its action store), so a detail
//     opened again asks for the tick at once instead of sending the plain Resume a second time;
//   - every time a confirm opens, its tick starts empty;
//   - each confirm (Cancel, the own-chat Resume, Resume in a new chat) is bound to the offer that opened it (hub/AGENTS.md,
//     "Attempts bind to their target"): it closes when its action stops being offered while it is open, only a fresh press
//     opens it again once the action is offered again, and its closing dialog never sends.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LeaseHandle, LeaseManager, LeaseRef } from '@kit';
// eslint-disable-next-line no-restricted-imports -- a router harness for the kit's links and action bars, not page code (as Runs.test.tsx)
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactElement } from 'react';
import type { Ctx } from '@core';
import { boot, R1 } from '@core/test/env';
import type { Run } from './runs';
import type { ActionApi, ActionSettled } from './runActions';
import type { NewChatIo } from './newChat';
import { resetActionStores, RunDetail } from './Runs';
import { resetResumeHolds } from './runsData';
import strings from './Runs.strings.en.json';

const words = (k: keyof typeof strings) => strings[k];
const settle = async () => { for (let i = 0; i < 12; i++) await act(async () => { await Promise.resolve(); }); };
const inRouter = (el: ReactElement) => render(<RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => el }), history: createMemoryHistory({ initialEntries: ['/'] }) }) as never} />);
const REFUSED: ActionSettled = { ok: false, err: { kind: 'failed', code: 'workflow_resume_outcome_unknown', status: 409, notApplied: true } };
const BUSY: ActionSettled = { ok: false, err: { kind: 'failed', code: 'session_busy', status: 409 } };

const run = (o: Partial<Run> = {}): Run => ({
  id: 'run-1', workflow: 'deploy', sid: 's-1', realm: 'global', state: 'cancelled', step: null, startedAt: 1_700_000_000_000,
  finishedAt: 1_700_000_100_000, cost: 0.5, error: null, lastStep: 'build', resumedFrom: null, cwd: '/home/u/app', folder: '/home/u/app', binding: 'c1', ...o,
});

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
    get: async () => null,
  });
  return { acks, make };
}
const VERSION = {
  session_protocol_version: 3,
  capabilities: ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding'].map((name) => ({ name, supported: true, available: true })),
};
const chatIo: NewChatIo = {
  status: async (c) => ({ account_id: c.account, auth_active: true, owner_fingerprint: 'fp-1', restriction: 'none' }),
  version: async () => VERSION,
  create: async () => ({ session_id: 's-new', started: { realm_selector: 'global', computer_id: 'c1', owner_fingerprint: 'fp-1' } }),
};
function held(): LeaseManager {
  return {
    track(_ref: LeaseRef): LeaseHandle { return { set() {}, close() {} }; },
    ensure: async () => {},
    state: () => ({ phase: 'held' }),
  } as unknown as LeaseManager;
}
const dialog = () => screen.getByRole('alertdialog');
const inDialog = (name: string) => Array.from(dialog().querySelectorAll('button')).find((b) => b.textContent === name)!;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => { boot({ realm: R1, computer: 'c1' } as never); resetActionStores(); resetResumeHolds(); });
afterEach(cleanup);

describe('the refusal for an unknown outcome', () => {
  it('is remembered for the run: a detail opened again asks for the tick at once and never sends the plain Resume again', async () => {
    const f = fake([REFUSED]);
    const r = run();
    const mount = () => inRouter(<RunDetail run={r} runs={[r]} makeApi={f.make} manager={held()} adopt={() => {}} />);
    mount();
    await settle();
    press(words('act.resume'));
    fireEvent.click(inDialog(words('resume.confirm')));
    await settle();
    expect(f.acks).toEqual([false]);
    expect(screen.getByText(words('out.unknownOutcome'))).toBeTruthy();
    // The person dismisses the message, and the detail closes and opens again (the action stores are the page's, kept
    // per place and run).
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    await settle();
    cleanup();
    mount();
    await settle();
    press(words('act.resume'));
    expect(screen.getByRole('checkbox', { name: words('ack.tick') })).toBeTruthy();
    fireEvent.click(inDialog(words('ack.confirm')));
    await settle();
    expect(f.acks).toEqual([false]);
  });
});

/** Run `body` while an exiting dialog has one running animation (as closenotice.test.tsx), so it stays in the page. */
async function withExitAnimation(body: () => Promise<void>) {
  let finish: () => void = () => {};
  const finished = new Promise<void>((done) => (finish = done));
  const timeline = typeof DocumentTimeline === 'undefined' ? null : Object.create(DocumentTimeline.prototype);
  const proto = Element.prototype as unknown as { getAnimations?: () => unknown[] };
  const had = Object.prototype.hasOwnProperty.call(proto, 'getAnimations');
  const before = proto.getAnimations;
  proto.getAnimations = function (this: Element) {
    return this.hasAttribute('data-exiting') ? [{ playState: 'running', finished, timeline }] : [];
  };
  try {
    await body();
  } finally {
    await act(async () => { finish(); await new Promise((done) => setTimeout(done, 5)); });
    if (had) proto.getAnimations = before;
    else delete proto.getAnimations;
  }
}
/** The button named `name` in a dialog that is leaving (an earlier closed dialog may still be leaving too). */
const leavingButton = (name: string) => {
  const b = Array.from(document.querySelectorAll('[data-exiting] button')).find((x) => x.textContent === name);
  expect(b).toBeTruthy();
  return b!;
};
const counted = () => {
  const creates: number[] = [];
  const io: NewChatIo = { ...chatIo, create: async (...a: Parameters<NewChatIo['create']>) => { creates.push(1); return chatIo.create(...a); } };
  return { creates, io };
};

describe('the new-chat confirm', () => {
  it('closes when the new chat stops being offered while it is open, ticked, and stays closed until pressed again', async () => {
    const f = fake([BUSY]);
    const r = run({ unknownOutcome: true });
    const resumed = run({ id: 'run-9', resumedFrom: 'run-1', state: 'running', finishedAt: null, step: 'build' });
    let setRuns: (x: Run[]) => void = () => {};
    function Host() {
      const [runs, set] = useState<Run[]>([r]);
      setRuns = set;
      return <RunDetail run={r} runs={runs} makeApi={f.make} manager={held()} newChatIo={chatIo} adopt={() => {}} />;
    }
    inRouter(<Host />);
    await settle();
    // The run's own chat is busy: the new chat is offered (the tick armed the own-chat confirm).
    press(words('act.resume'));
    fireEvent.click(screen.getByRole('checkbox', { name: words('ack.tick') }));
    fireEvent.click(inDialog(words('ack.confirm')));
    await settle();
    expect(f.acks).toEqual([true]);
    press(words('act.newChat'));
    fireEvent.click(screen.getByRole('checkbox', { name: words('ack.tick') }));
    // Another tab's resume of it is listed: the new chat is no longer offered; then the listing no longer has it.
    await act(async () => { setRuns([r, resumed]); });
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // That resume ends before a step: the new chat is offered again, and its confirm stays closed.
    await act(async () => { setRuns([r]); });
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(f.acks).toEqual([true]);
    // Only a fresh press opens it, with its tick empty: nothing can be sent without a fresh tick.
    press(words('act.newChat'));
    const box = screen.getByRole('checkbox', { name: words('ack.tick') }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(inDialog(words('ack.confirm')));
    await settle();
    expect(f.acks).toEqual([true]);
  });

  it('never makes a chat from its closing dialog, also when the new chat is offered again before the dialog has left', async () => {
    const f = fake([BUSY]);
    const { creates, io } = counted();
    const r = run();
    const resumed = run({ id: 'run-9', resumedFrom: 'run-1', state: 'running', finishedAt: null, step: 'build' });
    let setRuns: (x: Run[]) => void = () => {};
    function Host() {
      const [runs, set] = useState<Run[]>([r]);
      setRuns = set;
      return <RunDetail run={r} runs={runs} makeApi={f.make} manager={held()} newChatIo={io} adopt={() => {}} />;
    }
    await withExitAnimation(async () => {
      inRouter(<Host />);
      await settle();
      // The run's own chat is busy: the new chat is offered.
      press(words('act.resume'));
      fireEvent.click(inDialog(words('resume.confirm')));
      await settle();
      expect(f.acks).toEqual([false]);
      press(words('act.newChat'));
      // The new chat stops being offered (the dialog starts to leave), then is offered again while it is still leaving.
      await act(async () => { setRuns([r, resumed]); });
      await settle();
      await act(async () => { setRuns([r]); });
      await settle();
      fireEvent.click(leavingButton(words('newChat.confirm')));
      await settle();
      expect(creates).toEqual([]);
      expect(f.acks).toEqual([false]);
    });
  });
});

describe('the Cancel confirm', () => {
  const running = (o: Partial<Run> = {}) => run({ state: 'running', finishedAt: null, step: 'build', ...o });
  const cancelling = () => {
    const cancels: number[] = [];
    const f = fake();
    const make = (): ActionApi => ({ ...f.make(), cancel: async () => { cancels.push(1); return { ok: true, body: {} }; } });
    return { cancels, make };
  };

  it('closes when Cancel stops being offered while it is open, and stays closed until pressed again', async () => {
    const { cancels, make } = cancelling();
    let setRun: (x: Run) => void = () => {};
    function Host() {
      const [cur, set] = useState<Run>(running());
      setRun = set;
      return <RunDetail run={cur} runs={[cur]} makeApi={make} manager={held()} adopt={() => {}} />;
    }
    inRouter(<Host />);
    await settle();
    press(words('act.cancel'));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    // The run stops by itself: Cancel is no longer offered, so the confirm closes.
    await act(async () => { setRun(running({ state: 'cancelled', finishedAt: 1_700_000_100_000, step: null })); });
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // A later listing shows it running again: Cancel is offered again, and the confirm stays closed.
    await act(async () => { setRun(running()); });
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(cancels).toEqual([]);
    // Only a fresh press opens it, and then it sends.
    press(words('act.cancel'));
    fireEvent.click(inDialog(words('cancel.confirm')));
    await settle();
    expect(cancels).toEqual([1]);
  });

  it('never sends from its closing dialog, also when Cancel is offered again before the dialog has left', async () => {
    const { cancels, make } = cancelling();
    let setRun: (x: Run) => void = () => {};
    function Host() {
      const [cur, set] = useState<Run>(running());
      setRun = set;
      return <RunDetail run={cur} runs={[cur]} makeApi={make} manager={held()} adopt={() => {}} />;
    }
    await withExitAnimation(async () => {
      inRouter(<Host />);
      await settle();
      press(words('act.cancel'));
      await act(async () => { setRun(running({ state: 'cancelled', finishedAt: 1_700_000_100_000, step: null })); });
      await settle();
      await act(async () => { setRun(running()); });
      await settle();
      fireEvent.click(leavingButton(words('cancel.confirm')));
      await settle();
      expect(cancels).toEqual([]);
    });
  });
});

describe('the own-chat Resume confirm', () => {
  it('closes when Resume stops being offered while it is open, ticked, and stays closed until pressed again', async () => {
    const f = fake();
    const r = run({ unknownOutcome: true });
    const resumed = run({ id: 'run-9', resumedFrom: 'run-1', state: 'running', finishedAt: null, step: 'build' });
    let setRuns: (x: Run[]) => void = () => {};
    function Host() {
      const [runs, set] = useState<Run[]>([r]);
      setRuns = set;
      return <RunDetail run={r} runs={runs} makeApi={f.make} manager={held()} adopt={() => {}} />;
    }
    inRouter(<Host />);
    await settle();
    press(words('act.resume'));
    fireEvent.click(screen.getByRole('checkbox', { name: words('ack.tick') }));
    // Another tab's resume of it is listed: Resume is no longer offered, so the armed confirm closes.
    await act(async () => { setRuns([r, resumed]); });
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // That resume ends before a step: Resume is offered again, and the confirm stays closed.
    await act(async () => { setRuns([r]); });
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(f.acks).toEqual([]);
    // Only a fresh press opens it, with its tick empty: nothing is sent without a fresh tick.
    press(words('act.resume'));
    const box = screen.getByRole('checkbox', { name: words('ack.tick') }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(inDialog(words('ack.confirm')));
    await settle();
    expect(f.acks).toEqual([]);
  });

  it('never sends from its closing dialog, also when Resume is offered again before the dialog has left', async () => {
    const f = fake();
    const r = run();
    const resumed = run({ id: 'run-9', resumedFrom: 'run-1', state: 'running', finishedAt: null, step: 'build' });
    let setRuns: (x: Run[]) => void = () => {};
    function Host() {
      const [runs, set] = useState<Run[]>([r]);
      setRuns = set;
      return <RunDetail run={r} runs={runs} makeApi={f.make} manager={held()} adopt={() => {}} />;
    }
    // A browser: the exiting dialog has one running animation, finished when the test says (as closenotice.test.tsx).
    let finish: () => void = () => {};
    const finished = new Promise<void>((done) => (finish = done));
    const timeline = typeof DocumentTimeline === 'undefined' ? null : Object.create(DocumentTimeline.prototype);
    const proto = Element.prototype as unknown as { getAnimations?: () => unknown[] };
    const had = Object.prototype.hasOwnProperty.call(proto, 'getAnimations');
    const before = proto.getAnimations;
    proto.getAnimations = function (this: Element) {
      return this.hasAttribute('data-exiting') ? [{ playState: 'running', finished, timeline }] : [];
    };
    try {
      inRouter(<Host />);
      await settle();
      press(words('act.resume'));
      // Resume stops being offered (the dialog starts to leave), then is offered again while it is still leaving.
      await act(async () => { setRuns([r, resumed]); });
      await settle();
      await act(async () => { setRuns([r]); });
      await settle();
      const leaving = document.querySelector('[data-exiting]');
      expect(leaving).not.toBeNull();
      const confirm = Array.from(leaving!.querySelectorAll('button')).find((b) => b.textContent === words('resume.confirm'));
      expect(confirm).toBeTruthy();
      fireEvent.click(confirm!);
      await settle();
      expect(f.acks).toEqual([]);
    } finally {
      await act(async () => { finish(); await new Promise((done) => setTimeout(done, 5)); });
      if (had) proto.getAnimations = before;
      else delete proto.getAnimations;
    }
  });
});
