// A browser an agent works in never says "Free". The browser's own answer does not know our agent (it counts only programs that stay
// connected), so by that answer alone the page would say "Free" while the agent types.
import { render, screen, waitFor } from '@app/testing';
import { answers, bootFixtureCore, chatListRoutes, fixtureWorld, queryClient, reply } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the reads, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import type { ConvBlock } from '@kit/agent/source';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useDoing } from '../farm';
import { doingOf, machine, selection, statusOf } from '../logic';
import { setAtWork } from './atWork';
import { useWorkers, type Worker } from './workers';
import { stepsNow, tellNow, useAtWork, useLookAtWork, useSayWork } from './working';

// granite: the sample gives its browser no agent of its own.
const computer = machine(fixtureWorld.computer('granite'))[0]!;
const at = { computer, index: 1 };
const session = statusOf({
  state: 'running', routed: true, attached: false, tabs: 1, browserName: 'chromium', instanceGeneration: 'gen_0123456789abcdef', uptimeSec: 25,
  headless: false, handoff: null, cdpUrl: null, idle: { maxIdleMinutes: 60, held: false, cdpClients: 0, remainingSec: 3590 },
}, 1);
const row = { ...at, available: true, entry: { ...at, session } };
const worker: Worker = { sid: 's-1', computer: 'granite', realm: fixtureWorld.realms[0]!.id, id: computer.id, name: 'Fill in the form', at: 1 };
const steps = (n: number) => ({ k: 'steps', key: 's', label: '', state: 'ok', rows: Array.from({ length: n }, (_, i) => ({ id: String(i), kind: i === 0 ? 'note' : 'tool' })) }) as unknown as ConvBlock;
const user = { k: 'user', key: 'u', text: 'Go on', at: 1 } as unknown as ConvBlock;

let state = 'idle';
beforeEach(() => {
  setAtWork(new Map());
  bootFixtureCore({ realm: 'all', rules: [reply(chatListRoutes.sessions, () => answers.ok({ items: [{ id: 's-1', realm: worker.realm, name: 'Fill in the form', state, cwd: '/' }], meta: { total: 1 } }))] });
});
afterEach(() => setAtWork(new Map()));

type Shown = { side?: string; blocks?: ConvBlock[] };
const Says = (p: Shown) => <QueryClientProvider client={queryClient}><Row {...p} /></QueryClientProvider>;
function Row({ side, blocks }: Shown) {
  const workers = useWorkers();
  useAtWork([at]);
  useLookAtWork([at]);
  const now = useDoing()(row);
  return <><button type="button" onClick={() => workers.keep([row as never], worker)}>give</button>{side !== undefined && <Side state={side} blocks={blocks ?? []} />}<p>{`${now.who}: ${now.words}`}</p></>;
}
function Side({ state: now, blocks }: { state: string; blocks: ConvBlock[] }) { useSayWork(worker, now, blocks); return null; }
const give = () => screen.getByRole('button', { name: 'give' }).click();

it('counts the steps after the last thing the person wrote, and no notes', () => {
  expect(stepsNow([user, steps(9), user, steps(3), steps(2)])).toBe(3);
  expect(stepsNow([])).toBe(0);
});

it('the open chat says it at once, with its name and its step, and that it is over', async () => {
  const { rerender } = render(<Says side="running" blocks={[user, steps(4)]} />);
  expect(doingOf(row)).toBe('free');
  give();
  await waitFor(() => expect(screen.getByText('Fill in the form works in it: At work, step 3')).toBeVisible());
  expect(doingOf(row)).toBe('works');
  rerender(<Says side="idle" blocks={[user, steps(4)]} />);
  await waitFor(() => expect(doingOf(row)).toBe('free'));
});

it('after Give back an agent that rests is told, one that noticed by itself is not', () => {
  const now = { state: 'idle', steps: 4, from: null, canSend: true };
  expect(tellNow(now)).toBe('send');
  // Not lost when nothing can be sent yet or the chat still loads.
  expect(tellNow({ ...now, canSend: false })).toBe('later');
  expect(tellNow({ ...now, state: undefined })).toBe('later');
  expect(tellNow({ ...now, state: 'running', from: 4 })).toBe('later');
  // Its turn ended without another step, or with one.
  expect(tellNow({ ...now, from: 4 })).toBe('send');
  expect(tellNow({ ...now, from: 3 })).toBe('no');
});

it('called by somebody the page does not know: not free for a minute', () => {
  const used = (ago: number) => ({ ...row, entry: { ...row.entry, checked: 1_000_000, used: 1_000_000 - ago * 1000 } });
  expect(doingOf(used(5))).toBe('works');
  expect(doingOf(used(59))).toBe('works');
  expect(doingOf(used(60))).toBe('free');
});

it('without the chat open the list of chats says it; a person who has the browser comes before', async () => {
  state = 'running';
  render(<Says />);
  give();
  await waitFor(() => expect(screen.getByText('Fill in the form works in it: At work')).toBeVisible());
  const hand = { id: 'h', challenge: false, approval: false, private: true, expires: 1, tab: 1 };
  expect(doingOf({ ...row, entry: { ...row.entry, session: { ...session, handoff: hand } } })).toBe('waits');
  expect(selection(row.entry)).toBe(selection(at));
});
