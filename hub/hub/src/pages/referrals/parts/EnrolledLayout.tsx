// Sharing leads and takes two thirds; the money beside it ends at the same height. Results and level follow in the same
// two columns, then the codes. Everything falls into one column in this order on a phone.
import { Area, Areas, EmptyScene } from '@kit/look';
import type { ReactNode } from 'react';
import type { Me } from '../logic';
import { LevelPath } from './LevelPath';
import type { T } from './types';

export interface EnrolledLayoutProps {
  t: T;
  me: Me;
  /** The account earns (codes copyable, levels shown as a road); otherwise the level stands in CreditCard's head. */
  earning: boolean;
  links: ReactNode;
  /** The account's own codes; the terminal lists them with the links. */
  codes?: ReactNode;
  credit: ReactNode;
  /** The terminal's level cards; the web draws the road. */
  levels: ReactNode;
  people: ReactNode;
  monthly: ReactNode;
}

export function EnrolledLayout({ t, me, earning, links, codes, credit, people, monthly }: EnrolledLayoutProps) {
  const nobody = me.counts.signedUp === '0' && me.monthly.length === 0;
  const brought = nobody ? (
    <Area id="referral-people" sign="account" title={t('brought.title')} flush>
      <EmptyScene scene="referrals" title={t('brought.none')} why={t('brought.noneWhy')} />
    </Area>
  ) : (
    <Area id="referral-people" sign="account" title={t('brought.title')}>
      {people}
      {monthly}
    </Area>
  );
  return (
    <>
      <Areas split="2-1">{links}{credit}</Areas>
      {earning ? <Areas split="2-1">{brought}<LevelPath t={t} me={me} /></Areas> : brought}
      {codes}
    </>
  );
}
