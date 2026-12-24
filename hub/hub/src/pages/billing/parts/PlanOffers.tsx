// The plans on sale, side by side: one card each (PlanOffer), in the order given.
import s from '../concept/Showroom.module.css';
import { PlanOffer, type PlanOfferProps } from './PlanOffer';

export function PlanOffers({ offers }: { offers: readonly PlanOfferProps[] }) {
  return (
    <div className={s.grid} data-plans={offers.length}>
      {offers.map((o) => <PlanOffer key={o.plan.id} {...o} />)}
    </div>
  );
}
