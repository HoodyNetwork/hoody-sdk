// The limits read of free addresses, and whether the Hub shows them at all. Small on purpose: other pages load it with
// their own code, the lists and forms only once it says yes.
import { defineQuery, errorInfo, useCan } from '@core';
import { useState } from 'react';
import { limitsOf, pageOf, type Address, type AddressLimits } from './logic';
import { addressRoutes } from './routes';

// keepFailed: the addresses can show without the limits, and what shows then reads them too. Sent again by that mount, they
// would count as unread and take the addresses away again, without end.
export const addressLimits = defineQuery<unknown, AddressLimits, void>(addressRoutes.limits, { select: limitsOf, keepFailed: true });
const anyAddress = defineQuery<unknown, boolean, void>(addressRoutes.list, { input: () => ({ query: { limit: 1 } }), select: (raw) => pageOf(raw).items.length > 0, keepFailed: true });
/** How many of a computer's addresses a line names; the rest are behind its link. */
const NAMED_MAX = 3;
/** The newest addresses of one computer, for a line that names them; `more`: it has others. */
export const namedAddresses = defineQuery<unknown, { readonly rows: readonly Address[]; readonly more: boolean }, { computer: string }>(addressRoutes.list, {
  input: (p) => ({ query: { computer_id: p.computer, limit: NAMED_MAX + 1 } }),
  select: (raw) => {
    const { items, nextCursor } = pageOf(raw);
    return { rows: items.slice(0, NAMED_MAX), more: items.length > NAMED_MAX || nextCursor !== null };
  },
});

/** An API without addresses, or a person without the right to them: nothing to show and nothing to ask again. */
const NONE_HERE: ReadonlySet<number | null> = new Set([401, 403, 404]);

/** Too many reads in a minute says nothing about the addresses: how long until the limits are read again by themselves, or
 *  false for every other answer. */
export function limitsRetryMs(error: unknown): number | false {
  const { status, retryAfterMs } = errorInfo(error);
  return status === 429 ? Math.min(Math.max(retryAfterMs ?? 30_000, 5_000), 120_000) : false;
}

export interface AddressesShown {
  /** Addresses show while new ones are possible, and as long as there is one: with every domain closed the ones there keep
   *  opening, so turning off, moving and deleting them must stay in reach. */
  readonly shown: boolean;
  /** Null: not read (yet), or the read failed. `enabled` false: no new address can be made. */
  readonly limits: AddressLimits | null;
  /** Whether it is still being found out (a link straight to the addresses waits for it). */
  readonly pending: boolean;
  /** The limits could not be read and no address is known: a link straight to the addresses says so. */
  readonly failed: { readonly error: unknown; readonly retry: () => void; readonly busy: boolean } | null;
}
export function useAddressesShown(): AddressesShown {
  const can = useCan('resources.addresses');
  const [retry, setRetry] = useState<number | false>(false);
  const q = addressLimits.use(undefined, { enabled: can, refetchInterval: retry });
  const next = q.isError ? limitsRetryMs(q.error) : false;
  if (next !== retry) setRetry(next);
  // An answer already held stays through a failed refresh.
  const limits = (can ? q.data : undefined) ?? null;
  // A failed read that is sent again (after every change) still counts as failed, or an open address would close under it.
  const again = q.isFetching && q.errorUpdateCount > 0;
  const unread = can && limits === null && (again || (q.isError && !NONE_HERE.has(errorInfo(q.error).status)));
  // How many there are is not told to an access key limited to realms, nor by a failed read: the list says whether there is one.
  const asks = unread || (limits !== null && !limits.enabled && limits.used === null);
  const any = anyAddress.use(undefined, { enabled: asks });
  const shown = (limits !== null && (limits.enabled || (limits.used ?? 0) > 0)) || (asks && any.data === true);
  return {
    shown, limits, pending: can && !shown && (q.isPending || (asks && any.isPending)),
    failed: unread && !shown && q.isError ? { error: q.error, retry: () => void q.refetch(), busy: q.isFetching } : null,
  };
}
/** The account's address limits, while addresses show and the limits are known. */
export function useAddressLimits(): AddressLimits | null {
  const { shown, limits } = useAddressesShown();
  return shown ? limits : null;
}
