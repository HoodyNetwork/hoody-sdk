// The restart in a conversation outlives its own effects: the computer stops answering, the block and the row change places, and what
// came of the press is still said, with the way out.
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import {
  answers, api, bootFixtureCore, computerLifecycleRoute, computerStatsRoute, reply, resetRestarts, RESTART_ASK_MS, RESTART_ENDS_MS, versionRoute, type FixtureAnswer, type Target,
} from '@core';
import { can, type CapFacts } from '@kit/agent/capability';
import type { ConversationSource, ConvSnapshot } from '@kit/agent/source';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../../../shell/context';
import { TermTalk } from '../../one/AgentTalk';
import type { HomeComputer } from './BotSide';
import { UpdateRow, UpdateSide, useUpdate } from './UpdateSide';

const ID = '2'.repeat(24);
const target: Target = { project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: true, lifecycle: 'running' }] };
const TITLE = /Restart atlas to update it/;

let sent: string[];
let down: boolean;
let answer: () => FixtureAnswer;

/** `there`: the page's list has the computer, and it answers. */
function Talk({ wide, there = true }: { wide: boolean; there?: boolean }) {
  const update = useUpdate(there ? { id: ID, name: 'atlas', state: 'running' } : undefined, there ? target : null);
  if (!update) return null;
  return wide ? <UpdateSide update={update} /> : <UpdateRow update={update} />;
}
const drawn = (props: { wide: boolean; there?: boolean }) => <ShellDataProvider value={shell}><Talk {...props} /></ShellDataProvider>;
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const restart = async (): Promise<void> => {
  await userEvent.click(await screen.findByRole('button', { name: 'Restart atlas' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
};

beforeEach(async () => {
  sent = [];
  down = false;
  answer = () => answers.ok({ status: 'success', data: {} });
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answer(); }),
    reply(versionRoute, () => (down ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }))),
    reply(computerStatsRoute, answers.ok({ data: { hoody_programs: { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true } } })),
  ] });
  await api(computerStatsRoute, { params: { id: ID } });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  cleanup();
  resetRestarts();
  vi.useRealTimers();
});

it('a press that waits for the computer stands in the block and in the row, goes on when they change places, and Cancel takes it back', async () => {
  down = true;
  const { rerender } = render(drawn({ wide: true }));
  await restart();
  expect(await screen.findByRole('button', { name: 'Cancel' })).toBeVisible();
  rerender(drawn({ wide: false, there: false }));
  expect(screen.getByText(TITLE)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
  rerender(drawn({ wide: true, there: false }));
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText(TITLE)).toBeNull();
  down = false;
  await later(3 * RESTART_ASK_MS);
  expect(sent).toEqual([]);
});

it('Later holds when the computer goes out of the list and comes back', async () => {
  const { rerender } = render(drawn({ wide: false }));
  await userEvent.click(await screen.findByRole('button', { name: 'Later' }));
  const gone = (): void => expect(screen.queryByText(TITLE)).toBeNull();
  gone();
  for (const there of [false, true]) {
    rerender(drawn({ wide: false, there }));
    gone();
    await later(RESTART_ASK_MS);
    gone();
  }
});

/** A message box with a file of its own, as the terminal's chat gives it. */
function Box() {
  const [files, setFiles] = useState<readonly string[]>([]);
  return <><input aria-label="Message" /><button type="button" onClick={() => setFiles(['notes.md'])}>Attach</button><span>{files.join()}</span></>;
}
const facts: CapFacts = {
  mode: 'read', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const snap: ConvSnapshot = { facts, title: 'Fix it', blocks: [], gates: [], meta: { computer: 'atlas', realm: 'Work', status: 'idle' } };
const source: ConversationSource = {
  kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => snap, subscribe: () => () => {}, watch: () => {}, can: (a) => can(a, facts),
};

it('the terminal’s message box keeps its text, its file and the keyboard when the row comes and goes', async () => {
  const talk = (restarts: Target | null) => (
    <ShellDataProvider value={shell}>
      <TermTalk source={source} pane={null} detailsOpen={false} onDetails={() => {}} composer={<Box />} computer={{ id: ID, name: 'atlas', color: undefined, state: 'running' } as HomeComputer} restarts={restarts} />
    </ShellDataProvider>
  );
  const { rerender } = render(talk(null));
  await userEvent.click(screen.getByRole('button', { name: 'Attach' }));
  const box = screen.getByRole('textbox', { name: 'Message' });
  await userEvent.type(box, 'not sent yet');
  const kept = (): void => {
    expect(screen.getByRole('textbox', { name: 'Message' })).toBe(box);
    expect(box).toHaveFocus();
    expect(box).toHaveValue('not sent yet');
    expect(screen.getByText('notes.md')).toBeVisible();
  };
  expect(screen.queryByText(TITLE)).toBeNull();
  rerender(talk(target));
  expect(await screen.findByText(TITLE)).toBeVisible();
  kept();
  rerender(talk(null));
  await vi.waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
  kept();
});

it('refused: says that nothing changed, with Check again', async () => {
  answer = () => answers.refused(409, 'CONFLICT');
  render(drawn({ wide: false }));
  await restart();
  expect(await screen.findByText(/atlas was not restarted\. Nothing changed\./)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
});

it('sent, and the computer does not come back: the words stay all the while and say so at the end', async () => {
  const { rerender } = render(drawn({ wide: true }));
  await restart();
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
  down = true;
  rerender(drawn({ wide: true, there: false }));
  expect(screen.getByText(TITLE)).toBeVisible();
  await later(2 * RESTART_ENDS_MS);
  expect(await screen.findByText(/atlas hasn't come back yet/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
});
