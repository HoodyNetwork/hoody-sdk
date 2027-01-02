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
/** The computer runs the version before the newest. */
let old: boolean;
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
  old = true;
  answer =() => answers.ok({ status: 'success', data: {} });
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answer(); }),
    reply(versionRoute, () => (down ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }))),
    reply(computerStatsRoute, () => answers.ok({ data: { hoody_programs: { running_version: old ? '20261224-101112' : '20261228-124500', available_version: '20261228-124500', update_ready: old } } })),
  ] });
  await api(computerStatsRoute, { params: { id: ID } });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
/** The window's width, as the kit's phone question reads it (kit/overlays/shared.ts PHONE_QUERY). */
let width: number | null = null;
const asked = new Set<() => void>(), ownMedia = window.matchMedia;
function windowIs(px: number): void {
  width = px;
  window.matchMedia = ((q: string) => ({
    get matches() { return q === '(width < 600px)' && width !== null && width < 600; },
    media: q, onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    addEventListener: (_: string, fn: () => void) => { asked.add(fn); }, removeEventListener: (_: string, fn: () => void) => { asked.delete(fn); },
  })) as unknown as typeof window.matchMedia;
}
/** The computer is silent for longer than core needs to call it down. */
const goesDown = async (): Promise<void> => { down = true; await later(3 * RESTART_ASK_MS); };
/** It answers again with the new version, and the clock goes on until that is seen. */
async function comesBack(seen: () => boolean): Promise<void> {
  down = false;
  old = false;
  for (let i = 0; i < 20 && !seen(); i++) await later(500);
  expect(seen()).toBe(true);
}
const turnTo = (px: number): void => act(() => { width = px; for (const fn of [...asked]) fn(); });
afterEach(() => {
  cleanup();
  window.matchMedia = ownMedia;
  asked.clear();
  resetRestarts();
  vi.useRealTimers();
});

it('with little room the restart is one line with its way out, and the keyboard goes to it from the button that is gone', async () => {
  down = true;
  const Short = () => { const update = useUpdate({ id: ID, name: 'atlas', state: 'running' }, target); return update && <UpdateRow update={update} short />; };
  render(<ShellDataProvider value={shell}><Short /></ShellDataProvider>);
  await restart();
  const box = await screen.findByRole('group', { name: 'Waiting for atlas' });
  expect(box).toHaveAttribute('data-form', 'short');
  expect(within(box).getByRole('button', { name: 'Cancel' })).toBeVisible();
  await later(500);
  expect(box.contains(document.activeElement)).toBe(true);
});

