// Buying a plan as one short table: what is bought, where, the price, the wallet and what the plan gives. Only the
// terminal draws it, where nothing can be paid (moneyInWebHub, moneyHandoff.term.tsx): there it is all a person needs
// before they go on in the web Hub, and it fits one small screen. The web has its own parts (BuyPlan.tsx) and draws
// nothing here.
import type { ReactElement, ReactNode } from 'react';
import type { CheckoutQuote } from '../checkout-logic';
import type { SpecRow } from '../logic';
import type { LocationFieldProps } from './LocationField';

export interface PlanTableProps {
  plan: string;
  /** The person's free server: it stays as it is. */
  freeServer: string | null;
  /** The plan's locations, as they were read: how many there are to choose from in the web Hub. */
  places: LocationFieldProps['read'];
  /** The price answer; 'reading' while it is asked for, null when it could not be read. */
  price: CheckoutQuote | 'reading' | null;
  /** The billing term the price is for, in months. */
  months: number;
  /** What the wallet is short by, in cents; 0: nothing. */
  short: number;
  onFunds: (() => void) | null;
  /** What the plan gives. */
  specs: readonly SpecRow[];
  /** What says that the price or the wallet could not be read: right under the lines, before what the plan gives. */
  children?: ReactNode;
}

/** The purchase of a plan as one table. The web: none. */
export function PlanTable(_props: PlanTableProps): ReactElement | null {
  return null;
}
