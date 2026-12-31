// A sample refusal keeps its own reason on the way to the page, as a live one does: without it every sample of a refused
// chat app token showed only "The change wasn't made".
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fixtureSource, fixtureStore, loadFixtures } from './fixtures';

const before = fixtureStore.get();
beforeAll(async () => { await loadFixtures('bots'); }, 120_000);
afterAll(() => fixtureStore.set(before));

const client = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

describe('a refused sample change', () => {
  it.each([
    ['unauthorized', 'channel_credentials_invalid'],
    ['unreachable', 'channel_credentials_invalid'],
    ['webhook_set', 'channel_conflict'],
    ['bot_paused', 'channel_conflict'],
  ])('%s: its code and its reason both arrive', async (reason, code) => {
    act(() => fixtureStore.set({ state: `appRefused_${reason}`, latency: 'instant' }));
    const { result, unmount } = renderHook(() => fixtureSource('bots').useMutation<unknown>('channelChange'), { wrapper });
    let got: unknown;
    await act(async () => { got = await result.current.mutateAsync(); });
    expect(got).toEqual({ outcome: 'failed', code, details: { kind: 'telegram', reason } });
    unmount();
  });
});
