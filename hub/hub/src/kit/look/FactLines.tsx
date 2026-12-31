// Facts of a thing: each label with its value right beside it, never pulled to both ends of a wide card. As many columns as the
// width gives, all labels and all values of a column on one edge each. A fact with `href` is a link as a whole line and shows it
// under the pointer; one without stays still.
import type { ReactElement, ReactNode } from 'react';
import { Link } from '../controls/Link';
import { IdChip } from '../data/Ids';
import { Icon } from '../icons';
import s from './FactLines.module.css';

export interface FactLine {
  label: string;
  value?: ReactNode;
  /** An id: shown short, with its copy button, in place of `value`. */
  id?: string | undefined;
  href?: string | undefined;
  /** Puts the line in a hover card (ServerHover, ComputerHover). The web only: a terminal has no pointer to rest. */
  hover?: ((line: ReactElement) => ReactNode) | undefined;
}

/** `long`: values of several words or lines (a processor, drives): one column unless there is room for two wide ones. */
export function FactLines({ items, label, long = false }: { items: readonly FactLine[]; label: string; long?: boolean }) {
  return (
    <ul className={s.lines} aria-label={label} data-long={long ? '' : undefined}>
      {items.map((f) => {
        const inside = <><span className={s.label}>{f.label}</span><span className={s.value}>{f.id === undefined ? f.value : <IdChip id={f.id} />}</span></>;
        const line = f.href ? <Link variant="plain" href={f.href} className={s.line!}>{inside}<span className={s.go}><Icon name="chevron-right" size="sm" /></span></Link> : <div className={s.line}>{inside}</div>;
        return <li key={f.label} className={s.item}>{f.hover ? f.hover(line) : line}</li>;
      })}
    </ul>
  );
}
