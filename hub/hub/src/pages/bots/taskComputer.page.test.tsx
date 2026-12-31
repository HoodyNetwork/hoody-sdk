// Vitest: what a task shows is told where the task runs (kit ChatLinkHost `runs`), on its card among the Bot's messages and in the open
// task: its own computer when that is another one, none while that one is not known, the Bot's when it runs there. The conversation
// itself always lives on the Bot's computer (`chat`).
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import { registerTargets, type Delegate } from './data';
import { TaskAskCard } from './parts/TaskAskCard';
import { TaskView } from './parts/TaskView';

const H = vi.hoisted(() => ({ seen: [] as { chat: unknown; runs?: unknown }[] }));
vi.mock('@kit', async (orig) => ({
  ...(await orig<typeof Kit>()),
  useGo: () => () => undefined,
  useActiveConversationHold: () => ({ source: SOURCE, opening: false }),
  // Its content is the conversation's own matter: only what it is given is looked at.
  ChatLinkHost: ({ value }: { value: { chat: unknown; runs?: unknown }; children?: ReactNode }) => { H.seen.push(value); return null; },
}));
const SNAP = { blocks: [], gates: [], facts: { state: 'loading' } };
const SOURCE = { subscribe: () => () => undefined, snapshot: () => SNAP, watch: () => undefined };

const at = { id: 'c1', project: 'p1', name: 'atlas', server: 'sv1' };
const home = { computer: 'atlas.c1', realm: 'global', at };
const nothing = () => undefined;
const task = (computerId: string): Delegate => ({ sessionId: 's1', title: 'Fix it', state: 'waiting', computerId, model: 'm', waitingOn: null, startedAt: null, asks: [] }) as unknown as Delegate;

const card = (computerId: string) => render(
  <TaskAskCard task={task(computerId)} ask={{ id: 'g1', kind: 'approval', summary: 'bash: ls' }} botName="Chief" after={false} home={home} readOnly={false}
    onOpen={nothing} onGone={nothing} onReady={nothing} onShows={nothing} onNotUsed={nothing} asked={0} />,
);
const view = (computerId: string) => render(
  <TaskView {...({ sessionId: 's1', shown: true, task: task(computerId), lookup: 'found', botName: 'Chief', runsOn: '', chatOn: null, home, aiHref: '', onClose: nothing, onRetry: nothing, now: 0 } as unknown as Parameters<typeof TaskView>[0])} />,
);

describe.each([['the card among the messages', card], ['the open task', view]])('%s', (_name, draw) => {
  beforeEach(() => {
    H.seen = [];
    registerTargets([{ id: 'c1', name: 'atlas', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', name: 'cinder', project_id: 'p2', server_name: 'sv2' }]);
  });
  it.each([['c2', { id: 'c2', project: 'p2', name: 'cinder', server: 'sv2' }], ['c9', null], ['c1', at], ['', at]])('a task on %j', async (id, runs) => {
    const r = draw(id);
    await waitFor(() => expect(H.seen.length).toBeGreaterThan(0));
    expect(H.seen.at(-1)).toMatchObject({ chat: at });
    expect(H.seen.at(-1)!.runs).toEqual(runs);
    r.unmount();
  });
});
