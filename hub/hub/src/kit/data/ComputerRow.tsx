// A computer looks the same everywhere: its letter in its colour, its name, its state in words. ComputerRow is that row,
// ComputerRows a list of them (on a card, in a section); a picker, a menu or a table that draws its own rows takes the
// same pieces, ComputerLetter and ComputerStatePill, so no page words a state or colours a letter itself.
//   - The state is always said, running included, at the row's end with its dot.
//   - `place` (the server's name) belongs wherever a person chooses between computers; leave it out where the page
//     already names the server.
//   - The letter is decoration: the name beside it carries the identity.
import type { CSSProperties, ReactNode } from 'react';
import { computerColor, type ComputerShownState, type RealmColor } from '@core';
import { cx } from '../controls/Button';
import { CountryFlag } from '../controls/CountryFlag';
import { Link } from '../controls/Link';
import { ComputerMark } from './ComputerMark';
import { COMPUTER_STATE_TONE, useComputerStateWord, useComputerStateWords, type ComputerRowItem } from './ComputerRow.pure';
import { Monogram, StatusPill } from './Display';
import s from './ComputerRow.module.css';

export { useComputerStateWord, useComputerStateWords } from './ComputerRow.pure';
export type { ComputerRowItem } from './ComputerRow.pure';

/** A pale family tint for the letter. The precise colour stays on its corner, greys and custom colours included. */
function family(hex: string | null): RealmColor | undefined {
  if (!hex) return undefined;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const high = Math.max(r, g, b);
  const span = high - Math.min(r, g, b);
  if (span < 16) return undefined;
  const hue = ((high === r ? (g - b) / span : high === g ? (b - r) / span + 2 : (r - g) / span + 4) + 6) % 6;
  if (hue < 0.3 || hue >= 5.7) return 'red';
  if (hue < 1.25) return 'orange';
  if (hue < 2.65) return 'green';
  if (hue < 3.25) return 'teal';
  if (hue < 4.2) return 'blue';
  return hue < 4.95 ? 'purple' : 'pink';
}

export interface ComputerLetterProps {
  /** The computer's name; only its first letter is drawn. */
  name: string;
  /** The computer's colour as the API or a list gives it; anything that is not a hex colour draws the letter alone. */
  color?: string | null;
  /** md = 24 px (a row, a menu, a picker), lg = 36 px (the head of a card). */
  size?: 'md' | 'lg';
  /** Extra class for the component root. */
  className?: string;
}

/** A computer's letter in its colour. Decorative: the computer's name always sits beside it. The letter is a picture, drawn
 *  by the style and no text of the page: a button that holds it is still named by the words it shows ("atlas", never
 *  "A atlas"; WCAG 2.5.3), and a copied row does not start with "Aatlas". */
export function ComputerLetter({ name, color, size = 'md', className }: ComputerLetterProps) {
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '';
  return (
    <span className={cx(s.letter, className)} data-letter={letter} style={{ '--computer-letter': JSON.stringify(letter) } as CSSProperties} aria-hidden="true">
      <Monogram name="" size={size} tint={family(computerColor({ color: color ?? undefined }))} />
      <span className={s.corner}><ComputerMark color={color} size={size === 'lg' ? 'md' : 'sm'} /></span>
    </span>
  );
}

export interface ComputerStatePillProps {
  /** The computer's state (core computerShownState). */
  state: ComputerShownState;
  /** The dot sends out a slow pulse while the computer runs (the Computers page's own list). One that is starting does so in
   *  every list, asked or not: that state ends by itself. */
  live?: boolean;
  /** The words that can occur in this column (StatusPill `columnLabels`), so every row keeps one width. */
  columnLabels?: readonly string[];
  /** Fill the status column, allowing a translated word to wrap. */
  fullWidth?: boolean;
  /** An id on the word, for a control that is named or described by it. */
  wordId?: string;
  /** Extra class for the word. */
  wordClassName?: string;
}

/** A computer's state: its dot and its one word. */
export function ComputerStatePill({ state, live, columnLabels, fullWidth, wordId, wordClassName }: ComputerStatePillProps) {
  const word = useComputerStateWord()(state);
  return (
    <StatusPill tone={COMPUTER_STATE_TONE[state]} dot live={state === 'starting' || (live && state === 'running')} columnLabels={columnLabels} fullWidth={fullWidth}>
      {wordId || wordClassName ? <span id={wordId} className={wordClassName}>{word}</span> : word}
    </StatusPill>
  );
}

export interface ComputerRowProps {
  /** The computer the row shows. */
  computer: Omit<ComputerRowItem, 'id'>;
  /** Controls after the state ("Open atlas"). */
  actions?: ReactNode;
}

/** One computer: its letter in its colour, its name, where it runs under the name when that is given, and its state in words. */
export function ComputerRow(props: ComputerRowProps) {
  return <Line {...props} />;
}

/** The row itself. `states`: the words of the list it stands in, so every row's state starts in one line. */
function Line({ computer: c, actions, states }: ComputerRowProps & { states?: readonly string[] }) {
  const name = <bdi className={s.name}>{c.name}</bdi>;
  return (
    <span className={s.row} data-computer-row="">
      <ComputerLetter name={c.name} color={c.color} />
      <span className={s.words}>
        {c.href ? <Link variant="plain" className={s.link} href={c.href}>{name}</Link> : name}
        {/* A space keeps the words apart in the text tools read; a flex box draws none. */}
        {c.place ? <>{' '}<span className={s.place}>{c.flag ? <CountryFlag code={c.flag}>{c.place}</CountryFlag> : <bdi>{c.place}</bdi>}</span></> : null}
      </span>
      {' '}
      <span className={s.state}><ComputerStatePill state={c.state} columnLabels={states} /></span>
      {actions ? <span className={s.actions} data-row-actions="">{actions}</span> : null}
    </span>
  );
}

export interface ComputerRowsProps {
  /** The list's accessible name. Leave it out under a heading that already names it. */
  label?: string;
  /** The computers, in the order shown. */
  computers: readonly ComputerRowItem[];
  /** Every state of the whole list, when it is drawn in parts (the first few, the rest on request): the states of all
   *  parts then start in one line. */
  among?: readonly ComputerShownState[];
}

/** A short list of computers, one ComputerRow to a line. */
export function ComputerRows({ label, computers, among }: ComputerRowsProps) {
  const states = useComputerStateWords(among ?? computers.map((c) => c.state));
  return (
    <ul className={s.rows} aria-label={label}>
      {computers.map(({ id, ...c }) => <li key={id}><Line computer={c} states={states} /></li>)}
    </ul>
  );
}
