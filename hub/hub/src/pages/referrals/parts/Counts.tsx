// The three independent totals retain the API's privacy bands: "Fewer than 3", in the same words as the note under
// them, which appears only when at least one total is a band.
import { SrOnly } from '@kit';
import { Reading, Readings, Term } from '@kit/look';
import { bandWords, type Me } from '../logic';
import s from './look.module.css';
import type { T } from './types';

/** A band as it is said everywhere: "Fewer than 3" in words. Nobody yet is the figure 0, "None yet" for a screen reader. */
export function BandValue({ t, value }: { t: T; value: string | null }) {
  const band = bandWords(value);
  if (band.k !== 'band.none') return <bdi>{t(band.k, band.v)}</bdi>;
  return <><bdi aria-hidden="true">{t('band.n', { n: '0' })}</bdi><SrOnly>{t(band.k)}</SrOnly></>;
}

export function Counts({ t, me }: { t: T; me: Me }) {
  const rows = [
    { id: 'signedUp', label: t('counts.n.signedUp'), tip: t('counts.signedUpHint'), value: me.counts.signedUp },
    { id: 'paying', label: t('counts.n.paying'), tip: t('tip.paying'), value: me.counts.paying },
    { id: 'active', label: t('counts.n.active'), tip: t('counts.activeHint'), value: me.counts.active },
  ];
  return (
    <div role="group" aria-label={t('counts.label')}>
      {/* A real number leads; "Fewer than 3" is a line of text beside it. */}
      <Readings line>
        {rows.map((r) => <Reading key={r.id} size={bandWords(r.value).k === 'band.few' ? 'quiet' : 'md'} value={<BandValue t={t} value={r.value} />} label={<Term tip={r.tip}>{r.label}</Term>} />)}
      </Readings>
      {rows.some((r) => bandWords(r.value).k === 'band.few') && <p className={s.caption}>{t('counts.caption')}</p>}
    </div>
  );
}
