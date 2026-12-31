// Plus, Pro and Bare metal on another page (Home and Get started, for a person without a server): the Servers page's own cards in
// their short form, so a name, a price or a button is never said in two ways. Everything else about them is one press away.
import { Band, EmptyState, ErrorState, Link, Skeleton, TextButton, useStrings } from '@kit';
import { useIdentity } from '../data';
import { refusedHere } from '../logic';
import { links } from '../links';
import { suspendedState } from '../servers/data';
import { Cards } from './Cards';
import { useOffers } from './offers.data';
import strings from './strings.en.json';
import s from './lineup.module.css';

export interface BriefProps {
  /** What this session may buy. */
  shared: boolean;
  whole: boolean;
  /** The page the window with the offer closes to. */
  from: string;
}

export function Brief({ shared: plansToo, whole, from }: BriefProps) {
  const w = useStrings(strings);
  // The monthly prices: how long one pays ahead is chosen on the Servers page and in the order window.
  const { plans, list, shared, machines, months } = useOffers({ monthly: true });
  const identity = useIdentity();
  // A suspended account sees the cards with their buttons off and the reason, as on the Servers page.
  const { banned } = suspendedState([identity.data?.banned], [identity.error, plans.error, list.suspension]);
  const waiting = (plansToo && plans.isPending) || (whole && list.isPending);
  if (waiting) return <div aria-busy="true" aria-label={w('loading')}><Skeleton variant="detail" rows={6} /></div>;
  // Only what is asked for here counts: the other read may fail or be refused without a word.
  const cards = plansToo ? shared : [];
  const rent = whole ? machines : [];
  const lostPlans = plansToo && plans.isError;
  const errors = [lostPlans ? plans.error : null, whole ? (list.error ?? list.railError) : null].filter(Boolean);
  const error = errors[0];
  const again = errors.every(refusedHere) ? undefined : () => { if (plansToo) void plans.refetch(); if (whole) void list.refetch(); };
  if (!cards.length && !rent.some((o) => o.onSale)) {
    // Nothing to show: "nothing for sale" only where every list was read.
    if (error) return <ErrorState size="sm" title={w('error')} error={error} {...(again ? { onRetry: again } : {})} />;
    return plansToo || whole ? <EmptyState size="sm" icon="market" title={w('none')} /> : null;
  }
  return (
    <>
      {/* A suspended account's refused read is said on the cards themselves. */}
      {error && !banned && (
        <Band tone="warn" error={error} {...(again ? { actions: <TextButton onPress={again}>{w('have.again')}</TextButton> } : {})}>
          {w(lostPlans ? 'part.plans' : rent.length ? 'part.machines' : 'part.machines.all')}
        </Band>
      )}
      <Cards brief w={w} banned={banned} from={from} months={months} plans={cards} machines={rent} />
      <p className={s.more}><Link variant="nav" href={links.view('plans')}>{w('brief.all')}</Link></p>
    </>
  );
}
