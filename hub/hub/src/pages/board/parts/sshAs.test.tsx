// Vitest: one question for each chosen computer, and an answer that is never older than the choice (sshAs.ts).
import { StrictMode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';

const asked: Array<{ readonly id: string; readonly say: (own: boolean) => void }> = [];
vi.mock('@core', async (original) => ({
  ...(await original<typeof import('@core')>()),
  boardSend: (_p: unknown, _m: string, _path: string, o: { target: unknown }) => new Promise((done) => {
    asked.push({ id: JSON.stringify(o.target), say: (own) => done({ features: { ssh_user_switch: own } }) });
  }),
}));
const { useSshAs } = await import('./sshAs');

const at = (id: string) => ({ id, name: id, project_id: 'p1', server_name: 's1', status: 'running' }) as unknown as BoardComputer;
const show = (first: BoardComputer | null) => renderHook(({ c }: { c: BoardComputer | null }) => useSshAs(c), { initialProps: { c: first }, wrapper: StrictMode });
const say = (i: number, own: boolean) => act(async () => { asked[i]!.say(own); await Promise.resolve(); });
beforeEach(() => { asked.length = 0; });

it('asks once, and says no until the answer is there', async () => {
  const { result } = show(at('a'));
  expect(asked).toHaveLength(1);
  expect(result.current.own).toBe(false);
  await say(0, true);
  expect(result.current.own).toBe(true);
  expect(await result.current.ask()).toBe(true);
});

it('a computer that stopped and runs again is asked again, and its old answer no longer counts', async () => {
  const { result, rerender } = show(at('a'));
  await say(0, true);
  rerender({ c: null });
  expect(result.current.own).toBe(false);
  expect(await result.current.ask()).toBe(false);
  rerender({ c: at('a') });
  expect(asked).toHaveLength(2);
  expect(result.current.own).toBe(false);
  await say(1, false);
  expect(result.current.own).toBe(false);
});

it('another computer and back: neither the first answer nor the other one counts', async () => {
  const { result, rerender } = show(at('a'));
  await say(0, true);
  rerender({ c: at('b') });
  expect(result.current.own).toBe(false);
  rerender({ c: at('a') });
  expect(asked).toHaveLength(3);
  await say(1, true);
  expect(result.current.own).toBe(false);
  await say(2, true);
  expect(result.current.own).toBe(true);
});
