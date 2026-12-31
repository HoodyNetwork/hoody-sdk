// A group of the picture: at the left what it is (a server, a project), at the right its computers. The free place fills the hole
// the cards leave, or takes a low line of its own under them.
import { Icon } from '@kit';
import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { acrossOf, isMixed, spotOf } from './places.pure';
import s from './all.module.css';

const GAP = 16;
/** The narrowest card where there is room for more than one: what waits and what runs stand side by side on it (card/Groups.module.css). */
const CARD = 520;
const SMALL = 252;
const MOST = 4;

/** How each computer is drawn: as one line, as a card, or, with few of them, as a larger card. */
export type TileSize = 'line' | 'screen' | 'large';
/** The size every card and free place of the picture takes. */
export const SizeContext = createContext<TileSize>('screen');

/** How many cards fit side by side. */
function useFits() {
  const size = useContext(SizeContext);
  const at = useRef<HTMLUListElement>(null);
  const [n, setN] = useState(3);
  useLayoutEffect(() => {
    const el = at.current;
    if (!el) return;
    const read = () => setN(Math.max(1, Math.floor((el.clientWidth + GAP) / ((size === 'line' ? SMALL : CARD) + GAP))));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [size]);
  return [at, n, size] as const;
}

/** Computers without a plate. */
export function Screens({ label, children }: { label?: string | undefined; children: ReactNode }) {
  const [at, n, size] = useFits();
  return <ul ref={at} className={s.screens} data-size={size} aria-label={label} style={{ '--across': size === 'line' ? n : Math.min(MOST, n) } as CSSProperties}>{children}</ul>;
}

/** Where the free place stands: `low`, a line of its own; else the cells it fills. */
export interface PlaceAt { low: boolean; style?: CSSProperties | undefined }

export function Group({ label, plate, tall, last, children }: {
  label: string;
  plate: ReactNode;
  /** Its computers in their order: true for one that runs, whose card is taller. */
  tall: readonly boolean[];
  /** The free place, or why there is none. */
  last?: ((at: PlaceAt) => ReactNode) | undefined;
  children: ReactNode;
}) {
  const [at, fits, size] = useFits();
  const line = size === 'line';
  const n = line ? fits : acrossOf(tall, fits, MOST, !!last);
  const mixed = !line && isMixed(tall, n);
  // Small cards are all of one height.
  const spot = spotOf(line ? tall.map(() => true) : tall, n);
  const { low } = spot;
  return (
    <section className={s.group} aria-label={label}>
      <header className={s.plate}>{plate}</header>
      <ul ref={at} className={s.screens} data-size={size} data-mixed={mixed ? (spot.half === 2 ? 'one' : 'more') : undefined} style={{ '--across': n } as CSSProperties}>
        {children}
        {last?.({ low, style: low ? undefined : { gridRow: `${spot.row} / span ${spot.rows}`, gridColumn: `${spot.column} / span ${spot.columns}` } })}
      </ul>
    </section>
  );
}

/** The free place: a press makes a computer right there. Where none can be made it says why, with the way out (`children`). */
export function Free({ at, title, line, label, onPress, children }: { at: PlaceAt; title: string; line?: string | undefined; label?: string; onPress?: (() => void) | undefined; children?: ReactNode }) {
  const words = <span className={s.freeWords}><strong>{title}</strong>{line ? <span>{line}</span> : null}</span>;
  return (
    <li className={s.free} data-low={at.low || undefined} data-full={onPress ? undefined : ''} style={at.style}>
      {onPress ? <button type="button" className={s.freePress} aria-label={line ? `${label ?? title}, ${line}` : label} onClick={onPress}><Icon name="plus" />{words}</button>
        : <div className={s.freePress}>{words}{children ? <span className={s.steps}>{children}</span> : null}</div>}
    </li>
  );
}

/** The last line of the picture: one more server, one more project. */
export function OneMore({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return <div className={s.oneMore}><span className={s.oneMoreWords}><strong>{title}</strong><span>{line}</span></span><span className={s.steps}>{children}</span></div>;
}
