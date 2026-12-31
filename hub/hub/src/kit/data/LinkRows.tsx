// LinkRows: a short list of places to go, one large row each: an icon, the words, a muted note when there is one, and an
// arrow at the end. The whole row is the link, so it is easy to hit. Two columns where there is room (read down the first,
// then down the second; an odd last row stands under both), three rows side by side on a wide page, one column on a phone.
// Use ItemList for rows with facts or actions, ActionCards for cards that explain a thing, and DataTable for anything
// that is searched, sorted or picked.
import type { CSSProperties, ReactNode } from 'react';
import { Link as AriaLink } from 'react-aria-components';
import { Icon, type IconName } from '../icons';
import { PixelSign, type PixelSignName } from '../PixelSign';
import s from './LinkRows.module.css';

export interface LinkRow {
  id: string;
  /** Decorative: the words name the row. */
  icon: IconName;
  /** A drawn sign in place of the icon: the one the menu has for the same thing. */
  pixel?: PixelSignName;
  label: string;
  /** A few muted words after the label (under it where the row is narrow): what it covers. */
  note?: ReactNode;
  /** A Hub path. */
  href: string;
}

export interface LinkRowsProps {
  /** The list's accessible name. */
  label: string;
  /** Rows in reading order. */
  rows: readonly LinkRow[];
  /** Drawn signs at the size of a line of text (16 px), where the rows stand among lines with such signs. */
  smallSigns?: boolean;
}

/** Large link rows in one frame. */
export function LinkRows({ label, rows, smallSigns }: LinkRowsProps) {
  // How many rows each of two columns holds. The last row of an odd list stands under both, over the whole width.
  const half = { '--link-rows-half': Math.floor(rows.length / 2) || 1 } as CSSProperties;
  const odd = rows.length % 2 === 1;
  return (
    <div className={s.box}>
      <ul className={s.list} aria-label={label} style={half} data-link-rows={rows.length === 3 ? 'three' : ''}>
        {rows.map((r, i) => (
          <li key={r.id} className={s.item} data-link-row={r.id} data-last-odd={odd && i === rows.length - 1 ? '' : undefined}>
            <AriaLink href={r.href} className={s.row}>
              {r.pixel ? <PixelSign name={r.pixel} size={smallSigns ? 18 : 22} /> : <Icon name={r.icon} size="sm" />}
              <span className={s.words}>
                <span className={s.label}>{r.label}</span>
                {r.note !== undefined && <> <span className={s.note}>{r.note}</span></>}
              </span>
              <Icon name="arrow-right" size="sm" className={s.end} />
            </AriaLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
