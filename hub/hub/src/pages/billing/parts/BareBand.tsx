import { CountryFlag, SignText, cx } from '@kit';
import { Area, Reading } from '@kit/look';
import { money } from '../servers/logic';
import { type BareBandProps, barePillars } from './BareBand.pure';
import { BrowseMachines } from './BrowseMachines';
import s from './look.module.css';
import { EmailLine } from './PlanOffer';

export type { BareBandProps } from './BareBand.pure';

/**
 * Bare metal beside the paid plans: what a whole machine is for (privacy, isolation, power and a place of its own) in
 * words true of every machine, so they never wait for the market read; the price and the countries join once it is in.
 */
export function BareBand({ t, open, facts, quiet, email }: BareBandProps) {
  const codes = facts?.countryCodes ?? [];
  return (
    <Area sign="server" title={t('bare.title')} note={t('bare.lede')} action={<BrowseMachines t={t} open={open} quiet={quiet} />}>
      {facts && <Reading value={t('buy.perMonthShort', { price: money(facts.fromCents) })} label={t('bare.n.lowest')} />}
      <ul className={cx(s.tiles, s.four)}>
        {barePillars(t, codes.length).map((p) => (
          <li key={p.id} className={s.tile}>
            <SignText sign={{ pixel: p.id === 'where' ? 'map' : p.id === 'own' ? 'server' : p.id === 'security' ? 'shield' : 'lock' }}>
              <bdi className={s.use}>{p.head}</bdi>
            </SignText>
            <bdi className={s.sentence}>{p.body}</bdi>
            {p.id === 'where' && codes.length > 0 && (
              <span className={s.flags} aria-hidden="true">{codes.map((c) => <CountryFlag key={c} code={c} />)}</span>
            )}
          </li>
        ))}
      </ul>
      <div className={s.links}>
        <SignText sign={{ pixel: 'clock' }}>{t('bare.instant')}</SignText>
        {email && <EmailLine t={t} limits={email.limits} />}
      </div>
    </Area>
  );
}
