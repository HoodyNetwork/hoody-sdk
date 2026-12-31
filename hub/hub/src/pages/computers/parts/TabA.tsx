// Computer tab columns, launcher rows and access settings.
import { Icon, PixelSign, Stack, type IconName, type PixelSignName } from '@kit';
import { useId, type ReactNode } from 'react';
import { RowAddress } from './RowAddress';
import s from './TabA.module.css';

/** A tab's content: its plate, then its groups, one gap between them. */
export function TabColumn({ children, gap = 4 }: { children: ReactNode; gap?: 2 | 4 }) {
  return <Stack gap={gap} className={s.tab}>{children}</Stack>;
}

/** Groups side by side on a wide tab: each child is one column. */
export function TabCols({ children }: { children: ReactNode }) {
  return <div className={s.cols}>{children}</div>;
}

/** One block that keeps the card's inset in a flush section body (a command between two lists of rows). */
export function Padded({ children }: { children: ReactNode }) {
  return <div className={s.padded}>{children}</div>;
}

/** Two equal parts of a flush section body, a seam between them: side by side on a wide tab, else one below the other. */
export function Halves({ children }: { children: ReactNode }) {
  return <div className={s.halves}>{children}</div>;
}

/** One part of Halves, holding a SubSection: its title band runs to the part's edges. */
export function Half({ children }: { children: ReactNode }) {
  return <div className={s.half}>{children}</div>;
}

/** A list of rows, edge to edge in a flush section body; `across={2}` runs two columns on a wide tab. */
export function Rows({ label, across = 1, children }: { label: string; across?: 1 | 2; children: ReactNode }) {
  return (
    <ul className={s.rows} aria-label={label} data-across={across}>
      {children}
    </ul>
  );
}

/** One row: a lead mark, the name and one quiet line as a single press target, then frameless actions. The press target
 *  is a button; its accessible name is the name followed by the quiet line. */
export function PressRow({ icon, sign, name, meta, address, about, aboutShown, isDisabled, onPress, actions }: {
  icon: IconName;
  /** The program's drawn sign, as the left menu has it, in place of `icon`. */
  sign?: PixelSignName | undefined;
  name: string;
  meta: ReactNode;
  /** The address the row opens (kit AddressText, which masks it), after `meta` on the same line: it gives way first when
   *  the row is narrow. */
  address?: ReactNode;
  /** What the row opens, in a sentence: said to screen readers only, the name says it to the eye. */
  about?: string;
  /** Where the name does not say it to the eye: `about` is drawn too, whole, under the quiet line. */
  aboutShown?: boolean;
  isDisabled?: boolean;
  onPress: () => void;
  actions?: ReactNode;
}) {
  const aboutId = useId();
  return (
    <li className={s.row} data-press="true" {...(isDisabled ? { 'data-disabled': 'true' } : {})}>
      <button type="button" className={s.rowMain} aria-describedby={about ? aboutId : undefined} disabled={isDisabled} onClick={onPress}>
        <span className={s.mark} data-sign={sign ? '' : undefined} aria-hidden="true">
          {sign ? <PixelSign name={sign} size={24} /> : <Icon name={icon} />}
        </span>
        <span className={s.rowText}>
          <strong className={s.rowName}>{name}</strong>
          {address === undefined ? (
            <span className={s.rowMeta}>{meta}</span>
          ) : (
            <span className={s.rowMeta} data-one-line="">
              <span className={s.keep}>{meta}</span>
              <RowAddress>{address}</RowAddress>
            </span>
          )}
          {/* Said once: the description below holds the same words. */}
          {about && aboutShown ? <span className={s.rowMeta} aria-hidden="true">{about}</span> : null}
        </span>
      </button>
      {about ? <span id={aboutId} hidden>{about}</span> : null}
      {actions}
    </li>
  );
}

/** A value's pieces side by side at the end of a ruled row. `beside`: words and what acts on them; long words wrap in
 *  their own room and the action stays beside them, never alone on a line below. */
export function End({ beside, children }: { beside?: boolean; children: ReactNode }) {
  return <span className={beside ? `${s.end} ${s.beside}` : s.end}>{children}</span>;
}

/** Two things that read as one (a padlock and its word): they wrap together. */
export function Keep({ children }: { children: ReactNode }) {
  return <span className={s.keep}>{children}</span>;
}

/** One quiet line about a choice (a rule it follows, what it costs), with the longer explanation behind `tip`. */
export function QuietNote({ children, tip }: { children: ReactNode; tip?: ReactNode }) {
  return (
    <p className={s.quietNote}>
      <span className={s.quietWords}>{children}</span>
      {tip}
    </p>
  );
}

/** The row a setting saves from, drawn only while there is something to save: a tinted band holding the kit footer
 *  (its state line, Discard, Save). */
export function SaveRow({ children }: { children: ReactNode }) {
  return <div className={s.saveRow}>{children}</div>;
}
