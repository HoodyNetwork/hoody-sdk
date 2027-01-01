// Many computers of an account give no answer, and each is asked again and again. What reads the shell is not drawn for that: only what
// draws a computer's dot is, and only when a computer falls silent or answers, not each time it is asked again.
import '@app/fixtures'; // the shell reads the chats of the computers that run (waitingChats.ts)
import { QueryClientProvider, type Query } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answers, bootFixtureCore, computerStatsRoute, fixtureWorld, queryClient, reply, useNewVersion } from '@core';
import { containersRoute } from '@core/shell';
import { useComputerLight, useShellData, type ShellData } from './context';
import { LiveShellData } from './live';

const realm = fixtureWorld.realms[0]!.id;
const IDS = ['a', 'b', 'c'].map((x) => x.repeat(24));
const rows = IDS.map((id, i) => ({ id, name: `computer-${i}`, status: 'running', project_id: 'f'.repeat(24), server_name: 'node-1', realm_ids: [realm] }));

const values = new Set<ShellData>();
/** The fields of the shell data that were made anew since it was given so many times. */
const changedSince = (n: number): string[] => {
  const all = [...values].slice(n - 1);
  return all.slice(1).flatMap((now, i) => (Object.keys(now) as (keyof ShellData)[]).filter((k) => typeof now[k] !== 'function' && now[k] !== all[i]![k]));
};
let lights = 0;
function Shell() {
  values.add(useShellData());
  return null;
}
function Dots() {
  const lightOf = useComputerLight();
  lights++;
  return <p data-testid="dots">{IDS.map((id) => lightOf('running', id)).join(' ')}</p>;
}
const dots = () => screen.getByTestId('dots').textContent;

/** The read of one computer's Bots. */
const readOf = (id: string): Query => queryClient.getQueryCache().getAll().find((q) => q.queryKey.includes('computerBots') && JSON.stringify(q.queryKey).includes(id))!;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
/** Everything else the shell reads has answered (what is owed, the notices): nothing but the silent ones can change its data now. */
async function calm(): Promise<void> {
  await waitFor(() => expect([...values].at(-1)?.bellCounting).toBe(false), { timeout: 10_000 });
  for (let was = -1; was !== values.size;) { was = values.size; await act(async () => { await new Promise((r) => setTimeout(r, 300)); }); }
}
/** It is asked and gives no answer. `between`: while it is still being asked. */
async function noAnswer(id: string, between?: () => void): Promise<void> {
  let fail = (_: Error): void => undefined;
  const asked = readOf(id).fetch({ ...readOf(id).options, retry: false, queryFn: () => new Promise((_, no) => { fail = no; }) }).catch(() => undefined);
  await settle();
  between?.();
  fail(new Error('no answer'));
  await asked;
  await settle();
}

beforeEach(() => { queryClient.clear(); values.clear(); lights = 0; });
afterEach(cleanup);

it('computers that fall silent, and are asked again, change their own dots and not the data of the shell', async () => {
  bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: rows } }))] });
  render(<QueryClientProvider client={queryClient}><LiveShellData><Shell /><Dots /></LiveShellData></QueryClientProvider>);
  await waitFor(() => expect(readOf(IDS[2]!)).toBeTruthy());
  await settle();
  for (const id of IDS) await noAnswer(id);
  await waitFor(() => expect(dots()).toBe('silent silent silent'));
  await calm();

  const before = values.size, drawn = lights;
  for (const id of IDS) await noAnswer(id, () => {
    expect(readOf(id).state.status).toBe('pending');
    expect(dots()).toBe('silent silent silent');
  });
  expect(changedSince(before)).toEqual([]);
  expect(lights).toBe(drawn);
});

it('one that falls silent draws its dot, and the data of the shell stays the same', async () => {
  bootFixtureCore({ rules: [reply(containersRoute, answers.ok({ data: { computers: rows } }))] });
  render(<QueryClientProvider client={queryClient}><LiveShellData><Shell /><Dots /></LiveShellData></QueryClientProvider>);
  await waitFor(() => expect(readOf(IDS[2]!)).toBeTruthy());
  for (const id of IDS.slice(0, 2)) await noAnswer(id);
  await waitFor(() => expect(dots()).toMatch(/^silent silent /));
  await calm();
  const before = values.size;
  await noAnswer(IDS[2]!);
  await waitFor(() => expect(dots()).toBe('silent silent silent'));
  expect(changedSince(before)).toEqual([]);
});

it('a computer that answers again after a silence is asked when it started: it may have been restarted from elsewhere', async () => {
  let started_at = '2024-12-24T10:00:00Z', reads = 0;
  bootFixtureCore({ rules: [
    reply(containersRoute, answers.ok({ data: { computers: rows } })),
    reply(computerStatsRoute, () => { reads++; return answers.ok({ data: { started_at, started_at_exact: true } }); }),
  ] });
  function Since() { return <p data-testid="since">{useNewVersion(IDS[0], true).fact?.started ?? 'not known'}</p>; }
  render(<QueryClientProvider client={queryClient}><LiveShellData><Since /><Dots /></LiveShellData></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('since').textContent).toBe(started_at), { timeout: 10_000 });
  await waitFor(() => expect(readOf(IDS[0]!)).toBeTruthy());
  await noAnswer(IDS[0]!);
  await waitFor(() => expect(dots()).toMatch(/^silent /));
  const old = started_at, before = reads;
  started_at = '2024-12-24T11:30:00Z';
  expect(screen.getByTestId('since').textContent).toBe(old);
  await act(async () => { queryClient.setQueryData(readOf(IDS[0]!).queryKey, { items: [], bots: [], suspended: 0, hasMore: false, counted: true }); });
  await waitFor(() => expect(dots()).not.toMatch(/^silent /));
  await waitFor(() => expect(screen.getByTestId('since').textContent).toBe(started_at), { timeout: 10_000 });
  expect(reads).toBe(before + 1);
});
