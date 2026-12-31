// The list's text cells, kept out of view.tsx so the terminal sibling can draw them with its own prims.
// `termNameCell` is null on web; the terminal sibling (NameCell.term.tsx) draws the name with kit MarkCell.
import { Icon, MarkCell, PixelSign, SignText, RowNote, When, useLineColumn, useStrings } from '@kit';
import s from './SummaryLine.module.css';
import type { ReactNode } from 'react';
import type { SchedRow } from '../logic';
import strings from '../strings.en.json';
import { signOf } from './ahead/rows';
import { type Zone, lastTone, nextCellText, nextShort, nextText, whenText } from './words';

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
 *  When `showKind` is true (table presentation), the kind sits on line 2 until the table has room for a column of it; in
 *  list/timeline rows, kind joins ScheduleCell. */
export function NameCell({ row, showKind = false, children }: { row: SchedRow; showKind?: boolean; children: ReactNode }) {
  const t = useStrings(strings);
  const beside = useLineColumn('kind');
  return (
    <MarkCell
      mark={<PixelSign name={signOf(row.src)} />}
      after={row.attention && lastTone(row.last) !== 'danger' && <Icon name="warn" tone="danger" size="sm" label={t('f.attention')} />}
      keepAfter
    >
      <span className={s.lines}>
        <bdi><strong>{children}</strong></bdi>
        {showKind && !beside && <RowNote>{t(row.src === 'loop' ? 'kind.loopEnds' : (`kind.${row.src}` as 'kind.cron'))}</RowNote>}
      </span>
    </MarkCell>
  );
}

/** The next run on a narrow list row: relative time and the scheduled clock together, on a phone (`oneLine`) side by side. */
export function NextLine({ row, now, zone, oneLine, rule }: { row: SchedRow; now: number; zone: Zone; oneLine?: boolean; /** Its schedule in words, on the same line; the clock time is then the hover's. */ rule?: ReactNode }) {
  const t = useStrings(strings);
  const n = nextShort(t, row, now, zone);
  if (rule) {
    return <SignText sign={{ icon: 'clock' }}><span>{'at' in row.next && n ? <When at={row.next.at} text={n.rel} /> : nextCellText(t, row, now, zone)}{' · '}{rule}</span></SignText>;
  }
  if ('at' in row.next && n) {
    if (oneLine) return <SignText sign={{ icon: 'clock' }}><span><When at={row.next.at} text={n.rel} />{n.clock && <>{' · '}<When at={row.next.at} text={n.clock} /></>}</span></SignText>;
    return (
      <SignText sign={{ icon: 'clock' }}>
        <span className={s.lines}>
          <When at={row.next.at} text={t('next.shortIn', { rel: n.rel })} />
          {n.clock && <RowNote><When at={row.next.at} text={n.clock} /></RowNote>}
        </span>
      </SignText>
    );
  }
  return <SignText sign={{ icon: 'clock' }}><bdi>{nextCellText(t, row, now, zone)}</bdi></SignText>;
}

/** When a last result was, on the reader's clock: under it, until the table has room for a column of it. */
export function LastWhen({ row, now, zone }: { row: SchedRow; now: number; zone: Zone }) {
  const t = useStrings(strings);
  const beside = useLineColumn('lastAt');
  if (beside || row.last.at == null) return null;
  return <RowNote><When at={row.last.at} text={whenText(t, row.last.at, now, zone, 'mine')} /></RowNote>;
}

/** The schedule in words; pointing at it says its hours on its own clock and the raw expression (words.ts ruleTip). */
export function ScheduleCell({ tip, children, inset }: { tip: string | undefined; children: ReactNode; inset?: boolean }) {
  return (
    <span title={tip}>
      {inset ? <MarkCell>{children}</MarkCell> : children}
    </span>
  );
}

/** The next run in the table/timeline lead: relative time and uniform clock, with exact local date/time on hover. */
export function NextCell({ row, now, zone }: { row: SchedRow; now: number; zone: Zone }) {
  const t = useStrings(strings);
  const n = nextShort(t, row, now, zone);
  const beside = useLineColumn('time');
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
        {!beside && n?.clock && 'at' in row.next && (
          <RowNote><When at={row.next.at} text={n.clock} /></RowNote>
        )}
      </span>
    </span>
  );
}
