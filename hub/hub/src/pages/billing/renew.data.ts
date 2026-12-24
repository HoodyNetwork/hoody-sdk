// Dedicated rental auto-renew's data: a core source of the billing page under its own keys (it never shares a cache
// entry with data.ts or extend.data.ts). The read is the account's own rentals (GET /rentals); the one change is the
// switch (PUT /rentals/{id}/auto-renew). Nothing is charged by the switch: a renewal is paid later, from the wallet only.
//
// Why a held change: the switch is idempotent (it sets a value), but an answer that is lost may still have committed.
// So the send is held (one lock per rental, across realm views), nothing is resent, Check again only reads the rentals,
// and only a read that shows the value sent, or the person's warned Stop tracking, frees it.
import { capture, commerce, coreSource, defineRoute, heldChanges, queryClient, sourceReads, useChangesVersion, type SourceTable } from '@core';
import { useCallback, useRef, useState } from 'react';
import type { Held } from './data';
import { type ExtendRental, rentalsOf } from './extend-logic';
import { type MetalRenew, type RenewVars, holdDaysOf, renewAnswerOf, renewProves } from './renew-logic';
import type { Change } from './settle';

const R = commerce.commerceRoutes;
/** One switch send at a time per rental, in every realm view (a rental belongs to the account, not to a realm). */
export const METAL_RENEW_LOCK = 'billing-metal-renew';
/** Core's route (a money route: the terminal hands it to the web Hub). */
export const metalRenewRoute = R.rentalAutoRenewRoute;
/** One rental by its id. */
export const rentalRoute = defineRoute({ method: 'GET', path: '/rentals/:id', scope: 'base' });

const SERVER_ROWS = sourceReads('computers', ['servers', 'serverFacts']);
const BILLING_ROWS = sourceReads('billing', ['kinds', 'extendRentals']);
const serverRows = { invalidate: () => queryClient.invalidateQueries({ predicate: (q) => SERVER_ROWS(q.queryKey) }) };
// The wallet's own read of GET /rentals (Your servers, the upcoming dates) follows the switch even when the page
// changed by the time a held send is proved.
const billingRows = { invalidate: () => queryClient.invalidateQueries({ predicate: (q) => BILLING_ROWS(q.queryKey) }) };

const table: SourceTable = {
  reads: {
    renewRentals: {
      route: R.rentalsRoute,
      select: (raw): ExtendRental[] => {
        const list = rentalsOf(raw);
        // An answer with no list is a failed read, never "no rentals".
        if (!list) throw new Error('BAD_LIST');
        return list;
      },
    },
    // One rental's own answer: only it says how long the server is held after the rental ends (the list does not).
    rentalHold: {
      route: rentalRoute,
      input: (id: string) => ({ params: { id } }),
      select: (raw, id: string): number | null => holdDaysOf(raw, id),
    },
  },
  changes: {
    metalRenew: {
      route: metalRenewRoute,
      input: (v: RenewVars) => ({ params: { id: v.id }, body: { auto_renew: v.auto_renew } }),
      select: (raw, v: RenewVars): MetalRenew | undefined => {
        const a = renewAnswerOf(raw);
        return a && a.id === v.id ? a.renew : undefined;
      },
      // A 2xx proves the switch only when it names this rental with the value sent; anything else may have gone through.
      settles: (raw, v: RenewVars) => {
        const a = renewAnswerOf(raw);
        return !!a && a.id === v.id && a.renew.on === v.auto_renew;
      },
      reads: ['renewRentals'],
      coreReads: [serverRows, billingRows],
      lock: METAL_RENEW_LOCK,
      lockKey: (v: RenewVars) => ({ id: v.id }),
      acrossRealms: true,
      identity: (v: RenewVars) => ({ id: v.id, auto_renew: v.auto_renew }),
      proves: renewProves,
    },
  },
};

// No keyed fixture answers: under the fixture transport the table's routes go to core's fixture rules (fixtures.ts
// extendRules), so the held change, its read-back and Stop tracking run as they do live.
const source = coreSource('billing', table);

/** How many days a rental's server is held after it ends, before its data is deleted; null while not known (still
 *  read, failed, or not said). Read only while `rental` is named. */
export function useHoldDays(rental: string | null): number | null {
  const q = source.useQuery<number | null, string>('rentalHold', rental ?? '', { enabled: rental !== null });
  return rental !== null && !q.isError ? (q.data ?? null) : null;
}

/** The sends core holds for one rental now (a hold names its rental: lockKey). */
export function renewHolds(rental: string): Held[] {
  return heldChanges(METAL_RENEW_LOCK, { realm: capture().realm }).flatMap((h) => {
    const id = h.identity && typeof h.identity === 'object' ? (h.identity as Record<string, unknown>) : {};
    return h.hold && id.id === rental ? [{ vars: id, hold: h.hold }] : [];
  });
}

/** The switch: one send per press (a second press while one is out sends nothing), held under its rental's lock while
 *  its outcome is unknown. */
export function useMetalRenew() {
  const m = source.useMutation<MetalRenew | undefined, RenewVars>('metalRenew');
  const mref = useRef(m);
  mref.current = m;
  const busy = useRef(new Set<string>());
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const mark = (id: string, on: boolean) => {
    if (on) busy.current.add(id);
    else busy.current.delete(id);
    setRunning(new Set(busy.current));
  };
  const run = useCallback(async (vars: RenewVars): Promise<Change<MetalRenew>> => {
    if (busy.current.has(vars.id)) return { outcome: 'not_sent', code: 'BUSY' };
    mark(vars.id, true);
    try {
      const r = await mref.current.mutateAsync(vars);
      const out: Change<MetalRenew> = { outcome: r.outcome };
      if (r.data !== undefined) out.data = r.data;
      if (r.code !== undefined) out.code = r.code;
      return out;
    } catch {
      return { outcome: 'failed', code: 'CALL_FAILED' };
    } finally {
      mark(vars.id, false);
    }
  }, []);
  // Re-read on every change of core's holds, so a hold made or freed elsewhere (another tab, Stop tracking) shows here.
  useChangesVersion();
  const heldFor = useCallback((rental: string): boolean => renewHolds(rental).length > 0, []);
  const readBack = mref.current.readBack as unknown as (only: { hold: string }) => Promise<boolean>;
  // Check again: each hold of the rental read back on its own; true when every one was proved, or none is held any more.
  const checkAgain = useCallback(
    async (rental: string): Promise<boolean> => {
      let ok = true;
      for (const h of renewHolds(rental)) if (!(await readBack({ hold: h.hold }).catch(() => false))) ok = false;
      return ok;
    },
    [readBack],
  );
  // Stop tracking: frees exactly the holds that were shown.
  const dismissHeld = useCallback(async (held: readonly Held[]): Promise<boolean> => {
    let any = false;
    for (const h of held) any = (await mref.current.dismiss(h.vars as unknown as RenewVars, h.hold)) || any;
    return any;
  }, []);
  const holds = useCallback(async (rental: string): Promise<Held[]> => renewHolds(rental), []);
  // Every rental core holds a switch send of now, read off the holds (never the loaded list): after a reload whose
  // rentals read fails, each still gets its band.
  const heldRentals = heldChanges(METAL_RENEW_LOCK, { realm: capture().realm }).flatMap((h) => {
    const id = h.identity && typeof h.identity === 'object' ? (h.identity as Record<string, unknown>).id : undefined;
    return h.hold && typeof id === 'string' ? [id] : [];
  });
  return { run, running, heldFor, checkAgain, dismissHeld, holds, heldRentals: [...new Set(heldRentals)] };
}
