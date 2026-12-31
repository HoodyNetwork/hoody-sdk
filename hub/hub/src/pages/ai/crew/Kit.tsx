// The person's own plans side by side (Claude, Google, OpenAI), each with its state and what is left of it.
// Draws only: every value and every press is the page's own (models/PlanReadings.tsx).
import { CutFrame, Icon, Meter, SrOnly, formatDateTime, useStrings, type IconName } from '@kit';
import type { AgyQuota } from '../acp';
import strings from './crew.strings.en.json';
import s from './crew.module.css';

/** What is left on an account: its tightest window as a bar. */
function Left({ quota }: { quota: readonly AgyQuota[] }) {
  const t = useStrings(strings);
  const q = [...quota].sort((a, b) => a.remainingPct - b.remainingPct)[0];
  if (!q) return null;
  return (
    <span className={s.left}>
      <Meter value={q.remainingPct} size="fill" tone="neutral" label={t('acc.leftName', { pool: q.pool, pct: q.remainingPct, when: formatDateTime(q.resetsAt) })} />
      <span className={s.leftWords}>
        <span>{t(q.window === 'weekly' ? 'acc.week' : 'acc.hours')}</span>
        <strong>{t('acc.left', { pct: q.remainingPct })}</strong>
      </span>
    </span>
  );
}

export interface PlanTile {
  id: string;
  icon: IconName;
  name: string;
  /** Signed in, needs setup, not checked yet: the page's own words. */
  state: string;
  /** Said where no reading exists. */
  about: string;
  quota?: readonly AgyQuota[] | null | undefined;
  /** What a press does, for a screen reader. */
  opens: string;
  onPress: () => void;
}

/** All three equal; a press opens the plan's settings. */
export function PlanTiles({ items, label }: { items: readonly PlanTile[]; label: string }) {
  return (
    <ul className={`${s.brains} ${s.plans}`} aria-label={label}>
      {items.map((b) => (
        <li key={b.id}>
          <CutFrame innerClassName={s.plate}>
            <button type="button" className={s.brain} onClick={b.onPress}>
              <span className={s.brainHead}>
                <span className={s.logo}><Icon name={b.icon} /></span>
                <span className={s.brainName}><strong>{b.name}</strong><span className={s.state}>{b.state}</span></span>
                <Icon name="chevron-right" size="sm" />
                <SrOnly>{b.opens}</SrOnly>
              </span>
              <span className={s.brainFoot}>{b.quota?.length ? <Left quota={b.quota} /> : <span className={s.about}>{b.about}</span>}</span>
            </button>
          </CutFrame>
        </li>
      ))}
    </ul>
  );
}
