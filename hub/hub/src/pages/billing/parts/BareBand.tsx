import { Button, CountryFlag, CutFrame, Icon, Row, RowNote, Stack } from '@kit';
import { Rack } from '../concept/Rack';
import s from '../concept/Showroom.module.css';
import { money } from '../servers/logic';
import { type BareBandProps, barePillars } from './BareBand.pure';
import { EmailLine } from './PlanOffer';

export type { BareBandProps } from './BareBand.pure';

/**
 * Bare metal as the fourth offer: what a whole machine is for (privacy, isolation, power and a place of its own) in
 * words true of every machine, so they never wait for the market read; the price and the countries join once it is in.
 */
export function BareBand({ t, open, facts, quiet, email }: BareBandProps) {
  const title = t('bare.title');
  const codes = facts?.countryCodes ?? [];
  return (
    <CutFrame role="group" aria-label={t('plans.bareMetal')} className={s.bare} innerClassName={s.bareBody}>
      <div className={s.bareHead}>
        <div className={s.bareArt}><Rack /></div>
        <div className={s.copy}>
          <Stack gap={2}>
            <div className={s.eyebrow}><bdi>{t('plans.bareMetal')}</bdi></div>
            <div className={s.name} role="heading" aria-level={3}><bdi>{title}</bdi></div>
            <bdi className={s.bareLede}>{t('bare.lede')}</bdi>
            <Row gap={1}><Icon name="clock" size="sm" /><RowNote>{t('bare.instant')}</RowNote></Row>
            {email && <EmailLine t={t} limits={email.limits} />}
          </Stack>
        </div>
        <Stack gap={3} align="end" className={s.bareAct}>
          {facts && (
            <div className={s.rate}>
              <bdi className={s.per}>{t('bare.from')}</bdi>
              <bdi className={s.amount}>{t('buy.perMonthShort', { price: money(facts.fromCents) })}</bdi>
            </div>
          )}
          <Button variant={quiet ? 'secondary' : 'primary'} iconEnd="arrow-right" onPress={open}>{t('plans.browseMachines')}</Button>
        </Stack>
      </div>
      <div className={s.pillars}>
        {barePillars(t, codes.length).map((p) => (
          <div key={p.id} className={s.pillar}>
            <Row gap={2}><Icon name={p.icon} size="sm" /><bdi className={s.use}>{p.head}</bdi></Row>
            <bdi className={s.per}>{p.body}</bdi>
            {p.id === 'where' && codes.length > 0 && (
              <span className={s.flags} aria-hidden="true">
                {codes.map((c) => <CountryFlag key={c} code={c} />)}
              </span>
            )}
          </div>
        ))}
      </div>
    </CutFrame>
  );
}
