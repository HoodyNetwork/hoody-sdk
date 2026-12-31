// A computer looks the same everywhere: its sign in its colour, its name, its state in words. ComputerRow is that row,
// ComputerRows a list of them (on a card, in a section); a picker, a menu or a table that draws its own rows takes the
// same pieces, ComputerLetter (the sign) and ComputerStatePill, so no page words a state or draws a computer itself.
//   - The state is always said, running included, at the row's end with its dot.
//   - `place` (the server's name) belongs wherever a person chooses between computers; leave it out where the page
//     already names the server.
//   - The sign is decoration: the name beside it carries the identity.
import type { ReactNode } from 'react';
import type { ComputerShownState } from '@core';
import { useComputerLight } from '../../shell/context';
import { ComputerHover } from '../controls/ComputerHover';
import { CountryFlag } from '../controls/CountryFlag';
import { Link } from '../controls/Link';
import { COMPUTER_STATE_TONE, useComputerStateWord, useComputerStateWords, type ComputerRowItem } from './ComputerRow.pure';
import { ComputerSign } from './ComputerSign';
import { StatusPill } from './Display';
import s from './ComputerRow.module.css';

export { useComputerStateWord, useComputerStateWords } from './ComputerRow.pure';
export type { ComputerRowItem } from './ComputerRow.pure';

export interface ComputerLetterProps {
  /** The computer's name, which stands beside the sign. A terminal draws its first letter where there is no colour. */
  name: string;
  /** The computer's colour as the API or a list gives it; anything that is not a hex colour draws the sign in grey. */
  color?: string | null;
  /** md = 24 px (a row, a menu, a picker), lg = 36 px (the head of a card). */
  size?: 'md' | 'lg';
  /** Extra class for the component root. */
  className?: string;
}

/** A computer's sign in its colour (ComputerSign), at a row's size. A picture and no text of the page: a button that holds it
 *  is named by the words it shows, and a copied row starts with the name. */
export function ComputerLetter({ color, size = 'md', className }: ComputerLetterProps) {
  return <ComputerSign color={color} size={size === 'lg' ? 36 : 24} className={className} />;
}

export interface ComputerStatePillProps {
  /** The computer's state (core computerShownState). */
  state: ComputerShownState;
  /** Its id: the pill then says by itself when a running computer gives no answer. Always give it where the id is known. */
  id?: string | undefined;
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
export function ComputerStatePill({ state, id, live, columnLabels, fullWidth, wordId, wordClassName }: ComputerStatePillProps) {
  const light = useComputerLight()(state, id);
  const word = useComputerStateWord()(light);
  return (
    <StatusPill tone={COMPUTER_STATE_TONE[light]} dot live={light === 'starting' || (live && light === 'running')}columnLabels={columnLabels} fullWidth={fullWidth}>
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
function Line({ computer: c, actions, states, id }: ComputerRowProps & { states?: readonly string[]; id?: string }) {
  const name = <bdi className={s.name}>{c.name}</bdi>;
  const link = c.href && <Link variant="plain" className={s.link} href={c.href}>{name}</Link>;
  return (
    <span className={s.row} data-computer-row="">
      <ComputerLetter name={c.name} color={c.color} />
      <span className={s.words}>
        {link ? id ? <ComputerHover id={id} name={c.name}>{link}</ComputerHover> : link : name}
        {/* A space keeps the words apart in the text tools read; a flex box draws none. */}
        {c.place ? <>{' '}<span className={s.place}>{c.flag ? <CountryFlag code={c.flag}>{c.place}</CountryFlag> : <bdi>{c.place}</bdi>}</span></> : null}
      </span>
      {' '}
      <span className={s.state}><ComputerStatePill state={c.state} id={id} columnLabels={states} /></span>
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
      {computers.map(({ id, ...c }) => <li key={id}><Line id={id} computer={c} states={states} /></li>)}
    </ul>
  );
}
