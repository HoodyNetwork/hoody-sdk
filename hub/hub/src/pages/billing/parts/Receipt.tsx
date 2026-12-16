import { useCallback, useState } from 'react';

export interface Receipt {
  detail: string;
  amount: string;
}

export type ShowReceipt = (receipt: Receipt) => void;

/** Receipts shown in this mounted page only. No persistence, history total or payment state.
 * Bind the callback to this visit so a late answer from another account cannot replace its receipt. */
export function useVisitReceipt(scope: string) {
  const [visit, setVisit] = useState<{ scope: string; history: Receipt[] }>({ scope, history: [] });
  if (visit.scope !== scope) {
    setVisit({ scope, history: [] });
  }
  const show = useCallback((receipt: Receipt) => {
    setVisit((current) => current.scope === scope ? { scope, history: [receipt, ...current.history] } : current);
  }, [scope]);
  return { show, history: visit.scope === scope ? visit.history : [] };
}
