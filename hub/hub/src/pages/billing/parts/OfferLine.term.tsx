// The offer under a plan's price in the terminal, in words: "Usually $10.00 · 2 months free · Save $20.00". A strike does
// not read in every terminal, so the old price says it is the usual one (as the kit's PlanCard does), and a middle dot
// parts what the web parts with its gap.
import { useStrings } from '@kit';
import { Text } from '@term/prim';
import { Fragment, type ReactNode } from 'react';
import strings from '../strings.en.json';
import type * as Web from './OfferLine';

export type { OfferLineProps } from './OfferLine';

export const OfferLine: typeof Web.OfferLine = ({ price }) => {
  const t = useStrings(strings);
  const { was, offer, band } = price;
  const facts: ReactNode[] = [
    was ? <Text colour="muted">{t('fit.usually')} {was}</Text> : null,
    offer?.label ? <Text colour="ok" bold>{offer.label}</Text> : null,
    !offer?.label && band ? <Text colour="muted">{band}</Text> : null,
    offer?.amount ? <Text>{offer.amount}</Text> : null,
  ].filter((f) => f !== null);
  if (facts.length === 0) return null;
  return <Text>{facts.map((f, i) => <Fragment key={i}>{i > 0 ? <Text colour="muted"> · </Text> : null}{f}</Fragment>)}</Text>;
};
