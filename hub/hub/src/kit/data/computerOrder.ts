// How the computers stand in every list of them: one choice (by server, by project, last used) and one rule for which computer
// needs the person and why. The left menu and the Computers page both read it from here, so they never disagree.
import { computerStanding, localSetting, useLocalSetting, type ComputerStanding } from '@core';
import { useEffect, useMemo } from 'react';

export const COMPUTER_ORDERS = ['server', 'project', 'used'] as const;
export type ComputerOrder = (typeof COMPUTER_ORDERS)[number];

// Both under the lists' own prefix: kept on this device, gone at sign-out.
// Made at the first use, not while the files load: a page without its session yet can load this one too.
type Setting = ReturnType<typeof localSetting>;
let chosenOne: Setting | undefined, usesOne: Setting | undefined;
const chosen = (): Setting => (chosenOne ??= localSetting('hub.v3.table.present.computers-group'));
const uses = (): Setting => (usesOne ??= localSetting('hub.v3.table.present.computers-used'));
/** How many computers keep the time of their last use. */
const KEPT = 60;

/** The one choice, and its setter: every list that reads it follows at once. */
export function useComputerOrder(): [ComputerOrder, (order: ComputerOrder) => void] {
  const [raw, set] = useLocalSetting(chosen());
  return [COMPUTER_ORDERS.find((o) => o === raw) ?? 'server', (order) => void set(order)];
}

function timesOf(raw: string | null): Map<string, number> {
  try {
    const all: unknown = JSON.parse(raw ?? '{}');
    if (!all || typeof all !== 'object' || Array.isArray(all)) return new Map();
    return new Map(Object.entries(all).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])));
  } catch {
    return new Map();
  }
}

/** When each computer was last used on this device, by its id. `current`: the computer in use, which is noted as used now. */
export function useComputersUsed(current: string | null | undefined): ReadonlyMap<string, number> {
  const [raw, set] = useLocalSetting(uses());
  useEffect(() => {
    if (!current) return;
    const times = timesOf(uses().get());
    const last = times.get(current);
    if (last !== undefined && [...times].every(([id, at]) => id === current || at < last)) return;
    times.set(current, Date.now());
    set(JSON.stringify(Object.fromEntries([...times].sort((a, b) => b[1] - a[1]).slice(0, KEPT))));
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps -- only a change of the computer in use is a use
  return useMemo(() => timesOf(raw ?? null), [raw]);
}

/** The last used first; those never used here keep the order they came in, after the others. */
export function byLastUse<T extends { id: string }>(rows: readonly T[], used: ReadonlyMap<string, number>): T[] {
  return rows.map((row, i) => ({ row, i })).sort((a, b) => (used.get(b.row.id) ?? 0) - (used.get(a.row.id) ?? 0) || a.i - b.i).map((x) => x.row);
}

export interface ComputerNeed {
  /** The lamp beside its name: red where something failed, yellow where it waits for the person. */
  lamp: 'failed' | 'needs';
  /** failed: it does not run. ended: its server's time ended. reinstalled: its server was reinstalled. unclear: its state is
   *  not known. bot: a Bot on it waits for an answer. */
  why: 'failed' | 'ended' | 'reinstalled' | 'unclear' | 'bot';
  /** The Bot that waits. */
  who?: string;
}

const CALM: ReadonlySet<ComputerStanding> = new Set(['running', 'starting', 'stopped', 'paused']);

/** Whether a computer needs the person, and why; null: it does not. `bots`: the Bots on it, as far as they are known. */
export function computerNeed(computer: { readonly status?: unknown; readonly server_expired?: unknown } | ComputerStanding, bots?: readonly { name: string; waits: boolean }[]): ComputerNeed | null {
  const standing = typeof computer === 'string' ? computer : computerStanding(computer);
  if (!CALM.has(standing)) return { lamp: 'failed', why: standing === 'failed' ? 'failed' : standing === 'expired' ? 'ended' : standing === 'reinstalled' ? 'reinstalled' : 'unclear' };
  const waits = standing === 'running' ? bots?.find((b) => b.waits) : undefined;
  return waits ? { lamp: 'needs', why: 'bot', who: waits.name } : null;
}
