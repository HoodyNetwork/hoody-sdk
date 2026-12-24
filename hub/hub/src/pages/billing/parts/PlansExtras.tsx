// The Bare metal facts of the screen's one market read, and the band that shows them (drawn in BareBand.tsx).
import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { bareFacts, type BareFacts } from '../plans-next';
import { usePairedListings } from '../servers/data';

export { BareBand } from './BareBand';

/**
 * The Bare metal facts of one whole market read, or null. Only one whole read counts: both rails answered clean in the
 * same read cycle and are not reading again; a rail read again alone never joins the other's older answer. The hook
 * asks for the other rail once per read cycle, so one screen calls it once and hands the facts to every piece that
 * shows them (the band, the Compare plans table).
 */
export function useBareFacts(): BareFacts | null {
  const list = usePairedListings();
  const clean = list.paired;
  return useMemo(() => (clean ? bareFacts(list.data) : null), [clean, list.data]);
}

/** Where one screen keeps the Bare metal facts of its one market read: null until a whole read, and without a read. */
export interface BareFactsCell {
  get: () => BareFacts | null;
  set: (f: BareFacts | null) => void;
  subscribe: (fn: () => void) => () => void;
}

/** One cell per mounted screen. */
export function useBareFactsCell(): BareFactsCell {
  return useState((): BareFactsCell => {
    let facts: BareFacts | null = null;
    const subs = new Set<() => void>();
    return {
      get: () => facts,
      set: (f) => {
        if (f === facts) return;
        facts = f;
        for (const fn of subs) fn();
      },
      subscribe: (fn) => {
        subs.add(fn);
        return () => void subs.delete(fn);
      },
    };
  })[0];
}

/**
 * The screen's ONE market read for the Bare metal facts: useBareFacts is called once here, and only where this is
 * mounted (a screen with no way to the market mounts none and reads nothing). It draws nothing; it files the read in
 * the screen's cell before the browser paints, and empties the cell when it leaves. The pieces that show the facts (the
 * band, the Compare plans table) read the cell (useReadBareFacts), so both show the same read.
 */
export function BareFactsRead({ cell }: { cell: BareFactsCell }) {
  const facts = useBareFacts();
  useLayoutEffect(() => cell.set(facts), [cell, facts]);
  useLayoutEffect(() => () => cell.set(null), [cell]);
  return null;
}

/** The Bare metal facts filed in the screen's cell; null without a read, or while it has no whole read. */
export function useReadBareFacts(cell: BareFactsCell): BareFacts | null {
  return useSyncExternalStore(cell.subscribe, cell.get);
}
