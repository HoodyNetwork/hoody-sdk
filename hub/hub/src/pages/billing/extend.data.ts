// Extend rental's data: a second core source of the billing page, under its own keys (it never shares a cache entry with
// data.ts). The read is the account's own rentals (GET /rentals); the one change is the extension
// (POST /rentals/{id}/extend), core's commerce route.
//
// Why a held change and not one of commerce's key stores: the extension carries its own replay guard. It names the end
// the person was shown (expected_rental_end), and the API applies it only while the rental still ends there, so the same
// request can never extend or charge twice, whatever happens to its answer. It names the price shown too
// (max_charge_cents): never charged above it. So there is no key to keep; what the Hub keeps is the rule of every change
// whose answer was lost: the send is held (one lock per rental, across realm views), nothing is resent, Check again only
// reads the rentals, and only a read that shows the end moved, or the person's warned Stop tracking, frees it.
import { capture, commerce, coreSource, heldChanges, queryClient, sourceReads, useChangesVersion, type SourceTable } from '@core';
import { useCallback, useRef, useState } from 'react';
import type { Held } from './data';
import { type ExtendDone, type ExtendRental, type ExtendVars, extendBody, extendDoneOf, extendProves, rentalsOf } from './extend-logic';
import type { Change } from './settle';

const R = commerce.commerceRoutes;
/** One extension at a time per rental, in every realm view (a rental belongs to the account, not to a realm). */
export const EXTEND_LOCK = 'billing-extend';

/** The server rows another page shows from GET /rentals (the computers page's Servers list and server panel): read
 *  again once an extension is proved, so the panel's Paid until, time left and status follow the new end at once. */
const SERVER_ROWS = sourceReads('computers', ['servers', 'serverFacts']);
const BILLING_ROWS = sourceReads('billing', ['kinds']);
const serverRows = { invalidate: () => queryClient.invalidateQueries({ predicate: (q) => SERVER_ROWS(q.queryKey) }) };
// Keep the wallet's other read of GET /rentals current even when the dialog
// has been closed or the page changed by the time a held send is proved.
const billingRows = { invalidate: () => queryClient.invalidateQueries({ predicate: (q) => BILLING_ROWS(q.queryKey) }) };
/** The server panel's rows read again (its Paid until and status), after any extension that went through. */
export const serverRowsChanged = (): void => void serverRows.invalidate().catch(() => undefined);

const table: SourceTable = {
  reads: {
    extendRentals: {
      route: R.rentalsRoute,
      select: (raw): ExtendRental[] => {
        const list = rentalsOf(raw);
        // An answer with no list is a failed read, never "no rentals".
        if (!list) throw new Error('BAD_LIST');
        return list;
      },
    },
  },
  changes: {
    extendRental: {
      route: R.extendRoute,
      input: (v: ExtendVars) => ({ params: { id: v.id }, body: extendBody(v) }),
      select: (raw, v: ExtendVars) => extendDoneOf(raw, v.id) ?? undefined,
      // A 2xx proves the extension only when it names this rental and its new end; anything else may have gone through.
      settles: (raw, v: ExtendVars) => extendDoneOf(raw, v.id) !== null,
      reads: ['extendRentals'],
      coreReads: [serverRows, billingRows],
      lock: EXTEND_LOCK,
      lockKey: (v: ExtendVars) => ({ id: v.id }),
      acrossRealms: true,
      // What the hold shows and its proof reads: the rental, the end it was sent with, the length and the price it was
      // sent with (a reopened dialog shows that send, not a default length). Never a secret.
      identity: (v: ExtendVars) => ({ id: v.id, expected: v.expected, days: v.days, max: v.max }),
      proves: extendProves,
    },
  },
};

// No keyed fixture answers: under the fixture transport the table's routes go to core's fixture rules (fixtures.ts
// extendRules), so the held change, its read-back and Stop tracking run as they do live.
const source = coreSource('billing', table);

/** The account's rentals (the dialog finds its own by its whole id). */
export const useExtendRentals = () => source.useQuery<ExtendRental[]>('extendRentals');

/** The sends core holds for one rental now (a hold names its rental: lockKey). */
export function extendHolds(rental: string): Held[] {
  return heldChanges(EXTEND_LOCK, { realm: capture().realm }).flatMap((h) => {
    const id = h.identity && typeof h.identity === 'object' ? (h.identity as Record<string, unknown>) : {};
    return h.hold && id.id === rental ? [{ vars: id, hold: h.hold }] : [];
  });
}

/** The extension: one send per press, held under its rental's lock while its outcome is unknown. `running` turns on in
 *  the press itself (a ref), so two presses in one tick send once. */
export function useExtendRental() {
  const m = source.useMutation<ExtendDone | undefined, ExtendVars>('extendRental');
  const mref = useRef(m);
  mref.current = m;
  const busy = useRef(false);
  const [running, setRunning] = useState(false);
  const run = useCallback(async (vars: ExtendVars): Promise<Change<ExtendDone> & { hold?: string }> => {
    if (busy.current) return { outcome: 'not_sent', code: 'BUSY' };
    busy.current = true;
    setRunning(true);
    try {
      const r = await mref.current.mutateAsync(vars);
      const out: Change<ExtendDone> & { hold?: string } = { outcome: r.outcome };
      if (r.data !== undefined) out.data = r.data;
      if (r.code !== undefined) out.code = r.code;
      // A pending send's hold token: the page waits on core's own read-back proof of it (sendProved).
      const hold = (r as { hold?: string }).hold;
      if (r.outcome === 'pending' && hold) out.hold = hold;
      return out;
    } catch {
      return { outcome: 'failed', code: 'CALL_FAILED' };
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }, []);
  // Re-read on every change of core's holds, so a hold made or freed elsewhere (another tab, Stop tracking) shows here.
  useChangesVersion();
  const heldFor = useCallback((rental: string): boolean => extendHolds(rental).length > 0, []);
  // Check again: each hold of the rental read back on its own (core's hold-scoped read-back); true when every one was
  // proved, or none is held any more.
  const readBack = mref.current.readBack as unknown as (only: { hold: string }) => Promise<boolean>;
  const checkAgain = useCallback(
    async (rental: string): Promise<boolean> => {
      let ok = true;
      for (const h of extendHolds(rental)) if (!(await readBack({ hold: h.hold }).catch(() => false))) ok = false;
      return ok;
    },
    [readBack],
  );
  // Stop tracking: frees exactly the holds that were shown.
  const dismissHeld = useCallback(async (held: readonly Held[]): Promise<boolean> => {
    let any = false;
    for (const h of held) any = (await mref.current.dismiss(h.vars as unknown as ExtendVars, h.hold)) || any;
    return any;
  }, []);
  return { run, running, pending: m.pending, heldFor, checkAgain, dismissHeld };
}
