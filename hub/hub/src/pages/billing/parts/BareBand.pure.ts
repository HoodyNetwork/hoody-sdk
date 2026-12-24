// What the Bare metal offer says, shared by the web band (BareBand.tsx) and the terminal's lines (BareBand.term.tsx).
import type { IconName } from '@kit';
import type { BareFacts } from '../plans-next';
import type { T } from './Bits.pure';
import type { IncludedEmail } from './PlanOffer.pure';

export interface BareBandProps {
  t: T;
  open: () => void;
  /** The market's facts (the price, the countries); null until they are read whole. */
  facts: BareFacts | null;
  quiet?: boolean;
  /** The email a rented machine includes, true of every machine, so it keeps its place when the market's facts arrive. */
  email?: IncludedEmail;
}

export interface BarePillar {
  id: 'privacy' | 'security' | 'own' | 'where';
  icon: IconName;
  head: string;
  body: string;
}

/** What a whole machine is for, in words true of every machine; the last names how many countries once they are read. */
export function barePillars(t: T, countries: number): BarePillar[] {
  return [
    { id: 'privacy', icon: 'eye-off', head: t('bare.privacy'), body: t('bare.privacyBody') },
    { id: 'security', icon: 'lock', head: t('bare.security'), body: t('bare.securityBody') },
    { id: 'own', icon: 'server', head: t('bare.own'), body: t('bare.ownBody') },
    { id: 'where', icon: 'globe', head: t('bare.where'), body: countries ? t('bare.whereBody', { count: countries }) : t('bare.whereBodyPlain') },
  ];
}
