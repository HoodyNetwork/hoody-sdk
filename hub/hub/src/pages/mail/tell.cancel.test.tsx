// tell(): what a write answered, said once. A second-factor prompt the person closed is no failure: no toast at all.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { CoreQueryProvider } from '@core';
import { bump, capture } from '@core/ctx';
import { boot } from '@core/test/env';
import { useWrite, type WriteResult } from './data';
import { tell } from './parts/common';

const log = vi.hoisted(() => ({ shown: [] as string[], checks: [] as unknown[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return {
    ...m,
    showToast: (c: { title: string }) => {
      log.shown.push(c.title);
      return 'toast-1';
    },
    showErrorToast: (title: string, _error: unknown, o?: { check?: { from?: unknown } }) => {
      log.shown.push(title);
      if (o?.check) log.checks.push(o.check.from);
      return 'toast-2';
    },
  };
});

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 5));
  boot();
  log.shown.length = 0;
  log.checks.length = 0;
});

const t = ((k: string) => k) as unknown as Parameters<typeof tell>[0];
const failed = (extra: Partial<WriteResult>): WriteResult => ({ outcome: 'failed', data: undefined, status: 0, ...extra }) as WriteResult;

describe('tell', () => {
  it('Check again belongs to the realm the change was pressed in: it is handed on with the message', () => {
    const from = capture();
    const pending = failed({ outcome: 'pending' as WriteResult['outcome'], from });
    tell(t, 'Not saved', pending, async () => true);
    expect(log.checks).toEqual([from]);
  });

  it('a change of a mailbox belongs to the realm of its press, also when that was left before its answer; one of the whole account to every realm', async () => {
    const said = async (key: string, vars: object) => {
      const w = renderHook(() => useWrite<object>(key), { wrapper: ({ children }) => <CoreQueryProvider>{children}</CoreQueryProvider> });
      const pressedIn = capture();
      let r: WriteResult | undefined;
      await act(async () => {
        const going = w.result.current.run(vars);
        bump('switch');
        r = await going;
      });
      w.unmount();
      return { from: r!.from, pressedIn };
    };
    const mailbox = await said('mailboxRemove', { id: 'mb-1' });
    expect(mailbox.from).toEqual(mailbox.pressedIn);
    expect((await said('domainCheck', { id: 'd-1', before: null })).from).toBe('any');
  });

  it('a cancelled second-factor prompt shows no toast and reports not done; a real refusal still says so', () => {
    expect(tell(t, "Couldn't create this address", failed({ cancelled: true }))).toBe(false);
    expect(log.shown).toEqual([]);
    expect(tell(t, "Couldn't create this address", failed({ status: 500 }))).toBe(false);
    expect(log.shown).toEqual(["Couldn't create this address"]);
  });
});
