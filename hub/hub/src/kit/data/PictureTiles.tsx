// PictureTiles: things known by their picture (a Bot's files under their task), as many per line as fit. Each tile has its picture,
// or its kind's icon in the same box, then its name (often a link or a press of its own) and what goes with it, each on its own
// line. A tile is not a press. A list, so a screen reader hears how many there are.
// Use StateRow with `picture` when time, state and facts matter more than the picture; ActionCards for things without one.
import { useState, type ReactNode, type Ref } from 'react';
import { Icon, type IconName } from '../icons';
import s from './PictureTiles.module.css';

export interface PictureTilesProps {
  /** The list's accessible name (what the tiles are). */
  label: string;
  /** PictureTile elements. */
  children: ReactNode;
}

/** A list of tiles about 150 px wide or more. */
export function PictureTiles({ label, children }: PictureTilesProps) {
  return <ul className={s.grid} aria-label={label}>{children}</ul>;
}

export interface PictureTileProps {
  /** The kind of thing, drawn while there is no picture. */
  icon: IconName;
  /** The picture's address; null: it has none, or not yet. Decoration: the name says what it is. */
  picture: string | null;
  /** What it is, in a word or its own name; a link or a press of its own. */
  name: ReactNode;
  /** A line under the name: its state, or one more press. */
  children?: ReactNode;
  /** The tile's element, for a caller that reads the picture once the tile comes near the screen. */
  ref?: Ref<HTMLLIElement>;
}

/** One tile of PictureTiles. A picture that cannot be drawn gives its box back to the icon. */
export function PictureTile({ icon, picture, name, children, ref }: PictureTileProps) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <li ref={ref} className={s.tile}>
      <span className={s.face}>
        {picture !== null && picture !== broken ? <img src={picture} alt="" draggable={false} onError={() => setBroken(picture)} /> : <Icon name={icon} size="lg" />}
      </span>
      <span className={s.name}>{name}</span>
      {children}
    </li>
  );
}
