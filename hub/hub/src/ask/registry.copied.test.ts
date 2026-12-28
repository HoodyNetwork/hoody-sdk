// Through the real registry, as the AI page opens a chat: a browser copy of its messages reaches the chat's engine, so a 404 of the saved
// history alone (the session answers) does not close it. Without a copy it stays closed, as a new Bot nobody has spoken to must.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type * as Cache from './transcriptCache';

const cache = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('./transcriptCache', async (orig) => ({ ...(await orig<typeof Cache>()), readCached: cache.read }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const { FakeAgent } = await import('./fake');
  const { realClock } = await import('./engine');
  return {
    ...real,
    liveIO: (t: { container: { id: string } }) => {
      const g = globalThis as { __fake?: InstanceType<typeof FakeAgent> };
      g.__fake ??= new FakeAgent({ account: '64f0c0ffee0000000000c0de', pace: 10, realms: ['f1f1f1f1f1f1f1f1f1f1f1f1'] }, realClock);
      return real.withFixtureDest(g.__fake, t.container.id);
    },
  };
});

import './data';
import { computerHandle } from '@core';
import { setProxyDomain } from '../core/hosts';
import { ACCOUNT, REALM, slot, world, type World } from './accept/env';

const AT = { project: slot.project, id: slot.computer, name: 'atlas' };
const HANDLE = computerHandle(AT);
const NONE = { status: 404, code: 'not_found', message: 'session transcript not found' };
const copyOf = (sid: string) => ({ blocks: [], at: 1234, transcript: {
  session_id: sid, after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1],
  messages: [{ role: 'user', blocks: [{ kind: 'text', text: 'First words' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: 'First answer.' }] }],
} });

let w: World | null = null;
beforeAll(async () => { await import('./source'); }, 180_000);
afterEach(async () => {
  (await import('./registry')).resetRegistryForTests();
  vi.restoreAllMocks();
  setProxyDomain(null);
  w?.dispose();
  w = null;
  delete (globalThis as { __fake?: unknown }).__fake;
});

async function page(copy: boolean) {
  w = world();
  const R = await import('./registry');
  const { askConversations } = await import('./source');
  cache.read.mockResolvedValue(null);
  R.openRef(ACCOUNT, { computer: HANDLE, realm: REALM, sid: 'warm' }, AT)?.release();
  const agent = (globalThis as any).__fake;
  const { session_id: sid } = (await agent.create({ realm: REALM, computer: slot.computer }, 'k-copied', REALM)) as { session_id: string };
  agent.transcript = () => Promise.reject(NONE);
  cache.read.mockResolvedValue(copy ? copyOf(sid) : null);
  const held = askConversations.open(ACCOUNT, { computer: HANDLE, realm: REALM, sid }, AT)!;
  held.source.subscribe(() => undefined);
  return held;
}

it('with a copy the chat is there and its copy is shown; it is not "gone"', async () => {
  const held = await page(true);
  await vi.waitFor(() => { expect(held.source.snapshot().facts).toMatchObject({ reach: 'ok' }); expect(held.source.snapshot().facts.state).not.toBe('loading'); }, { timeout: 8000 });
  expect(held.source.snapshot().saved).toEqual({ at: 1234 });
  expect(held.source.snapshot().blocks.map((b) => b.k)).toEqual(['user', 'reply']);
  held.release();
});

it('without a copy it stays closed', async () => {
  const held = await page(false);
  await vi.waitFor(() => { expect(held.source.snapshot().facts.reach).toBe('missing'); }, { timeout: 8000 });
  held.release();
});

// The page tells of its copy once. The engine it holds may be replaced afterwards: the new one has to know too.
it('the server of the computer becomes known only after the copy was read: the engine made for it knows of the copy', async () => {
  w = world();
  const R = await import('./registry');
  const { AskEngine } = await import('./engine');
  const told = vi.spyOn(AskEngine.prototype, 'knownSaid'), ref = { computer: HANDLE, realm: REALM, sid: 'sess-1' };
  setProxyDomain('cloud.test');
  const a = R.openRef(ACCOUNT, ref, AT)!, before = a.current();
  a.copied();
  const b = R.openRef(ACCOUNT, ref, { ...AT, server: 'node-amber' })!;
  expect(a.current()).not.toBe(before);
  expect(told.mock.instances).toEqual([before, a.current()]);
  a.release();
  b.release();
});

it('the page that read the copy has left when the server becomes known: the engine made for the others is told of no copy', async () => {
  w = world();
  const R = await import('./registry');
  const { AskEngine } = await import('./engine');
  const told = vi.spyOn(AskEngine.prototype, 'knownSaid'), ref = { computer: HANDLE, realm: REALM, sid: 'sess-1' };
  setProxyDomain('cloud.test');
  const a = R.openRef(ACCOUNT, ref, AT)!, stays = R.openRef(ACCOUNT, ref, AT)!, before = a.current();
  a.copied();
  a.copied();
  a.release();
  const b = R.openRef(ACCOUNT, ref, { ...AT, server: 'node-amber' })!;
  expect(stays.current()).not.toBe(before);
  expect(told.mock.instances.every((e) => (e as unknown) === before)).toBe(true);
  stays.release();
  b.release();
});

it('the dock still has a message of the chat on its way when the copy is read: the engine that takes over knows of the copy, the dock\'s is not told', async () => {
  w = world();
  const R = await import('./registry');
  const { AskEngine } = await import('./engine');
  R.setComputerDirectory({ resolve: (h: string) => (h === HANDLE ? AT : null), handleOf: (id: string) => (id === AT.id ? HANDLE : null) });
  const dock = R.engineFor(slot, { project: { id: slot.project }, container: { id: slot.computer, server_name: 'atlas' } } as any);
  await vi.waitFor(() => { expect(dock.getSnapshot().phase).toBe('ready'); }, { timeout: 8000 });
  dock.send('First words');
  const rows = () => Object.values(dock.getSnapshot().conv.users).map((u) => u.state);
  await vi.waitFor(() => { expect(dock.session()).toBeTruthy(); expect(rows()).toEqual(['sent']); }, { timeout: 8000 });
  const agent = (globalThis as any).__fake, held: (() => void)[] = [];
  for (const m of ['turn', 'command']) {
    const real = agent[m].bind(agent);
    agent[m] = (...a: unknown[]) => new Promise((res, rej) => { held.push(() => { Promise.resolve(real(...a)).then(res, rej); }); });
  }
  dock.send('Go on');
  await vi.waitFor(() => { expect(held).toHaveLength(1); }, { timeout: 8000 });
  const told = vi.spyOn(AskEngine.prototype, 'knownSaid');
  const h = R.openRef(ACCOUNT, { computer: HANDLE, realm: REALM, sid: dock.session()! }, AT)!;
  expect(h.current()).toBe(dock);
  h.copied();
  expect(told).not.toHaveBeenCalled();
  held[0]!();
  await vi.waitFor(() => { expect(h.current()).not.toBe(dock); }, { timeout: 8000 });
  expect(told.mock.instances).toEqual([h.current()]);
  h.release();
});
