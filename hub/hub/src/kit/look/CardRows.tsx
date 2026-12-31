// Cards side by side in full rows, by the one rule of cardFit.ts. The cards themselves are the page's own `li`s.
// Not the kit's CardGrid (kit/pickers): that one is a choice with one Tab stop, this one only places cards.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import s from './CardRows.module.css';
import { columnsFor, type CardSizes } from './cardFit';

/** What a box has for cards, in px: its width, and what its look puts between two of them. */
export interface Room { width: number; gap: number | undefined }

/** The room of the box the ref is on, followed as it changes; undefined until it is measured (never in a terminal). */
export function useRoom<E extends HTMLElement>(): [RefObject<E | null>, Room | undefined] {
  const box = useRef<E>(null);
  const [room, setRoom] = useState<Room>();
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => {
      const width = el.clientWidth;
      if (width <= 0) return;
      const wide = Number.parseFloat(getComputedStyle(el).columnGap), gap = Number.isFinite(wide) ? wide : undefined;
      setRoom((was) => (was?.width === width && was.gap === gap ? was : { width, gap }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [box, room];
}

export interface CardRowsProps extends Omit<CardSizes, 'gap'> {
  /** How many cards there are. */
  count: number;
  /** Accessible name of the list. */
  label?: string | undefined;
  /** The columns, where the page has chosen them for several lists together. */
  columns?: number | undefined;
  /** Only a picture of what is coming: nothing is read out. */
  waiting?: boolean;
  children: ReactNode;
}

export function CardRows({ count, label, columns, waiting, children, least, most }: CardRowsProps) {
  const [box, room] = useRoom<HTMLUListElement>();
  const across = columns ?? (room === undefined ? undefined : columnsFor(room.width, count, { least, most, gap: room.gap }));
  const style: CSSProperties & Record<'--least', string> = { '--least': `${least}px`, ...(across ? { gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` } : {}) };
  return <ul ref={box} className={s.cards} style={style} aria-label={label} aria-hidden={waiting || undefined}>{children}</ul>;
}
