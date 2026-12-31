// What one gets, as small tiles with a sign each: Terminal, Files, Desktop ... or Node.js, Bun, Rust. Read, not pressed.
import type { ReactNode } from 'react';
import { PixelSign, type PixelSignName } from '../PixelSign';
import s from './WindowTiles.module.css';

export interface WindowTile {
  sign: PixelSignName;
  name: string;
  /** A few words on what it is for. Give them to all tiles of a group or to none. */
  line?: string;
}

/** A named group of tiles; `aside` stands at the end of its title line (a switch). */
export function WindowTiles({ title, aside, tiles }: { title: string; aside?: ReactNode; tiles: readonly WindowTile[] }) {
  return (
    <section className={s.group}>
      <div className={s.top}><h3 className={s.title}>{title}</h3>{aside}</div>
      <ul className={s.tiles}>
        {tiles.map((t) => (
          <li key={t.name} className={s.tile}>
            <PixelSign name={t.sign} size={16} />
            <span className={s.name}>{t.name}</span>
            {t.line && <span className={s.line}>{t.line}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
