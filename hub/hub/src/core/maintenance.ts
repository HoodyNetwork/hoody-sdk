// maintenance.ts: whether the Hoody API is under maintenance, as its public status read says (origin.ts
// readApiStatus, GET /api/v1/status). The Hub's maintenance panel has this one source.
//
// Contract:
//   - State { on, reason }: `reason` is the Hoody's public reason (one line of plain text) or null; never set while off.
//   - checkMaintenance() reads the status once (one read in flight: a caller during it gets the same answer). A read
//     that says ON starts the poll: every 30 s plus up to 5 s of jitter, while ON only; one that says OFF stops it. A
//     failed read changes nothing (OFF stays OFF: an older Hoody answers 404; ON stays ON until a read says OFF).
//   - maintenanceTrigger(kind) is what an answer starts (api.ts calls it through setMaintenanceHandler for a Hoody API
//     503): 'maintenance' (a 503 API_MAINTENANCE) reads now unless the panel already shows (the poll covers it); any
//     other 503 ('unavailable') reads at most once per 30 s. An answer never sets the state by itself: a 503
//     API_MAINTENANCE whose status read says OFF shows nothing.
//   - The ON to OFF latch lives here: a read that turns ON to OFF calls the lift handler once (app/core-boot.ts decides
//     whether the page reloads); the state's listeners see the change too.
//   - Fixtures mode never reads (a fixture transport is installed): the state changes only through the tests' seam.
//   - No admin, host or platform branch: every caller sees the same state.
import { useSyncExternalStore } from 'react';
import { apiOrigin, readApiStatus } from './origin';
import { fixtureModeActive } from './transport';

export interface MaintenanceState {
  readonly on: boolean;
  readonly reason: string | null;
}

/** The poll while ON: every POLL_MS plus up to JITTER_MS. */
export const MAINTENANCE_POLL_MS = 30_000;
export const MAINTENANCE_JITTER_MS = 5_000;
/** A 503 that does not name maintenance reads the status at most once in this long. */
export const MAINTENANCE_UNAVAILABLE_GAP_MS = 30_000;

const OFF: MaintenanceState = Object.freeze({ on: false, reason: null });

let state: MaintenanceState = OFF;
let inflight: Promise<MaintenanceState> | null = null;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let lastUnavailableRead = -Infinity;
// Bumped by the test reset: a read still out from before it changes nothing.
let generation = 0;
let liftHandler: (() => void) | null = null;
const listeners = new Set<() => void>();

/** A Hoody API answer that says it is under maintenance: 503 with the code API_MAINTENANCE (both, strictly). */
export function maintenanceError(err: unknown): boolean {
  const e = err as { status?: unknown; code?: unknown } | null;
  return !!e && typeof e === 'object' && e.status === 503 && e.code === 'API_MAINTENANCE';
}

/** The state now. */
export function maintenanceState(): MaintenanceState {
  return state;
}

/** Calls `l` on every change of the state; returns its removal. */
export function onMaintenance(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The state, for a component (re-renders on every change). */
export function useMaintenance(): MaintenanceState {
  return useSyncExternalStore(onMaintenance, maintenanceState, maintenanceState);
}

/** app/core-boot.ts: what a lift (a read turning ON to OFF) does. null: nothing. */
export function setMaintenanceLift(fn: (() => void) | null): void {
  liftHandler = fn;
}

function stopPoll(): void {
  if (pollTimer !== null) clearTimeout(pollTimer);
  pollTimer = null;
}

function schedulePoll(): void {
  stopPoll();
  if (!state.on) return;
  const wait = MAINTENANCE_POLL_MS + Math.floor(Math.random() * MAINTENANCE_JITTER_MS);
  pollTimer = setTimeout(() => {
    pollTimer = null;
    void checkMaintenance();
  }, wait);
}

function apply(next: MaintenanceState): void {
  const was = state;
  if (was.on === next.on && was.reason === next.reason) return;
  state = next;
  for (const l of [...listeners]) {
    try { l(); } catch { /* the listener's own */ }
  }
  if (was.on && !next.on && liftHandler) {
    try { liftHandler(); } catch { /* the handler's own */ }
  }
}

/** Reads the status now (one read in flight at a time) and answers the state after it. */
export function checkMaintenance(): Promise<MaintenanceState> {
  if (inflight) return inflight;
  if (fixtureModeActive()) return Promise.resolve(state);
  let origin: string | null;
  try { origin = apiOrigin(); } catch { origin = null; }
  if (origin === null) return Promise.resolve(state);
  const gen = generation;
  const read = readApiStatus(origin).catch(() => ({ ok: false }) as const).then((r) => {
    if (gen !== generation) return state;
    inflight = null;
    if (r.ok) apply(r.maintenance ? Object.freeze({ on: true, reason: r.reason }) : OFF);
    schedulePoll();
    return state;
  });
  inflight = read;
  return read;
}

/** The status read already in flight, else the state now: starts no read (a boot whose network is down never waits
 *  for one of its own). */
export function maintenanceSettled(): Promise<MaintenanceState> {
  return inflight || Promise.resolve(state);
}

/** An answer that may mean maintenance (api.ts, a Hoody API 503 in the base or realm scope). */
export function maintenanceTrigger(kind: 'maintenance' | 'unavailable'): void {
  // The panel already shows: its poll reads the status.
  if (state.on) return;
  if (kind === 'unavailable') {
    const t = Date.now();
    if (inflight || t - lastUnavailableRead < MAINTENANCE_UNAVAILABLE_GAP_MS) return;
    lastUnavailableRead = t;
  }
  void checkMaintenance();
}

/** Tests: back to OFF, no read out, no poll, no lift handler. */
export function resetMaintenanceForTests(): void {
  generation += 1;
  stopPoll();
  inflight = null;
  lastUnavailableRead = -Infinity;
  state = OFF;
  liftHandler = null;
}

/** Tests only (fixtures and units): sets the state as a read would have, with its lift and listeners. */
export function setMaintenanceForTests(next: { on: boolean; reason?: string | null }): void {
  apply(next.on ? Object.freeze({ on: true, reason: next.reason ?? null }) : OFF);
}
