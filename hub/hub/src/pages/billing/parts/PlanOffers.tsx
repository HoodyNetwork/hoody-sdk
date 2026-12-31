// The plans on sale, side by side: on one surface, in the order given.
import s from './look.module.css';
import { PlanOffer, type PlanOfferProps } from './PlanOffer';

export function PlanOffers({ offers }: { offers: readonly PlanOfferProps[] }) {
  if (!offers.length) return null;
  return (
    <div className={s.offers}>
      <div className={s.plans} data-plans={offers.length}>
        {offers.map((o) => <PlanOffer key={o.plan.id} {...o} />)}
      </div>
    </div>
  );
}
