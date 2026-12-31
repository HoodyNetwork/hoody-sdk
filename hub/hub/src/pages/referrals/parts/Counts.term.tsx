// The three independent totals retain the API's privacy bands. Real numbers stand out
// while word bands ("Fewer than 3", "None yet") stay in calm body font; the privacy
// caption appears only when at least one row shows a band.
import { AnatomySection, RowNote, SettingGroup, SettingRow, SignText } from '@kit';
import { bandWords, type Me } from '../logic';
import type { T } from './types';

const signs = { signedUp: 'account', paying: 'wallet', active: 'pulse' } as const;

/** Real numbers in primary ink; word bands ("Fewer than 3", "None yet") in muted body font. */
export function BandValue({ t, value }: { t: T; value: string | null }) {
  const band = bandWords(value);
  const text = t(band.k, band.v);
  if (band.k === 'band.n') return <bdi>{text}</bdi>;
  return <RowNote><bdi>{text}</bdi></RowNote>;
}

/** Show each total with its definition and keep the privacy note beside any masked counts. Only Paying has more to say than
 *  its line does, so only Paying has a tip. */
export function Counts({ t, me }: { t: T; me: Me }) {
  const rows: { id: keyof typeof signs; label: string; hint: string; tip?: string; value: string | null }[] = [
    { id: 'signedUp', label: t('counts.signedUp'), hint: t('counts.signedUpHint'), value: me.counts.signedUp },
    { id: 'paying', label: t('counts.paying'), hint: t('counts.payingHint'), tip: t('tip.paying'), value: me.counts.paying },
    { id: 'active', label: t('counts.active'), hint: t('counts.activeHint'), value: me.counts.active },
  ];
  const hasBand = rows.some((r) => bandWords(r.value).k === 'band.few');
  return (
    <AnatomySection id="referral-people" headingStyle="feature" title={t('counts.label')} state={{ kind: 'ready' }}>
      <SettingGroup>
        {rows.map((r) => (
          <SettingRow key={r.id} fact label={<SignText sign={{ pixel: signs[r.id] }}>{r.label}</SignText>} {...(r.tip ? { info: r.tip } : {})} help={r.hint}>
            <BandValue t={t} value={r.value} />
          </SettingRow>
        ))}
      </SettingGroup>
      {hasBand && <RowNote>{t('counts.caption')}</RowNote>}
    </AnatomySection>
  );
}
