// How an app stands on the shelf: its logo, its name, what it is or does now, its buttons, and its menu in the corner.
import type { ReactNode } from 'react';
import { CardRows, type CardRowsProps } from '@kit/look';
import { AppLogo } from './AppLogo';
import s from './shelf.module.css';

/** The cards of the shelf, in even rows (kit/look/CardRows). */
export function TileList(props: CardRowsProps) {
  return <CardRows {...props} />;
}

export interface TileFrameProps {
  /** The first app of the shelf: its button is the main one. */
  first: boolean;
  /** It runs. */
  runs: boolean;
  /** It cannot open right now. */
  off: boolean;
  logo: readonly (string | undefined)[];
  name: string;
  what: ReactNode;
  go: ReactNode;
  menu: ReactNode;
  /** Its menu is open: the dots stay in sight. Told, never asked with :has(), which costs the whole page at every menu that opens. */
  menuOpen: boolean;
}

export function TileFrame({ first, runs, off, logo, name, what, go, menu, menuOpen }: TileFrameProps) {
  return (
    <li className={first ? s.first : s.tile} data-runs={runs ? '' : undefined} data-off={off ? '' : undefined}>
      <AppLogo names={logo} size={40} />
      <span className={s.name} data-tip={name}>{name}</span>
      <span className={s.what}>{what}</span>
      <span className={s.go}>{go}</span>
      <span className={s.dots} data-menu-open={menuOpen ? '' : undefined}>{menu}</span>
    </li>
  );
}
