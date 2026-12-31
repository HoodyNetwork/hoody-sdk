// Where the parts of Wallet & usage and of Plans stand on the web.
import type { ReactNode } from 'react';
import { Section, type T } from './Bits';
import s from './look.module.css';

/** The sheet (it holds the wallet's own lines), then the servers. The terminal draws the wallet and the dates apart. */
export function WalletLayout({ dates, children }: { wallet: ReactNode; dates: ReactNode; children: ReactNode }) {
  return <>{dates}{children}</>;
}

export interface PlansLayoutProps {
  t: T;
  titleRef?: (el: HTMLElement | null) => void;
  notice: ReactNode;
  /** The way to the servers the account has (the terminal; the web has it in the menu). */
  manage: ReactNode;
  controls: ReactNode;
  offers: ReactNode;
  /** The comparison leads: it stands in the plans' own area, open. */
  table: boolean;
  free: ReactNode;
  metal: ReactNode;
  compare: ReactNode;
  notes: ReactNode;
  included: ReactNode;
  links: ReactNode;
}

export function PlansLayout({ t, titleRef, notice, controls, offers, table, free, metal, compare, notes, included, links }: PlansLayoutProps) {
  const plans = (
    <Section id="plans" sign="server" title={t(table ? 'plans.cmp.title' : 'plans.area')} titleRef={titleRef} foot={free || undefined}>
      <div className={s.controls}>{controls}</div>
      {offers}
      {table && compare}
    </Section>
  );
  return (
    <>
      {notice}
      {plans}
      {metal}
      <Section id="plans-included" sign="hub" title={t('plans.more.all.title')} foot={links}>
        {included}
        {!table && compare}
        {notes}
      </Section>
    </>
  );
}
