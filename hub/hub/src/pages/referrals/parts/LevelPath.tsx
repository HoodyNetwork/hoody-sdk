// The two levels as stops on a road. It is never a progress bar: a privacy band and a live count must not suggest that a
// particular number of signups is enough.
import { RowNote, SrOnly, Why } from '@kit';
import { pageFaq } from '../faq';
import type { Me } from '../logic';
import { BandValue } from './Counts';
import s from './look.module.css';
import { Area, Reading } from '@kit/look';
import type { T } from './types';

export function LevelPath({ t, me, preview = false }: { t: T; me: Me; preview?: boolean }) {
  const { byId } = pageFaq(t);
  const creator = !preview && me.level === 'creator';
  const referrer = !preview && me.level === 'referrer';
  const n = me.creatorThreshold;
  const base = preview || referrer ? me.ratePercent : '';
  const high = creator ? me.ratePercent : me.creatorRatePercent;
  const target = n === null ? t('path.noTarget') : t('path.target', { n });
  const rate = (r: string) => (r ? t('levels.rate', { rate: r }) : t('levels.share'));
  return (
    <Area id="referral-levels" sign="referrals" title={t(preview ? 'ladder.label' : 'road.title')}>
      {!preview && me.level === 'unknown' && <p className={s.say}>{t('levels.captionUnknown')}</p>}
      <ol className={s.road}>
        <li className={s.stop} data-here={referrer ? '' : undefined}>
          <strong className={s.figure}>{creator ? t('levels.referrer') : rate(base)}</strong>
          {!creator && <span className={s.here}>{t('levels.referrer')}</span>}
          <span className={s.small}>{referrer ? t('road.now') : creator ? t('path.base') : t('levels.fromJoin')}</span>
        </li>
        <li className={s.stop} data-here={creator ? '' : undefined}>
          <strong className={s.figure}>{rate(high)}</strong>
          <span className={s.here}>{t('levels.creator')}</span>
          <span className={s.small}>{creator ? t('road.now') : target}</span>
        </li>
      </ol>
      {!preview && <Reading value={<BandValue t={t} value={me.creatorCustomers} />} label={<>{t('path.n.progress')}{creator && <SrOnly> {target}</SrOnly>}</>} />}
      <div className={s.end} id="referral-earn">
        <Why question={t('path.how')} faq={{ item: byId.creator, label: t('stand.how') }}>
          {creator && <RowNote>{target}</RowNote>}
          <RowNote>{t('path.terms')}</RowNote>
          <RowNote>{t('path.access')}</RowNote>
        </Why>
      </div>
    </Area>
  );
}
