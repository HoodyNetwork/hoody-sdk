// Vitest: build progress opens its live stream in the binding's realm, as its replay reads do. In All realms
// the context's realm is 'all', which a realm-required agent route refuses; a binding of another realm reopens the stream,
// with its own progress and cursor (never the cursor another realm's stream reached, a resync round included).
import { renderHook, waitFor } from '@testing-library/react';
import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Opened = { realm?: string; target: unknown; from?: { since?: string; incarnation?: string }; onResync?: () => void };
const io = vi.hoisted(() => ({ streams: [] as Opened[], reads: [] as string[], replays: {} as Record<string, unknown> }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), resumableStream: (_r: unknown, input: Opened) => { io.streams.push(input); return { close: () => undefined, cursor: () => ({}) }; } }));
vi.mock('../data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return { ...real, storedBuildReads: { state: async (b: { realm: string }) => { io.reads.push(b.realm); return 'unreadable'; }, replay: async (b: { realm: string }) => io.replays[b.realm] ?? 'unreadable' } };
});

import { useBuildProgress } from './StepBuild.hooks';
import type { Binding } from '../data';
import type { BuildRun } from './record';

const bind = (realm: string): Binding => ({ target: { project: { id: 'p1' }, container: { id: 'c0a7150000000000000000a1' } }, realm, owner: 'acc', exec: 1 }) as Binding;
const run = { phase: 'turn', sid: 's1', turnId: 't1', sentAt: 1 } as unknown as BuildRun;

beforeEach(() => { io.streams.length = 0; io.reads.length = 0; io.replays = {}; });

describe('build progress stream realm', () => {
  it('carries the binding realm, and a new binding realm reopens it there', async () => {
    const h = renderHook(({ b }) => useBuildProgress(b, run, true), { initialProps: { b: bind('realm-a') } });
    await waitFor(() => expect(io.streams).toHaveLength(1));
    expect(io.streams[0]!.realm).toBe('realm-a');
    expect(io.reads).toEqual(['realm-a']);
    h.rerender({ b: bind('realm-b') });
    await waitFor(() => expect(io.streams).toHaveLength(2));
    expect(io.streams[1]!.realm).toBe('realm-b');
  });

  it('after a resync in one realm, another realm whose replay cannot be read opens from the start, never from the first realm\'s cursor', async () => {
    io.replays['realm-a'] = { events: [], incarnation: 'inc-a', minSeq: 1, maxSeq: 7 };
    const h = renderHook(({ b }) => useBuildProgress(b, run, true), { initialProps: { b: bind('realm-a') } });
    await waitFor(() => expect(io.streams).toHaveLength(1));
    expect(io.streams[0]!.from).toEqual({ since: '7', incarnation: 'inc-a' });
    // The stream asks for the replay again: a second round in realm A, from its own cursor.
    act(() => { io.streams[0]!.onResync?.(); });
    await waitFor(() => expect(io.streams).toHaveLength(2));
    expect(io.streams[1]!.from).toEqual({ since: '7', incarnation: 'inc-a' });
    h.rerender({ b: bind('realm-b') });
    await waitFor(() => expect(io.streams).toHaveLength(3));
    expect(io.streams[2]!.realm).toBe('realm-b');
    expect(io.streams[2]!.from).toEqual({ since: '0' });
    expect(h.result.current.seq).toBe(0);
  });
});
