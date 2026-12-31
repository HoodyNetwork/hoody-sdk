// Only the restart can be taken back before it left (changes.ts Leave). Any other change that a person pressed (saving, sending)
// still goes out, once, when the page that pressed is closed while another tab holds the lock, however long that takes.
// drawn: "its page is closed" is only true of a mounted hook that is unmounted.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { defineMutation, queryClient, type MutationResult } from './query';
import { RESTART_FIRST_MS, restartLeave } from './restart';
import { defineRoute } from './routes';
import { boot, deferred, onFetch, R1 } from './test/env';

const save = defineMutation<{ name: string }>(defineRoute<{ ok: boolean }>({ method: 'PATCH', path: '/users/auth/leave-test', scope: 'base', body: ['name'] }), { input: (v) => ({ body: { name: v.name } }) });
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

const realTimeout = globalThis.setTimeout;
/** Real turns: the checksum and the lock take real time, whatever the set clock says. */
const turns = async (): Promise<void> => { for (let i = 0; i < 20; i++) { await new Promise((r) => { realTimeout(r, 5); }); await vi.advanceTimersByTimeAsync(1); } };

afterEach(() => { vi.useRealTimers(); });

it('a save whose page is closed while another tab holds the lock still goes out, once', async () => {
  boot({ realm: R1 });
  queryClient.clear();
  let sent = 0;
  onFetch(() => { sent++; return { status: 200, body: { ok: true } }; });
  const gate = deferred();
  void navigator.locks.request('hub_changes', () => gate.p);
  // Set before the press: a clock that would take it back, armed at the press as the restart's is, has to run out here.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const page = renderHook(() => save.use(), { wrapper });
  let answer!: Promise<MutationResult<unknown>>;
  await act(async () => { answer = page.result.current.run({ name: 'a' }); await turns(); });
  expect(sent).toBe(0);
  page.unmount();
  vi.advanceTimersByTime(6 * 60_000);
  await turns();
  expect(sent).toBe(0);
  gate.res();
  await turns();
  expect((await answer).outcome).toBe('done');
  expect(sent).toBe(1);
});

it.each(['its page is closed', 'two minutes have passed', 'nothing happens'])("a restart from the computer's menu waits for the lock and %s: only the last one goes out", async (what) => {
  boot({ realm: R1 });
  queryClient.clear();
  let sent = 0;
  onFetch(() => { sent++; return { status: 200, body: { ok: true } }; });
  const gate = deferred();
  void navigator.locks.request('hub_changes', () => gate.p);
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const page = renderHook(() => save.use(), { wrapper });
  const closed = new AbortController();
  const press = restartLeave(closed.signal);
  let answer!: Promise<MutationResult<unknown>>;
  await act(async () => { answer = page.result.current.run({ name: 'a' }, press.leave); await turns(); });
  if (what === 'its page is closed') { closed.abort(); page.unmount(); }
  if (what === 'two minutes have passed') vi.advanceTimersByTime(RESTART_FIRST_MS);
  gate.res();
  await act(turns);
  const goes = what === 'nothing happens';
  expect(await answer).toMatchObject(goes ? { outcome: 'done' } : { outcome: 'not_sent', error: { code: 'NOT_SENT' } });
  expect(sent).toBe(goes ? 1 : 0);
  press.end();
});

it('nothing but the restart takes a press back', () => {
  const src = join(__dirname, '..');
  const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).sort();
  const having = (what: RegExp) => files.filter((f) => what.test(readFileSync(join(src, f), 'utf8')));
  expect(having(/import [^;]*\bLeave\b[^;]*from '[^']*\/changes'/)).toEqual(['core/query.ts', 'core/restart.ts']);
  expect(having(/\bwithdrawn(: true|\s*=\s*true)/)).toEqual(['core/restart.ts']);
});
