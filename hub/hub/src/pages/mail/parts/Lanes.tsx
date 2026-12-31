// A forwarding rule or a webhook drawn as the way an email takes: where it comes in, what happens to it, where it goes.
// For a handful of them, on the web; a long list and the terminal keep the table. The drawn way is the press, the rest is in ⋯.
import { ActionMenu, PixelSign, type PixelSignName, type RowActionEntry } from '@kit';
import { Link } from '@kit/controls/Link';
import { PressWords } from '@kit/controls/PressWords';
import { StateWord, type ThingState } from '@kit/look';
import type { ReactNode } from 'react';
import s from './Lanes.module.css';

export interface LaneStop {
  sign: PixelSignName;
  name: string;
  line?: ReactNode;
  /** Nothing is kept or done here: the sign is drawn faded. */
  faint?: boolean;
}

export interface LaneProps {
  from: LaneStop;
  /** What happens on the way: a copy is kept, the program decides. */
  via: LaneStop;
  to: LaneStop;
  state: ThingState;
  /** Under the state: what went out last, how many failed. */
  last?: ReactNode;
  /** Names the drawn way for a screen reader and its menu. */
  label: string;
  menuLabel: string;
  href?: string | undefined;
  onPress?: (() => void) | undefined;
  actions?: readonly RowActionEntry[];
}

/** The most a page draws this way; past it the list is searched, so it is a table. */
export const LANES_MAX = 8;

function Stop({ stop, open }: { stop: LaneStop; open?: ((name: ReactNode) => ReactNode) | undefined }) {
  const name = <bdi>{stop.name}</bdi>;
  return (
    <div className={s.stop} data-faint={stop.faint ? '' : undefined}>
      <span className={s.sign}><PixelSign name={stop.sign} size={24} /></span>
      <span className={s.words}>
        {open ? open(name) : <span className={s.name}>{name}</span>}
        {stop.line && <span className={s.line}>{stop.line}</span>}
      </span>
    </div>
  );
}

/** `inside`: in an area that names them, one under the other with a line between, not each a card of its own. */
export function Lanes({ label, inside, children }: { label: string; inside?: boolean; children: ReactNode }) {
  return <ul className={s.lanes} aria-label={label} data-inside={inside ? '' : undefined}>{children}</ul>;
}

export function Lane({ from, via, to, state, last, label, menuLabel, href, onPress, actions = [] }: LaneProps) {
  // Its own open is its press, never listed again.
  const menu = actions.filter((a) => a === '-' || !a.rowOpen);
  const open = href !== undefined
    ? (name: ReactNode) => <Link href={href} variant="plain" className={s.open} aria-label={label}>{name}</Link>
    : onPress ? (name: ReactNode) => <PressWords className={s.open} onPress={onPress} label={label}>{name}</PressWords> : undefined;
  return (
    <li className={s.lane} data-opens={open ? '' : undefined}>
      <span className={s.ground} />
      <Stop stop={from} open={open} />
      <i className={s.path} aria-hidden="true" />
      <Stop stop={via} />
      <i className={s.path} data-end="" aria-hidden="true" />
      <Stop stop={to} />
      <div className={s.end}>
        <StateWord {...state} />
        {last && <span className={s.line}>{last}</span>}
      </div>
      {menu.length > 0 && <span className={s.menu}><ActionMenu items={menu} label={menuLabel} size="sm" /></span>}
    </li>
  );
}
