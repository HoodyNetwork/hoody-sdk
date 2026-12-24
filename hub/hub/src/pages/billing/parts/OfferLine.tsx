// The line under a plan's price when its billing term carries an offer: the usual price struck, what the term gives and
// what it saves (or, for a plan sold monthly only, how it is paid, in the offer's place).
import { type PlanCardProps, Row } from '@kit';
import s from '../concept/Showroom.module.css';

export interface OfferLineProps {
  price: NonNullable<PlanCardProps['price']>;
}

export function OfferLine({ price }: OfferLineProps) {
  if (!price.offer && !price.was && !price.band) return null;
  return (
    <Row wrap gap={2}>
      {price.was && <del dir="ltr">{price.was}</del>}
      <bdi className={price.offer ? s.saving : undefined}>{price.offer?.label ?? price.band}</bdi>
      <bdi>{price.offer?.amount}</bdi>
    </Row>
  );
}
