// Vitest: a press meant for one request never answers the next one, also when that is a task's. A task's card is drawn anew with a guard of
// its own (parts/TaskAskCard.tsx), so the page tells it that another request stood in its place. Someone presses Deny, nothing seems to
// happen, they press again: by then a task's request can stand there, unseen. Its moment (kit useGateArm, 600 ms) starts when it can be
// answered, however long the place was empty and however late the task's conversation opens.
import { act, isOff, renderPage, screen, userEvent, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { provideActiveConversations, type ActiveConversationProvider, type ActiveSource, type CapFacts, type ConvSnapshot, type GateEntry } from '@kit';
import { withGateArm } from '@kit/agent/gateArm';
import K from '@kit/agent/Conversation.strings.en.json';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotView, Delegate } from './data';
import page from './page';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

// `own`: the Bot's own request waits. `tasks`: the tasks that wait, each with one request named after it.
const W = vi.hoisted(() => {
  const subs = new Set<() => void>();
  return {
    own: true,
    tasks: [] as string[],
    /** The list of tasks is not read yet. */
    unread: false,
    n: 0,
    subs,
    set(own: boolean, tasks: string[]) {
      this.own = own;
      this.tasks = tasks;
      this.n += 1;
      for (const f of [...subs]) f();
    },
  };
});

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const q = real.useQuery<T>(key);
          useSyncExternalStore((f) => { W.subs.add(f); return () => W.subs.delete(f); }, () => W.n);
          if (pageId !== 'bots' || !q.data) return q;
          if (key === 'view') {
            const views = q.data as unknown as Record<string, BotView>;
            const v = views[CHIEF];
            return v && !W.own ? { ...q, data: { ...views, [CHIEF]: { ...v, gate: null } } as unknown as T } : q;
          }
          if (key !== 'delegates') return q;
          if (W.unread) return { ...q, data: undefined, isPending: true } as typeof q;
          const map = q.data as unknown as Record<string, Delegate[]>;
          const row = map[CHIEF]?.find((d) => d.sessionId === 's-wait');
          if (!row) return q;
          return { ...q, data: { ...map, [CHIEF]: W.tasks.map((sid) => ({ ...row, sessionId: sid, title: `Task ${sid}`, asks: [{ id: `gate-${sid}`, kind: 'approval' as const, summary: `bash: run ${sid}` }] })) } as unknown as T };
        },
      };
    },
  };
});

const FACTS: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'confirm', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const gateOf = (sid: string): GateEntry => ({
  key: `gate-${sid}`, ref: { id: `gate-${sid}`, generation: 1 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: `run ${sid}` } },
  helper: false, addressing: false, held: null, decision: null,
});
const snapOf = (sid: string, read: boolean): ConvSnapshot => ({
  facts: read ? FACTS : { ...FACTS, state: 'loading' }, ...(read ? { turnConfirmed: true as const } : {}), title: `Task ${sid}`, blocks: [], gates: read ? [gateOf(sid)] : [],
  meta: { computer: 'atlas', realm: 'Global', status: 'needs' },
});

/** The answers sent to tasks, in order: `<task> <choice>`. */
let answers: string[] = [];
const convs = new Map<string, ConvSnapshot>();
const readers = new Set<() => void>();
const convOf = (sid: string): ConvSnapshot => {
  const has = convs.get(sid) ?? snapOf(sid, false);
  convs.set(sid, has);
  return has;
};
/** A task's conversation is read: its card can be answered from now on. */
const read = (sid: string) => act(() => { convs.set(sid, snapOf(sid, true)); for (const f of [...readers]) f(); });
const provider: ActiveConversationProvider = {
  open: (_account, ref) => ({
    source: {
      kind: 'session', ref, snapshot: () => convOf(ref.sid), subscribe: (f: () => void) => { readers.add(f); return () => { readers.delete(f); }; }, watch: () => {},
      can: () => ({ ok: true }), decide: (_ref: unknown, d: { choice: string }) => { answers.push(`${ref.sid} ${d.choice}`); return new Promise(() => {}); },
      answer: () => new Promise(() => {}), check: () => new Promise(() => {}), send: () => new Promise(() => {}), stop: () => new Promise(() => {}),
      dismissDecision: () => {}, canDismiss: () => false,
    } as unknown as ActiveSource,
    release: () => {},
  }),
};

let now = 0;
let back = () => {};
beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => {
  now = 10_000;
  answers = [];
  convs.clear();
  W.unread = false;
  readers.clear();
  back = withGateArm(600, () => now);
  provideActiveConversations(provider);
});
afterEach(() => { back(); provideActiveConversations(null); });

