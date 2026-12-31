// Restart on the Computers page asks what works on the computer at the address its own row has, and calls it by its name, also when the
// shell's list does not hold it. A computer made without the Hoody Kit has no agent: nothing is asked and nothing is said.
// drawn: which address is asked, and by what name, is decided where the page hands its own row to the kit's question
import { act, cleanup, render, screen, within } from '@app/testing';
import { answers, bootFixtureCore, botsListRoute, chatListRoutes, reply } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { computers } from './fixtures';
import { StopConfirm } from './parts/Dialogs';

const row = { ...computers.find((c) => c.name === 'atlas')!, id: '7'.repeat(24), project_id: '8'.repeat(24), server_name: 'sg-7', name: 'far-away' };
const none = { items: [], meta: { total: 0 } };
let asked: string[];
let fails: boolean;

async function restart(c: typeof row) {
  const answer = (which: string) => () => { asked.push(which); return fails ? answers.refused(500, 'SERVER_ERROR') : answers.ok(none); };
  await bootFixtureCore({ rules: [reply(botsListRoute, answer('bots')), reply(chatListRoutes.sessions, answer('chats'))] });
  render(<StopConfirm c={c} op="restart" onClose={() => undefined} onConfirm={() => undefined} />);
  return screen.findByRole('alertdialog', { name: 'Restart far-away?' });
}
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => { asked = []; fails = false; vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('a computer that only the page knows is asked, and nothing is said when nothing works there', async () => {
  const box = await restart(row);
  await vi.waitFor(() => expect([...asked].sort()).toEqual(['bots', 'chats']));
  await later(3_000);
  expect(within(box).queryByText(/can't tell/)).toBeNull();
});

it('when it can\'t be told, the line has the computer\'s own name', async () => {
  fails = true;
  const box = await restart(row);
  expect(await within(box).findByText("The Hub can't tell what is working on far-away right now.")).toBeVisible();
});

it('without the Hoody Kit nothing is asked and nothing is said', async () => {
  fails = true;
  const box = await restart({ ...row, hoody_kit: false });
  await later(3_000);
  expect(asked).toEqual([]);
  expect(within(box).queryByText(/can't tell/)).toBeNull();
});
