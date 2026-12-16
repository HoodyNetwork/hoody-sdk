// tell(): what a write answered, said once. A second-factor prompt the person closed is no failure: no toast at all.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import type { WriteResult } from './data';
import { tell } from './parts/common';

const log = vi.hoisted(() => ({ shown: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return {
    ...m,
    showToast: (c: { title: string }) => {
      log.shown.push(c.title);
      return 'toast-1';
    },
    showErrorToast: (title: string) => {
      log.shown.push(title);
      return 'toast-2';
    },
  };
});

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 5));
  boot();
  log.shown.length = 0;
});

const t = ((k: string) => k) as unknown as Parameters<typeof tell>[0];
const failed = (extra: Partial<WriteResult>): WriteResult => ({ outcome: 'failed', data: undefined, status: 0, ...extra }) as WriteResult;

describe('tell', () => {
  it('a cancelled second-factor prompt shows no toast and reports not done; a real refusal still says so', () => {
    expect(tell(t, "Couldn't create this address", failed({ cancelled: true }))).toBe(false);
    expect(log.shown).toEqual([]);
    expect(tell(t, "Couldn't create this address", failed({ status: 500 }))).toBe(false);
    expect(log.shown).toEqual(["Couldn't create this address"]);
  });
});
