// The two steps are levels, not a numeric progress bar. A privacy band and
// a live count must never imply that a particular number of signups is enough.
// Stat typography is reserved for real percentages/numbers; words stay in calm body font.
import { AnatomySection, Icon, Ledger, Row, RowNote, Stack, Why, WidgetStat } from '@kit';
import { pageFaq } from '../faq';
import type { Me } from '../logic';
import { BandValue } from './Counts';
import s from './parts.module.css';
import type { T } from './types';

export function LevelPath({ t, me, preview = false }: { t: T; me: Me; preview?: boolean }) {
  const { byId } = pageFaq(t);
  const creator = !preview && me.level === 'creator';
  const referrer = !preview && me.level === 'referrer';
  const n = me.creatorThreshold;
  const base = preview || referrer ? me.ratePercent : '';
  const high = creator ? me.ratePercent : me.creatorRatePercent;
  const target = n === null ? t('path.noTarget') : t('path.target', { n });
  return (
    <AnatomySection
      id="referral-levels"
      title={t('ladder.label')}
      headingStyle="feature"
      state={{ kind: 'ready' }}
      description={!preview && me.level === 'unknown' ? t('levels.captionUnknown') : undefined}
    >
      <div className={s.path}>
        <Stack gap={1}>
          {base ? (
            <WidgetStat value={t('levels.rate', { rate: base })} caption={t('levels.referrer')} />
          ) : creator ? (
            <WidgetStat value="—" caption={`${t('levels.referrer')} · ${t('path.base')}`} tone="neutral" />
          ) : (
            <Stack gap={1}>
              <RowNote>{t('level.notKnown')}</RowNote>
              <RowNote>{t('levels.referrer')}</RowNote>
            </Stack>
          )}
          <Row gap={1} align="center">{referrer && <Icon name="check" size="sm" />}<RowNote>{referrer ? t('path.now') : t('levels.fromJoin')}</RowNote></Row>
        </Stack>
        <div className={s.pathArrow}><Icon name="arrow-right" size="lg" /></div>
        <Stack gap={1}>
          {high ? (
            <WidgetStat value={t('levels.rate', { rate: high })} caption={t('levels.creator')} />
          ) : (
            <Stack gap={1}>
              <RowNote>{t('level.notKnown')}</RowNote>
              <RowNote>{t('levels.creator')}</RowNote>
            </Stack>
          )}
          <Row gap={1} align="center">{creator && <Icon name="check" size="sm" />}<RowNote>{creator ? t('path.now') : target}</RowNote></Row>
        </Stack>
      </div>
      {!preview && (
        <Ledger
          label={t('path.progress')}
          rows={[{
            id: 'qualifying',
            label: t('path.progress'),
            amount: <BandValue t={t} value={me.creatorCustomers} />,
          }]}
        />
      )}
      <div id="referral-earn">
        <Why question={t('path.how')} faq={{ item: byId.creator, label: t('stand.how') }}>
          {creator && <RowNote>{target}</RowNote>}
          <RowNote>{t('path.terms')}</RowNote>
          <RowNote>{t('path.access')}</RowNote>
        </Why>
      </div>
    </AnatomySection>
  );
}
