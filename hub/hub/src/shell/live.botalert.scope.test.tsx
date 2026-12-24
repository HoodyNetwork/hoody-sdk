// The shell scopes the Bot waiting alert by the shown account and realm: a switch of either is a first look, so Bots already
// waiting there never alert (notify/botAlert.test.tsx), and tabs of another account or realm watch for themselves
// (notify/botWatch.test.ts). Here only the watch the shell starts.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as BotWatch from './notify/botWatch';

const world = vi.hoisted(() => ({ watches: [] as string[], ended: [] as string[], seen: { account: null as string | null, realm: '' } }));
vi.mock('./notify/botWatch', async (orig) => ({
  ...(await orig<typeof BotWatch>()),
  startBotWatch: (name: string) => { world.watches.push(name); return () => { world.ended.push(name); }; },
}));

const { bootFixtureCore, queryClient, useCore } = await import('@core');
const { hostEnv } = await import('@core/host-env');
const { LiveShellData } = await import('./live');

function Probe() {
  const c = useCore();
  world.seen = { account: c.account, realm: c.realm };
  return null;
}

describe('LiveShellData Bot waiting alert scope', () => {
  beforeEach(() => {
    queryClient.clear();
    bootFixtureCore({ rules: [] });
    world.watches = [];
    world.ended = [];
  });
  it('watches for the shown account and realm, once, and ends with the shell', async () => {
    const h = render(
      <QueryClientProvider client={queryClient}>
        <LiveShellData>
          <Probe />
        </LiveShellData>
      </QueryClientProvider>,
    );
    await act(async () => {});
    expect(world.seen.account).toBeTruthy();
    expect(world.seen.realm).toBeTruthy();
    const name = `hub-bot-watch:${world.seen.account}:${world.seen.realm}`;
    expect(world.watches).toEqual([name]);
    h.unmount();
    expect(world.ended).toEqual([name]);
  });
  it('where the Hub is no web page (the terminal), nothing watches', async () => {
    const page = vi.spyOn(hostEnv(), 'browserPage', 'get').mockReturnValue(false);
    render(<QueryClientProvider client={queryClient}><LiveShellData><Probe /></LiveShellData></QueryClientProvider>);
    await act(async () => {});
    expect(world.seen.account).toBeTruthy();
    expect(world.watches).toEqual([]);
    page.mockRestore();
  });
});