it('on a phone the notice stays a line: its words say how far it is, Cancel takes the press back, and it goes when the computer is back', async () => {
  windowIs(390);
  down = true;
  render(drawn({ wide: false }));
  await restart();
  expect(await screen.findByRole('button', { name: 'Cancel' })).toBeVisible();
  expect(screen.getByText(TITLE)).toBeVisible();
  expect(screen.queryByRole('group', { name: /atlas/ })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(await screen.findByRole('button', { name: 'Restart atlas' })).toBeVisible();
  down = false;
  await restart();
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
  await goesDown();
  expect(screen.getByText(TITLE)).toBeVisible();
  await comesBack(() => screen.queryByText(TITLE) === null);
  // Nothing asks for the same restart again.
  await later(120_000);
  expect(screen.queryByText(TITLE)).toBeNull();
});

it('on a phone, when somebody else changes the computer and it stays silent, the line does not say that nothing was sent', async () => {
  windowIs(390);
  answer = () => answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS');
  render(drawn({ wide: false }));
  await restart();
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
  down = true;
  for (let i = 0; i < 60 && !screen.queryByText(/hasn't come back yet/); i++) await later(RESTART_ASK_MS);
  expect(screen.getByText(/hasn't come back yet/)).toBeVisible();
  expect(screen.queryByText(/Nothing was sent/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
});

it.each([[599, false], [600, true]])('at %i px the drawn computer: %s', async (px, box) => {
  windowIs(px);
  down = true;
  render(drawn({ wide: false }));
  await restart();
  expect(await screen.findByRole('button', { name: 'Cancel' })).toBeVisible();
  expect(screen.queryAllByRole('group', { name: 'Waiting for atlas' })).toHaveLength(box ? 1 : 0);
  expect(screen.queryAllByText(TITLE)).toHaveLength(box ? 0 : 1);
});

it('a phone that is turned while the computer restarts changes the line for the box and back, sends nothing twice, and leaves neither behind', async () => {
  const line = (n: number): void => { expect(screen.queryAllByText(TITLE)).toHaveLength(n); expect(screen.queryAllByRole('group', { name: /atlas/ })).toHaveLength(1 - n); };
  windowIs(390);
  down = true;
  render(drawn({ wide: false }));
  await restart();
  await screen.findByRole('button', { name: 'Cancel' });
  line(1);
  turnTo(844);
  line(0);
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
  turnTo(390);
  line(1);
  down = false;
  await later(2 * RESTART_ASK_MS);
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
  await goesDown();
  line(1);
  turnTo(844);
  line(0);
  await comesBack(() => screen.queryByRole('group', { name: /atlas is (back|up to date)/ }) !== null);
  // Turned back while the good end still stands: it goes at once, and does not come again.
  for (const px of [390, 844]) {
    turnTo(px);
    await later(500);
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.queryByRole('group', { name: /atlas/ })).toBeNull();
  }
  await later(120_000);
  expect(screen.queryByText(TITLE)).toBeNull();
  expect(sent).toEqual(['restart']);
});

it('a press that waits for the computer stands in the block and in the row, goes on when they change places, and Cancel takes it back', async () => {
  down = true;
  const { rerender } = render(drawn({ wide: true }));
  await restart();
  expect(await screen.findByRole('button', { name: 'Cancel' })).toBeVisible();
  // The title says what happens now, no longer what was asked.
  expect(screen.queryByText(TITLE)).toBeNull();
  expect(screen.getByRole('group', { name: 'Waiting for atlas' })).toBeVisible();
  rerender(drawn({ wide: false, there: false }));
  expect(screen.getByRole('group', { name: 'Waiting for atlas' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
  rerender(drawn({ wide: true, there: false }));
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText(TITLE)).toBeNull();
  expect(screen.queryByRole('group', { name: /atlas/ })).toBeNull();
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
  expect(await screen.findByRole('group', { name: 'atlas was not restarted' })).toHaveTextContent('Nothing changed.');
  expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
});

it('goes through its steps without a button once it is sent, says that it is back, and then the box is gone for good', async () => {
  let done = false;
  answer = () => ({ ...answers.ok({ status: 'success', data: {} }), delayMs: 4_000 });
  render(drawn({ wide: true }));
  await restart();
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
  const now = (name: string) => screen.getByRole('group', { name });
  expect(within(now('Restarting atlas')).queryByRole('button')).toBeNull();
  expect(within(now('Restarting atlas')).getAllByRole('listitem').map((x) => x.getAttribute('aria-current'))).toEqual([null, 'step', null]);
  down = true;
  old = false;
  // The answer, and then silent for longer than core needs to call it down.
  await later(4_000 + 3 * RESTART_ASK_MS);
  expect(within(now('Starting atlas')).getAllByRole('listitem').map((x) => x.getAttribute('aria-current'))).toEqual([null, null, 'step']);
  down = false;
  for (let i = 0; i < 20 && !done; i++) { await later(500); done = screen.queryByRole('group', { name: /atlas is (back|up to date)/ }) !== null; }
  expect(done).toBe(true);
  await later(3_500);
  expect(screen.queryByRole('group', { name: /atlas/ })).toBeNull();
  // It runs the new version now: nothing asks for the same restart again.
  await later(120_000);
  expect(screen.queryByText(TITLE)).toBeNull();
});

it('in the row of a phone: from the question to the wait, with the keyboard in it, whatever the row looked like before', async () => {
  down = true;
  render(drawn({ wide: false }));
  // A phone may show a short notice first: its button opens the same question.
  await restart();
  const box = await screen.findByRole('group', { name: 'Waiting for atlas' });
  expect(screen.queryByRole('button', { name: 'Later' })).toBeNull();
  expect(screen.queryByText(TITLE)).toBeNull();
  await later(500);
  expect(box).toHaveFocus();
  down = false;
  await later(2 * RESTART_ASK_MS);
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
  expect(within(screen.getByRole('group', { name: /atlas/ })).queryByRole('button')).toBeNull();
});

it('sent, and the computer does not come back:the words stay all the while and say so at the end', async () => {
  const { rerender } = render(drawn({ wide: true }));
  await restart();
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
  down = true;
  rerender(drawn({ wide: true, there: false }));
  expect(screen.getByRole('group', { name: /atlas/ })).toBeVisible();
  await later(2 * RESTART_ENDS_MS);
  expect(await screen.findByRole('group', { name: "atlas isn't back yet" })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
});
