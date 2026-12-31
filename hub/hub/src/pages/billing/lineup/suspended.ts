// A suspended account rents and buys nothing. Any read of the Servers page can be the first to hear of it (403 ACCOUNT_BANNED), before
// the account's own state says so: this tells the page (view.tsx), which holds it for every view and for the order window.
import { useEffect, useState } from 'react';
import { useIdentity } from '../data';
import { type Finding, findingOf, useAccount, useBalance, type useListings, type useReservations } from '../servers/data';

export interface SuspensionProps {
  onSuspension: (f: Finding) => void;
  /** "Check status" was pressed: every read is asked again, here, so that the orders are read once and not twice. */
  recheck: boolean;
  /** Every read has answered that check, clean or still suspended. */
  onRechecked: () => void;
}

export function useSuspension(list: ReturnType<typeof useListings>, orders: ReturnType<typeof useReservations>, { onSuspension, recheck, onRechecked }: SuspensionProps): void {
  const identity = useIdentity();
  const account = useAccount();
  const balance = useBalance();
  const { banned, rejection, answeredAt } = findingOf(identity, account, list, balance, orders);
  useEffect(() => onSuspension({ banned, rejection, answeredAt }), [banned, rejection, answeredAt, onSuspension]);

  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!recheck) return;
    let live = true;
    setSettled(false);
    void orders.refetch();
    void Promise.allSettled([account.refetch(), list.refetch(), balance.refetch()]).then(() => live && setSettled(true));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per press of Check status
  }, [recheck]);
  const done = recheck && settled && !orders.isPending && !identity.isFetching;
  useEffect(() => { if (done) onRechecked(); }, [done, onRechecked]);
}
