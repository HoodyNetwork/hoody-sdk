// A realm's colour dot (palette names only; anything else draws the neutral dot). Its own part so the terminal
// (RealmDot.term.tsx) draws a swatch of the colour: the web's dot is a styled empty span, which draws nothing there.
import type { CSSProperties } from 'react';
import { realmColor } from '../logic';
import s from './parts.module.css';

// One style object per palette colour, made once: the dot is drawn in every row, card and chip of the lists, and a stable
// object lets React skip the style diff on each render.
const STYLES = new Map<string, CSSProperties>();
const styleOf = (c: string): CSSProperties => {
  let st = STYLES.get(c);
  if (!st) STYLES.set(c, (st = { ['--realm' as string]: `var(--hx-r-${c})` } as CSSProperties));
  return st;
};

export function RealmDot({ color }: { color: string | undefined }) {
  const c = realmColor(color);
  return <span className={s.realmDot} aria-hidden="true" data-realm-color={c ?? undefined} style={styleOf(c ?? 'blue')} />;
}
