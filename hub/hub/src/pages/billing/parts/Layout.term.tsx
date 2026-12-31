// The same parts in the terminal, one below the other, as they always stood.
import { Row, Stack } from '@kit';
import { WhatYouCanDo } from '../free/WhatYouCanDo';
import { Section } from './Bits';
import type * as Web from './Layout';
import s from './parts.module.css';

export const WalletLayout: typeof Web.WalletLayout = ({ wallet, dates, children }) => (
  <>
    <div className={s.walletOverview}>{wallet}{dates}</div>
    {children}
  </>
);

export const PlansLayout: typeof Web.PlansLayout = ({ t, titleRef, notice, manage, controls, offers, free, metal, compare, notes, included, links }) => (
  <>
    <Section id="plans" title={t('plans')} titleHidden titleRef={titleRef}>
      <Stack gap={4}>{notice}<Row gap={4} wrap>{controls}{manage}</Row>{offers}{free}{metal}{compare}{notes}</Stack>
    </Section>
    <WhatYouCanDo />
    <Section id="plans-included" title={t('plans.more.all.title')}>{included}</Section>
    {links}
  </>
);
