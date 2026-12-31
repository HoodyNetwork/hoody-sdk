// Everything the block "Your servers" shows, from reads the page has anyway. Every page of servers takes it from here.
import { errorInfo } from '@core';
import { useNow } from '@kit';
import { useMemo } from 'react';
import { useBalance, useFreeServer, useKindsRead, usePlans, useSubs, useUsage } from '../../data';
import { useOwnDomains } from '../../domains.data';
import { inventory } from '../../inventory';
import { aiUsage, refusedHere, spendOf } from '../../logic';
import { moneyActionInline } from '../rowMoney';
import { statement } from '../Statement.pure';
import { useAwaited } from './awaited';
import { useEveryComputer } from './computers.data';
import { machinesOf, type Machine } from './room.pure';

export interface HaveRead {
  machines: readonly Machine[];
  pending: boolean;
  /** The servers could not be read; only a part of them could; the last read still stands and a refresh failed; or the
   *  computers could not be counted. */
  trouble: 'servers' | 'part' | 'stale' | 'computers' | null;
  /** null: this sign-in may not read them, so asking again would be refused again. */
  retry: (() => void) | null;
  /** A computer exists that an agent could answer from. */
  anyComputer: boolean;
  /** What the wallet lacks for all of them: counted from everything it pays; at least that much, because a part of what it
   *  pays could not be read; or a part of it is still being read. */
  sum: 'whole' | 'least' | 'reading';
  /** The wallet could not be read while something renews from it. `again` reads it again; null: this sign-in may not read it. */
  wallet: { again: (() => void) | null } | null;
}

export function useHave(): HaveRead {
  const plans = usePlans();
  const subs = useSubs();
  const kinds = useKindsRead();
  const free = useFreeServer();
  const usage = useUsage();
  const wallet = useBalance();
  const everyone = useEveryComputer();
  const now = useNow(true, 60_000);
  // The same wallet pays the domains: what a server's renewal lacks is the same here as in Wallet & usage.
  const { rows: domains, reading, unread: domainsUnread } = useOwnDomains(!moneyActionInline());
  const { spendableCents, referralCents } = spendOf(wallet.isError ? null : wallet.data);
  const walletReading = wallet.isPending, walletUnread = !walletReading && spendableCents === null;
  const beside = useMemo(() => ({ domains, creditCents: referralCents }), [domains, referralCents]);
  const rows = useMemo(() => inventory(subs.data?.subs ?? [], plans.data, kinds.data?.servers ?? [], usage.data, spendableCents, now, beside).rows, [subs.data, plans.data, kinds.data, usage.data, spendableCents, now, beside]);
  // A payment whose price or day is not known counts as nothing in what the wallet lacks.
  const unpriced = useMemo(() => statement(rows, spendableCents, now, false, beside).unsure, [rows, spendableCents, now, beside]);
  const machines = useMemo(() => machinesOf({
    rows,
    subs: subs.data?.subs ?? [], plans: plans.isError ? [] : (plans.data ?? []), computers: everyone.rows, free: free.data ? { max: free.data.max, used: free.used } : null,
    rentals: Object.fromEntries((kinds.data?.servers ?? []).flatMap((x) => (x.rental ? [[x.rental.id, x.serverId]] : []))),
    ai: Object.fromEntries((usage.data && !usage.isError ? aiUsage(usage.data, subs.data?.subs, plans.data, kinds.data?.kinds ?? {}).servers : []).map((r) => {
      const read = r.lanes.map((l) => l.pct).filter((n): n is number => n !== null);
      return [r.id, read.length ? Math.max(...read) : null];
    })),
    now, walletUnread, walletReading,
  }), [rows, subs.data, plans.data, plans.isError, kinds.data, usage.data, usage.isError, now, everyone.rows, free.data, free.used, walletUnread, walletReading]);
  const unread = subs.isError || kinds.isError;
  // An answer that says itself that it is not all of them.
  const some = !!subs.data?.partial || !!kinds.data?.incomplete;
  useAwaited(
    (id) => !!subs.data?.subs.some((x) => x.id === id && x.state === 'active' && x.server_id && !x.active_operation_id) || !!kinds.data?.servers.some((x) => x.serverId === id && x.rental?.status === 'active'),
    rows.some((r) => r.kind === 'plan' && r.chip.k === 'subs.chipSettingUp'),
    () => { void subs.refetch(); void kinds.refetch(); },
  );
  const renews = rows.some((r) => (r.kind === 'plan' ? r.renewOn && r.renewable : r.kind === 'metal' && !!r.renew?.on));
  return {
    wallet: walletUnread && renews ? { again: refusedHere(wallet.error) || errorInfo(wallet.error).status === 403 ? null : () => void wallet.refetch() } : null,
    machines, pending: subs.isPending || kinds.isPending,
    trouble: unread ? (subs.data && kinds.data ? 'stale' : machines.length ? 'part' : 'servers') : some ? 'part' : everyone.failed ? 'computers' : null,
    retry: unread && !some && ![subs, kinds].some((q) => q.isError && !refusedHere(q.error)) ? null : () => { if (unread || some) { void subs.refetch(); void kinds.refetch(); } else everyone.retry(); },
    anyComputer: !!everyone.rows?.length,
    sum: reading ? 'reading' : domainsUnread || unread || some || unpriced ? 'least' : 'whole',
  };
}
