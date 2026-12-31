// How much of a limit is used: the figure with its words, and a bar over the whole width under it. Two forms with one bar:
//   Gauges, Gauge     a few limits side by side, each in a box of its own
//   GaugeRows         a list by name: the names, the bars and the amounts each on one common edge
// A box or a row with `href` is a link as a whole and shows it under the pointer; one without stays still. The bar is true to
// scale (2 px at least for any use), so 12 of 2,000 never looks like a tenth. From 90 % on it takes the warning colour by itself
// (`gaugeTone`); `calm` keeps it plain where being full is normal (a cache).
import type { ReactNode } from 'react';
import { Link } from '../controls/Link';
import { StatusPill } from '../data/Display';
import { FigureWords } from '../data/FigureWords';
import { Icon } from '../icons';
import s from './Gauges.module.css';

export interface GaugeBar {
  /** Used part of the limit, 0 to 100. */
  share: number;
  /** The whole reading in words, for a screen reader ("Emails sent today: 12 of 2,000"). */
  says: string;
  calm?: boolean | undefined;
}

/** The warning colour of a limit: from 90 % on, unless being full is normal. */
export const gaugeTone = ({ share, calm }: Pick<GaugeBar, 'share' | 'calm'>): 'warn' | undefined => (!calm && share >= 90 ? 'warn' : undefined);

/** The bar alone, as wide as the place it is given: beside a figure in a table or a row. */
export function Bar({ share, says, calm }: GaugeBar) {
  const v = Number.isFinite(share) ? Math.max(0, Math.min(100, share)) : 0;
  return (
    <span className={s.bar} role="meter" aria-label={says} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-valuetext={says} data-tone={gaugeTone({ share: v, calm })}>
      {v > 0 && <span style={{ inlineSize: `${v}%` }} />}
    </span>
  );
}

export interface GaugeProps extends Omit<GaugeBar, 'share'> {
  /** Left out where the used part is not known: no bar then. */
  share?: number | undefined;
  value: ReactNode;
  /** The limit, right after the figure ("of 100"). */
  of: ReactNode;
  /** What is counted, in a few words that go on from the figure. */
  label: ReactNode;
  /** A warning in a few words, after the label ("Almost at the limit"). */
  warns?: string | undefined;
  href?: string | undefined;
}

/** `items`: the same boxes as data, where they come from a list (each with an `id`). */
export function Gauges({ children, items, label }: { children?: ReactNode; items?: readonly (GaugeProps & { id: string })[] | undefined; label: string }) {
  return <ul className={s.gauges} aria-label={label}>{items?.map(({ id, ...x }) => <Gauge key={id} {...x} />)}{children}</ul>;
}

export function Gauge({ value, of, label, warns, href, share, ...bar }: GaugeProps) {
  const tone = share === undefined ? undefined : gaugeTone({ ...bar, share });
  const inside = <><span className={s.head}><FigureWords value={value} of={of} words={warns ? <>{label} <StatusPill tone="warn" dot>{warns}</StatusPill></> : label} {...(tone ? { tone } : {})} />{href && <span className={s.go}><Icon name="chevron-right" size="sm" /></span>}</span>{share !== undefined && <Bar {...bar} share={share} />}</>;
  return <li className={s.cell}>{href ? <Link variant="plain" href={href} className={s.gauge!}>{inside}</Link> : <div className={s.gauge}>{inside}</div>}</li>;
}

export interface GaugeRow {
  id: string;
  name: string;
  /** What stands under the name, quieter. */
  line?: ReactNode;
  /** The amount in words ("4 of 1,000"). */
  amount: ReactNode;
  /** Without a limit to measure against there is no bar. */
  bar?: GaugeBar | undefined;
  /** A state beside the amount (close to its limit). */
  state?: ReactNode;
  href?: string | undefined;
}

export function GaugeRows({ items, label }: { items: readonly GaugeRow[]; label: string }) {
  const opens = items.some((x) => x.href);
  return (
    <div className={s.box}>
      <ul className={s.rows} aria-label={label}>
        {items.map(({ id, name, line, amount, bar, state, href }) => {
          const inside = (
            <>
              <span className={s.words}><bdi className={s.name}>{name}</bdi>{line && <span className={s.line}>{line}</span>}</span>
              <span className={s.track}>{bar && <Bar {...bar} />}</span>
              <span className={s.amount}>{state}{amount}</span>
              {opens && <span className={s.go}>{href && <Icon name="chevron-right" size="sm" />}</span>}
            </>
          );
          return <li key={id} className={s.item}>{href ? <Link variant="plain" href={href} className={s.row!}>{inside}</Link> : <div className={s.row}>{inside}</div>}</li>;
        })}
      </ul>
    </div>
  );
}