const button = (label: string) => screen.queryByRole('button', { name: new RegExp(`^${label}`) });
const taskCard = (sid: string) => document.querySelector(`[data-task-ask="${sid}"]`);
/** The page has drawn what it holds (the guard counts from a drawn frame). */
const drawn = () => act(() => new Promise((r) => { window.setTimeout(r, 300); }));
const open = async (own: boolean, tasks: string[], at = '') => {
  W.set(own, tasks);
  await renderPage(page, { state: 'asksThree', path: `/bots?sel=${encodeURIComponent(CHIEF)}${at}` });
};
/** The task's card is there and can be answered. */
const ready = async (sid: string, label: string) => {
  await waitFor(() => { expect(taskCard(sid)).not.toBeNull(); expect(isOff(button(label)!)).toBe(false); });
  await drawn();
};
/** A press in the first moment sends nothing and the card stays; one after it is the answer. */
const firstMomentHolds = async (sid: string, label: string, choice: string) => {
  const before = [...answers];
  now += 100;
  await userEvent.click(button(label)!);
  await drawn();
  expect(answers, 'a press in the first moment').toEqual(before);
  expect(taskCard(sid)).not.toBeNull();
  now += 600;
  await userEvent.click(button(label)!);
  await waitFor(() => { expect(answers, 'a later press').toEqual([...before, `${sid} ${choice}`]); });
};

describe.each([['Deny', K['agent.deny'], 'deny'], ['Allow once', K['agent.allowOnce'], 'once']])('%s on a task\'s request that follows another', (_name, label, choice) => {
  it('the Bot\'s own, answered long before; the task\'s conversation opens late', async () => {
    await open(true, []);
    await waitFor(() => { expect(button(K['agent.deny'])).not.toBeNull(); });
    await userEvent.click(button(K['agent.deny'])!);
    act(() => { W.set(false, []); });
    await waitFor(() => { expect(button(label)).toBeNull(); });
    now += 60_000;
    act(() => { W.set(false, ['one']); });
    await waitFor(() => { expect(taskCard('one')).not.toBeNull(); });
    // The list names it; its conversation is read only much later, and only then can it be answered.
    now += 5_000;
    read('one');
    await ready('one', label);
    await firstMomentHolds('one', label, choice);
  }, 60000);

  it('the Bot\'s own, with nothing between them', async () => {
    await open(true, []);
    await waitFor(() => { expect(button(K['agent.deny'])).not.toBeNull(); });
    now += 5_000;
    read('one');
    act(() => { W.set(false, ['one']); });
    await ready('one', label);
    await firstMomentHolds('one', label, choice);
  }, 60000);

  it('another task\'s, with an empty place between them', async () => {
    await open(false, ['one']);
    read('one');
    await ready('one', label);
    await userEvent.click(button(label)!);
    await waitFor(() => { expect(answers).toEqual([`one ${choice}`]); });
    act(() => { W.set(false, []); });
    await waitFor(() => { expect(taskCard('one')).toBeNull(); });
    now += 60_000;
    read('two');
    act(() => { W.set(false, ['two']); });
    await ready('two', label);
    await firstMomentHolds('two', label, choice);
  }, 60000);
});

it('the very first request on the page, a task\'s, takes an answer at once', async () => {
  await open(false, ['one']);
  read('one');
  await ready('one', K['agent.deny']);
  await userEvent.click(button(K['agent.deny'])!);
  await waitFor(() => { expect(answers).toEqual(['one deny']); });
}, 60000);

describe('the map of the Bot', () => {
  const MAP = '&tab=work&wview=map';
  const box = (sid: string) => screen.queryByRole('link', { name: new RegExp(`Task ${sid}`) });

  it('the request being answered stays when the Bot itself asks too, and when another task does', async () => {
    await open(false, ['one'], MAP);
    read('one');
    await ready('one', K['agent.deny']);
    const card = taskCard('one');
    act(() => { W.set(true, ['two', 'one']); });
    await waitFor(() => { expect(box('two')).not.toBeNull(); });
    await drawn();
    expect(taskCard('one')).toBe(card);
    expect(taskCard('two')).toBeNull();
  }, 60000);

  it('while the list is not read there is no map, and one line says that somebody waits', async () => {
    W.unread = true;
    await open(true, ['one'], MAP);
    await waitFor(() => { expect(document.querySelector('[data-needs-bar]')).not.toBeNull(); });
    act(() => { W.unread = false; W.set(true, ['one']); });
    await waitFor(() => { expect(box('one')).not.toBeNull(); });
    expect(document.querySelector('[data-needs-bar]')).toBeNull();
  }, 60000);
});
