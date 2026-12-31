// StateRow: one thing of a list as a row that reads from the top: its icon, its name, and under the name its state in its own
// colour with at most a few quiet facts. What waits on the person is said in a sentence of its own under that (`why`), so it is
// read before any menu is opened. In a table the row's actions are the table's own; a row that stands alone brings its one
// `action`. A Bot's Tasks, Chat apps and Link and keys tabs are made of it; a table that has columns keeps its cells.
import { useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { ActionControl } from '../layouts/anatomy/ActionBar';
import type { AnyAction } from '../layouts/anatomy/types';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { StatusPill, type Tone } from './Display';
import s from './StateRow.module.css';

export interface StateRowProps {
  /** The thing's kind or logo, in the middle of the row's height. */
  icon: IconName;
  /** The drawn sign of the thing, as in the menu, in place of the icon; the icon stays for the terminal. */
  pixel?: PixelSignName | undefined;
  /** A small picture of the thing (a file's preview), in place of its icon. `null`: this row has none, and its icon stands in
   *  the same box, so a list where some rows have a picture keeps one line. Left out: no row of the list has one. */
  picture?: string | null;
  /** What the icon says, where nothing else in the row does (a chat app's kind). */
  iconLabel?: string;
  /** The thing's name: text (kept apart from the words beside it, whichever way it reads), or a link to it. */
  name: ReactNode;
  /** Its state in a few words. Without one the row starts its line with the facts. */
  state?: ReactNode;
  /** The state's colour. */
  tone?: Tone;
  /** The state is being waited for: its dot moves. */
  live?: boolean;
  /** It waits on the person: the warning sign stands before the state instead of the dot, so not the colour alone says it. */
  waits?: boolean;
  /** Quiet facts on the state's line; an empty one is left out. */
  facts?: readonly ReactNode[];
  /** What waits on the person, in sentences. */
  why?: readonly string[];
  /** It stands still (paused, expired): its name steps back. */
  still?: boolean;
  /** Lines of its own under those, as an address. */
  children?: ReactNode;
  /** The one thing to do about it, at the row's end: for a row outside a table (a table has row actions). */
  action?: AnyAction;
}

const isEmpty = (fact: ReactNode): boolean => fact === null || fact === undefined || fact === '' || fact === false;

/** The icon, name, state and facts of one row. */
export function StateRow({ icon, pixel, picture, iconLabel, name, state, tone = 'neutral', live = false, waits = false, facts = [], why = [], still = false, children, action }: StateRowProps) {
  // A picture that cannot be drawn gives its box back to the icon.
  const [broken, setBroken] = useState<string | null>(null);
  const mark = pixel ? <PixelSign name={pixel} size={20} /> : <Icon name={icon} size="lg" {...(iconLabel !== undefined ? { label: iconLabel } : {})} />;
  const row = (
    <span className={s.row} data-still={still ? '' : undefined} data-pictured={picture !== undefined ? '' : undefined}>
      {picture === undefined ? mark : (
        <span className={s.picture}>
          {picture !== null && picture !== broken ? <img src={picture} alt="" draggable={false} onError={() => setBroken(picture)} /> : mark}
        </span>
      )}
      <span className={s.words}>
        <span className={s.name}>{typeof name === 'string' ? <bdi>{name}</bdi> : name}</span>
        {(state !== undefined || facts.some((fact) => !isEmpty(fact))) && (
          <span className={s.line}>
            {state !== undefined && <span data-row-state=""><StatusPill tone={tone} {...(waits ? { icon: 'warn' as const } : { dot: true, live })} wrap>{state}</StatusPill></span>}
            {facts.map((fact, i) => (isEmpty(fact) ? null : <span key={i}>{fact}</span>))}
          </span>
        )}
        {why.map((line) => (
          <span key={line} className={s.why}><bdi>{line}</bdi></span>
        ))}
        {children}
      </span>
    </span>
  );
  if (action === undefined) return row;
  return (
    <span className={s.withAction}>
      {row}
      <ActionControl action={action} variant="secondary" size="sm" />
    </span>
  );
}
