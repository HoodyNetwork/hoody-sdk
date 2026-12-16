// The list's text cells, kept out of view.tsx so the terminal sibling can draw them with its own prims.
// `termNameCell` is null on web; the terminal sibling (NameCell.term.tsx) draws the name with kit MarkCell.
import { Icon, RowNote, When, useStrings } from '@kit';
import s from './SummaryLine.module.css';
import type { ReactNode } from 'react';
import type { SchedRow } from '../logic';
import strings from '../strings.en.json';
import { type Zone, lastTone, nextCellText, nextShort, nextText } from './words';

export interface NameCellProps {
  /** The row needs attention: a warn mark before the name. */
  attention: boolean;
  /** The mark's spoken label. */
  attentionLabel: string;
  name: string;
  /** A secondary label after the name (Schedules' kind tag). */
  after?: ReactNode;
}

export const termNameCell: ((p: NameCellProps) => ReactNode) | null = null;

/** The name cell: kind icon, strong name, and attention mark only when LastPill isn't already danger.
 *  When `showKind` is true (table presentation), the kind sits on line 2; in list/timeline rows, kind joins ScheduleCell. */
export function NameCell({ row, showKind = false, children }: { row: SchedRow; showKind?: boolean; children: ReactNode }) {
  const t = useStrings(strings);
  return (
    <span className={s.job}>
      <Icon tone={row.src === 'curl' ? 'ok' : row.src === 'exec' ? 'warn' : 'ink'} name={row.src === 'curl' ? 'globe' : row.src === 'exec' ? 'scripts' : row.src === 'loop' ? 'reload' : row.src === 'timer' ? 'clock' : 'terminal'} />
      <span className={s.lines}>
        <bdi><strong>{children}</strong></bdi>
        {showKind && <RowNote>{t(`kind.${row.src}` as 'kind.cron')}</RowNote>}
      </span>
      {row.attention && lastTone(row.last) !== 'danger' && <Icon name="warn" tone="danger" size="sm" label={t('f.attention')} />}
    </span>
  );
}

/** The next run on a narrow list row: compact relative time with the exact moment on hover. */
export function NextLine({ row, now, zone }: { row: SchedRow; now: number; zone: Zone }) {
  const t = useStrings(strings);
  const n = nextShort(t, row, now, zone);
  if ('at' in row.next && n) {
    return (
      <span className={s.inlineTime}>
        <Icon name="clock" size="sm" />
        <When at={row.next.at} text={t('next.shortIn', { rel: n.rel })} />
      </span>
    );
  }
  return <span className={s.inlineTime}><Icon name="clock" size="sm" /><bdi>{nextCellText(t, row, now, zone)}</bdi></span>;
}

/** The schedule in words (and kind prefix in list/timeline rows), with the raw expression on hover when present. */
export function ScheduleCell({ row, children, inset, withKind }: { row: SchedRow; children: ReactNode; inset?: boolean; withKind?: boolean }) {
  const t = useStrings(strings);
  const kind = withKind ? `${t(`kind.${row.src}` as 'kind.cron')} · ` : '';
  return (
    <span className={inset ? s.inset : undefined} title={row.sched.expr ? t('tip.expr', { expr: row.sched.expr }) : undefined}>
      {kind}{children}
    </span>
  );
}

/** The next run in the table/timeline lead: relative time and uniform clock, with exact local date/time on hover. */
export function NextCell({ row, now, zone }: { row: SchedRow; now: number; zone: Zone }) {
  const t = useStrings(strings);
  const n = nextShort(t, row, now, zone);
  return (
    <span className={s.moment} data-timed={!!n} title={'at' in row.next ? undefined : nextText(t, row, now, zone)}>
      <span className={s.track} aria-hidden="true">
        <svg width="16" height="100%" focusable="false">
          <line x1="8" x2="8" y1="0" y2="100%" stroke="currentColor" opacity="0.24" />
          <circle cx="8" cy="50%" r={n ? 5 : 3} fill="currentColor" />
        </svg>
      </span>
      <span className={s.lines}>
        {n && 'at' in row.next ? (
          <bdi><strong><When at={row.next.at} text={n.rel} /></strong></bdi>
        ) : (
          <RowNote>{nextCellText(t, row, now, zone)}</RowNote>
        )}
        {n?.clock && 'at' in row.next && (
          <RowNote><When at={row.next.at} text={n.clock} /></RowNote>
        )}
      </span>
    </span>
  );
}
