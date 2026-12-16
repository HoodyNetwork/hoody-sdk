// WorldArt: a picture for a panel that waits for a computer's place: a piece of the dotted world (IntroPanel's map)
// with a Hoody pin on it, a soft ring breathing round it. `mark`: the Hoody mark itself. `computer`: a small computer
// card (IntroPanel's own, with no words) carrying the mark. Decorative only: hidden from assistive technology, no
// text, nothing to press. Tokens only, so it follows the theme and the highlight; always drawn left to right (it is
// one picture). It fills the box its place gives it and keeps the pin in the middle at any shape of box.
// `waiting`: the computer card while a place is still being looked for, and the one variant that moves: thin rings
// travel out from the pin, land dots light and fade in turn from the edges of the view toward the pin, and the card's
// tiles glow out of step. Every loop is slow and seamless, and nothing fills up or finishes: it shows no progress.
// Under reduced motion and in performance mode it is a still picture (three rings at rest, the dots lit by distance,
// the first tile lit).
import { useMemo, type ReactNode } from 'react';
import { HUB_MARK_PARTS } from '../hubMark.pure';
import { worldPath } from './worldDots';
import s from './WorldArt.module.css';

export interface WorldArtProps {
  /** What sits on the map. Default `mark`. */
  variant?: 'mark' | 'computer' | 'waiting';
  /** What the picture stands beside: given, the part is a row with this at the start and the picture at the end,
   *  the two centred on each other; where there is no room for two columns the picture is a band above it. */
  children?: ReactNode;
  /** With children: `start` puts the content and the picture at the top of the row instead of centred on each other,
   *  so content that opens (a fold) grows downward and nothing above it moves. Default `center`. */
  align?: 'center' | 'start';
  /** With children: `above` draws the picture as a band above the content at every width, for a place that is always
   *  narrow whatever the page's width (a side inspector). Default `beside`: a row, and a band only where the page has
   *  no room for two columns. */
  place?: 'beside' | 'above';
  /** Extra class for the component root. */
  className?: string;
}

// Map units (worldDots: 1000 across, 416 down). The pin is the middle of the view, so a wide or a narrow box both
// keep it (the view is cut to the box, never squeezed).
const PIN = { x: 548, y: 108 };
/** 480 by 208 round the pin. */
const VIEW = '308 4 480 208';
/** The mark's box in map units when it stands alone (the square paints 22/24 of it). */
const MARK = 40;
/** The computer card, in map units. */
const CARD = { w: 132, h: 76, head: 24, tile: 30, gap: 6 };
/** `waiting`: the widest a travelling ring gets, in map units (past the top and bottom of the view). */
const REACH = 168;
/** `waiting`: the land dots that light in turn, as worldDots grid cells [column, row], in three groups by distance
 *  from the pin: the far ones light first, the near ones last. Every one is a land cell outside the card. */
const SEEK: readonly (readonly (readonly [number, number])[])[] = [
  [[47, 4], [88, 9], [62, 24], [85, 5], [74, 23], [52, 3]],
  [[56, 7], [82, 12], [64, 21], [81, 20], [72, 5], [84, 17]],
  [[59, 11], [79, 10], [66, 19], [70, 7], [78, 16], [62, 19]],
];

/** The Hub mark (kit/hubMark.pure.ts, a 16-unit square) in a box of `side` map units, its square inset by 1/24 of the
 *  side on every edge, so it paints where the 24-grid icon's 22-unit square did. */
function Mark({ x, y, side }: { x: number; y: number; side: number }) {
  const inset = side / 24;
  const scale = (side - 2 * inset) / 16;
  return (
    <g transform={`translate(${x + inset} ${y + inset}) scale(${scale})`}>
      <rect className={s.plate} x="0" y="0" width="16" height="16" />
      {HUB_MARK_PARTS.map((d) => (
        <path key={d} className={s.cut} d={d} />
      ))}
    </g>
  );
}

/** Place an illustration beside its explanatory content. */
export function WorldArt({ variant = 'mark', children, align = 'center', place = 'beside', className }: WorldArtProps) {
  const land = useMemo(worldPath, []);
  const cx = PIN.x - CARD.w / 2;
  const cy = PIN.y - CARD.h / 2;
  const tilesY = cy + CARD.head + (CARD.h - CARD.head - CARD.tile) / 2;
  const waiting = variant === 'waiting';
  const card = waiting || variant === 'computer';
  const art = (
    <div className={[s.art, children === undefined ? className : s.side, children !== undefined && waiting && s.sideWide].filter(Boolean).join(' ')} aria-hidden="true" data-world-art={variant}>
      <svg className={s.map} viewBox={VIEW} preserveAspectRatio="xMidYMid slice" focusable="false">
        <path className={s.land} d={land} />
        {waiting &&
          SEEK.flatMap((group, g) =>
            group.map(([col, row], i) => (
              // Each dot's place in the round is a class (no inline style): its group, then its turn inside the group.
              // Drawn a little larger than the land dot under it, so a lit place stands out from the map.
              <rect key={`${col}-${row}`} className={[s.seek, s[`seek${g}`], s[`turn${i}`]].join(' ')} x={col * 8 + 1} y={row * 8 + 1} width={6} height={6} />
            )),
          )}
        <circle className={s.ring} cx={PIN.x} cy={PIN.y} r={card ? 92 : 64} />
        {waiting && [0, 1, 2].map((i) => <circle key={i} className={[s.wave, s[`wave${i}`]].join(' ')} cx={PIN.x} cy={PIN.y} r={REACH} />)}
        <circle className={s.halo} cx={PIN.x} cy={PIN.y} r={card ? 70 : 42} />
        {card ? (
          <>
            <rect className={s.card} x={cx} y={cy} width={CARD.w} height={CARD.h} />
            <rect className={s.cardHead} x={cx} y={cy} width={CARD.w} height={CARD.head} />
            <Mark x={cx + 6} y={cy + 5} side={14} />
            <rect className={s.line} x={cx + 26} y={cy + 10} width={44} height={4} />
            {[0, 1, 2].map((i) => (
              <rect key={i} className={i === 0 && !waiting ? s.tileLit : s.tile} x={cx + 12 + i * (CARD.tile + CARD.gap)} y={tilesY} width={CARD.tile} height={CARD.tile} />
            ))}
            {/* waiting: a glow over each tile, each on its own beat. */}
            {waiting && [0, 1, 2].map((i) => <rect key={i} className={[s.glow, s[`glow${i}`]].join(' ')} x={cx + 12 + i * (CARD.tile + CARD.gap)} y={tilesY} width={CARD.tile} height={CARD.tile} />)}
          </>
        ) : (
          <Mark x={PIN.x - MARK / 2} y={PIN.y - MARK / 2} side={MARK} />
        )}
      </svg>
    </div>
  );
  if (children === undefined) return art;
  return (
    <div className={[s.row, waiting && s.rowWide, align === 'start' && s.rowStart, place === 'above' && s.rowAbove, className].filter(Boolean).join(' ')}>
      <div className={s.main}>{children}</div>
      {art}
    </div>
  );
}
