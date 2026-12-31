// After a switch to another realm nothing acts on the computer of the realm left: not while the new realm's list loads, not when it
// fails, not when it has more pages than were read. A computer that both realms hold stays, and so does what is open on it.
// drawn: which computer is shown is decided by effects of the shell's data provider, in the order it draws; no logic test runs them
import '@app/fixtures';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, queryClient, reply, type FixtureAnswer } from '@core';
import { setTarget, subscribe } from '@core/ctx';
import { switchTo } from '@core/realm';
import { containersRoute, snapshot } from '@core/shell';
import { type ShellData, useShellData } from './context';
import { LiveShellData } from './live';

const A = 'aaaaaaaaaaaaaaaaaaaaaaa1', B = 'bbbbbbbbbbbbbbbbbbbbbbb2';
const row = (id: string, realms: string[]) => ({ id, name: id, status: 'running', project_id: 'p1', server_name: 'n1', realm_ids: realms });
const a1 = row('c-a1', [A]), both = row('c-both', [A, B]), b1 = row('c-b1', [B]);
const target = () => snapshot().target?.container.id ?? null;
const calm = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
let data: ShellData;
function Probe() { data = useShellData(); return null; }

/** In realm A on `start`; realm B's list answers as `there` says. */
async function begin(start: ReturnType<typeof row>, there: () => FixtureAnswer): Promise<void> {
  bootFixtureCore({ realm: A, rules: [
    reply(containersRoute, () => there(), { when: () => snapshot().realm === B }),
    reply(containersRoute, answers.ok({ data: { computers: [a1, both] } })),
  ] });
  queryClient.clear();
  chooseComputer(start);
  render(<QueryClientProvider client={queryClient}><LiveShellData><Probe /></LiveShellData></QueryClientProvider>);
  await waitFor(() => expect(data.computers).toHaveLength(2));
  expect(target()).toBe(start.id);
}
/** Switches, and tells every computer that was the target while realm B was the one shown. */
async function toB(): Promise<(string | null)[]> {
  const seen: (string | null)[] = [];
  const off = subscribe(() => { if (snapshot().realm === B && snapshot().switching === null && !(target() === 'c-a1' && seen.length === 0)) seen.push(target()); });
  await act(async () => { expect(await switchTo(B)).toBe(true); });
  await calm();
  off();
  return seen;
}

describe('a switch to a realm that does not hold the computer shown', () => {
  beforeEach(() => queryClient.clear());
  afterEach(() => { cleanup(); setTarget(null); });

  it('while its list loads: none is shown; then one of its own', async () => {
    await begin(a1, () => answers.ok({ data: { computers: [b1] } }, 300));
    expect(await toB()).not.toContain('c-a1');
    expect(target()).toBeNull();
    expect(data.computersRead).toBe('loading');
    await waitFor(() => expect(target()).toBe('c-b1'));
  });
  it('its list failed: none is shown, and the page says that it is not known', async () => {
    await begin(a1, () => answers.refused(400, 'BAD_REQUEST'));
    await toB();
    await waitFor(() => expect(data.computersRead).toBe('unknown'));
    expect(target()).toBeNull();
  });
  it('its list has more pages: never the old one', async () => {
    await begin(a1, () => answers.ok({ data: { computers: [b1], pagination: { totalPages: 3 } } }));
    expect(await toB()).not.toContain('c-a1');
    await calm(200);
    expect(target()).not.toBe('c-a1');
  });
  it('and back: the computer of before is shown again', async () => {
    await begin(a1, () => answers.refused(400, 'BAD_REQUEST'));
    await toB();
    expect(target()).toBeNull();
    await act(async () => { expect(await switchTo(A)).toBe(true); });
    await waitFor(() => expect(target()).toBe('c-a1'));
  });
});

describe('a switch to a realm that holds it too', () => {
  afterEach(() => { cleanup(); setTarget(null); });
  it('keeps it all the while, so nothing open on it goes', async () => {
    await begin(both, () => answers.ok({ data: { computers: [b1, both] } }, 200));
    expect(new Set(await toB())).toEqual(new Set(['c-both']));
    await calm(300);
    expect(target()).toBe('c-both');
  });
  it('and to all realms', async () => {
    await begin(a1, () => answers.ok({ data: { computers: [b1] } }));
    await act(async () => { expect(await switchTo('all')).toBe(true); });
    await calm();
    expect(target()).toBe('c-a1');
  });
});
