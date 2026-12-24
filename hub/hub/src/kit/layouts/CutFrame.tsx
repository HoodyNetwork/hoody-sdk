// A frame with a slanted bottom-right corner: one 1 px line drawn by an SVG path, its corner cut
// by `cut` px, and the content clipped to the same outline. It is never a CSS border or a gradient. The path is
// redrawn whenever the frame changes size, before the browser paints (useFrameSize). The line is the panel line
// (the Hub's card border colour), and the content's own background shows inside it.
import { useContext, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { InCard, KIT_CARD_CUT, lookFrameCut } from './cardScope';
import s from './CutFrame.module.css';

/** The outline of a w × h frame: one 1 px line on the half pixel, its bottom-right corner cut by `cut`. With a corner
 *  radius `round` (a look that rounds its cards, --r-card) the other corners are arcs that follow the frame's rounded
 *  border box, and so is the bottom-right one when nothing cuts it. Without one the outline is square, as it always was. */
export function cutFramePath(w: number, h: number, cut: number, round = 0): string {
  const r = w - 0.5;
  const b = h - 0.5;
  // The corner radius never passes half a side, nor, beside a cut, the straight run the cut leaves on the end side and
  // the bottom; clamped first, so a frame too small to round draws the square outline.
  const q = Math.min(round, w / 2, h / 2, ...(cut > 0 ? [b - cut, r - cut] : []));
  if (!(q > 0.5)) return `M0.5 0.5H${r}V${b - cut}L${r - cut} ${b}H0.5Z`;
  const a = `A${q - 0.5} ${q - 0.5} 0 0 1`;
  const end = cut > 0 ? `V${b - cut}L${r - cut} ${b}` : `V${h - q}${a} ${w - q} ${b}`;
  return `M0.5 ${q}${a} ${q} 0.5H${w - q}${a} ${r} ${q}${end}H${q}${a} 0.5 ${h - q}Z`;
}

/** Which element a slanted line is drawn around, seen from the element the ref holds: itself (CutFrame), its parent (a
 * card's CardEdge) or the table row around it (a card-table row's CardEdge). */
export type FrameOf = 'self' | 'parent' | 'row';

/**
 * The size of the frame a slanted line is drawn around, for both writers of one (CutFrame and CardEdge). It
 * measures the frame itself and watches it, and a resize sets the new size before the browser paints: the observer runs
 * after layout and before paint, and a plain state update from it would render after the paint, so for a frame or more
 * the line showed at its old size. flushSync renders it inside the callback.
 */
export function useFrameSize(ref: RefObject<Element | null>, of: FrameOf, enabled = true): { w: number; h: number } | null {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    if (!enabled) return;
    const node = ref.current;
    const el = of === 'self' ? node : of === 'row' ? node?.closest('tr') : node?.parentElement;
    if (!(el instanceof HTMLElement)) return;
    // Size only: where the line sits and what is clipped come from CSS, never from here. The layout box floored: offset
    // sizes round a fractional box UP (159.5 reads 160), which puts the line on the h - 0.5 half pixel exactly on the clipped
    // edge and hides a card's bottom line. Where the box reads 0 (no layout yet, a test DOM) the offset size stands.
    const take = (bw: number, bh: number) => {
      const w = bw > 0 ? Math.floor(bw) : el.offsetWidth;
      const h = bh > 0 ? Math.floor(bh) : el.offsetHeight;
      setSize((p) => (p && p.w === w && p.h === h ? p : { w, h }));
    };
    const read = () => {
      const r = el.getBoundingClientRect();
      take(r.width, r.height);
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    // A resize takes the size the observer reports (the border box, the same box the first read measured), never asks
    // the layout: after another card's flushSync wrote its line, a read here would force a layout per card (a card
    // table holds one observer per row). An entry without it (an older engine) is read as at the start.
    const ro = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.borderBoxSize?.[0];
      flushSync(box ? () => take(box.inlineSize, box.blockSize) : read);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, of, enabled]);
  return size;
}

/** The look's corner for one card or table frame (CardEdge), read from the frame's computed style: the cut
 *  (--card-cut, or --table-cut for a table frame) and the radius its border box is rounded by (the shared rule's
 *  var(--r-card)), and the look's container radius itself (--r-card: above 0 in a look that rounds its cards, whatever
 *  radius a page gives this one frame). Where the style names none (no stylesheet: a test DOM) the kit's own cut and a
 *  square corner stand. */
function frameCorner(el: Element, mark: 'card' | 'table', cut: number): FrameCorner {
  const cs = getComputedStyle(el);
  const px = (v: string) => {
    const n = Number.parseFloat(v);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  return {
    cut: px(cs.getPropertyValue(mark === 'table' ? '--table-cut' : '--card-cut')) ?? cut,
    round: px(cs.borderTopLeftRadius) ?? 0,
    lookRound: px(cs.getPropertyValue('--r-card')) ?? 0,
  };
}
type FrameCorner = { cut: number; round: number; lookRound: number };

// One observer for every card edge on the page (a card table holds one edge per row): the look, the theme and the
// highlight are drawn on <html> (data-hx-look, data-hx-theme, data-hx-hl, and a made theme's inline tokens), and any of
// them may set the corner tokens. At module level, so a render never makes a new observer. A change of <html>'s inline
// style alone (a toast's or a notice's height) redraws no edge unless it moved a corner token.
let lookTick = 0;
const lookListeners = new Set<() => void>();
let lookObserver: MutationObserver | null = null;
const CORNER_TOKENS = ['--r-0', '--r-card', '--card-cut', '--table-cut', '--bw'];
let cornerKey = '';
const cornerNow = () => {
  const cs = getComputedStyle(document.documentElement);
  return CORNER_TOKENS.map((t) => cs.getPropertyValue(t).trim()).join('|');
};
function subscribeLook(onChange: () => void): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {};
  lookListeners.add(onChange);
  if (!lookObserver) {
    cornerKey = cornerNow();
    lookObserver = new MutationObserver((records) => {
      const key = cornerNow();
      const styleOnly = records.every((r) => r.attributeName === 'style');
      if (styleOnly && key === cornerKey) return;
      cornerKey = key;
      lookTick += 1;
      for (const l of lookListeners) l();
    });
    lookObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-hx-look', 'data-hx-theme', 'data-hx-hl', 'style'] });
  }
  return () => {
    lookListeners.delete(onChange);
    if (lookListeners.size === 0) {
      lookObserver?.disconnect();
      lookObserver = null;
    }
  };
}
const lookNow = () => lookTick;

/** The corner of the frame a card edge draws (CardEdge: its parent, or the card-table row around it; a CutFrame: the
 *  frame itself), read again before paint whenever the look changes. The cut and the corner radius are the look's
 *  (frameCorner), so a look that rounds its cards gets a line that follows its rounded corners and no diagonal it does
 *  not cut; the default look rounds nothing, and its line is the square one it always was. Until the frame is read,
 *  the kit's cut, square. */
export function useFrameCorner(ref: RefObject<Element | null>, of: FrameOf, mark: 'card' | 'table', cut: number, enabled = true): FrameCorner {
  const look = useSyncExternalStore(subscribeLook, lookNow, lookNow);
  const [corner, setCorner] = useState<FrameCorner>({ cut, round: 0, lookRound: 0 });
  useLayoutEffect(() => {
    if (!enabled) return;
    const node = ref.current;
    const el = of === 'self' ? node : of === 'row' ? node?.closest('tr') : node?.parentElement;
    if (!el) return;
    const next = frameCorner(el, mark, cut);
    setCorner((p) => (p.cut === next.cut && p.round === next.round && p.lookRound === next.lookRound ? p : next));
  }, [ref, of, mark, cut, enabled, look]);
  return corner;
}

/** Which ticket a frame draws (the Referrals page's one ticket language). `wallet`: the filled grey ticket with its
 *  Copy stub; `blank`: a slot not filled yet (quiet line, no fill); `plate`: a filled grey plate with no stub; `quiet`:
 *  a ticket in the quiet line on the card's own ground (a level, a numbered note). */
export type TicketKind = 'wallet' | 'blank' | 'plate' | 'quiet';

export interface TicketSpec {
  kind: TicketKind;
  /** Yours, right now: the accent edge inside the frame and the ticket's stronger line. */
  owned?: boolean;
  /** The tickets behind (a wallet): one outline per slot, offset up and toward the end, each in its depth's graded
   *  line; the first `active` (nearest first) are filled, keeping their depth's line. Clamped to 0..3. */
  stack?: { slots: number; active: number };
}

/** A notch on the tear line: half its width and its depth, in px; the perforation's marks and gaps. */
export const TICKET_NOTCH = { half: 10, depth: 11, dash: 3, gap: 4, inset: 17 } as const;

/** Where a ticket's tear line sits, measured from the element inside it marked `data-ticket-seam` (CSS names the edge
 *  in its `--ticket-seam`: inline-start, inline-end, block-start or block-end). In the frame's own logical px. */
export interface TicketSeam {
  axis: 'inline' | 'block';
  at: number;
}

type Pt = readonly [number, number];

/** The ticket's outline as points in logical px (x from the inline start), inset by `i` (0.5 for the line, 0 for the
 *  clip): the slanted corner at the block-end inline-end, and two notches facing each other on the tear line. */
export function ticketPoints(w: number, h: number, cut: number, seam: TicketSeam | null, i: number): Pt[] {
  const { half: n, depth: d } = TICKET_NOTCH;
  const r = w - i;
  const b = h - i;
  if (seam && seam.axis === 'inline' && seam.at - n > i && seam.at + n < r - cut) {
    const a = seam.at - n;
    const z = seam.at + n;
    return [[i, i], [a, i], [a, i + d], [z, i + d], [z, i], [r, i], [r, b - cut], [r - cut, b], [z, b], [z, b - d], [a, b - d], [a, b], [i, b]];
  }
  if (seam && seam.axis === 'block' && seam.at - n > i && seam.at + n < b - cut) {
    const a = seam.at - n;
    const z = seam.at + n;
    return [[i, i], [r, i], [r, a], [r - d, a], [r - d, z], [r, z], [r, b - cut], [r - cut, b], [i, b], [i, z], [i + d, z], [i + d, a], [i, a]];
  }
  return [[i, i], [r, i], [r, b - cut], [r - cut, b], [i, b]];
}

const num = (v: number) => String(Math.round(v * 100) / 100);
/** Points to a closed path; `rtl` mirrors them so the slanted corner sits at the inline end in either direction. */
export function pointsPath(pts: readonly Pt[], w: number, rtl: boolean, dx = 0, dy = 0): string {
  return pts.map(([x, y], k) => `${k === 0 ? 'M' : 'L'}${num((rtl ? w - x : x) + (rtl ? -dx : dx))} ${num(y + dy)}`).join('') + 'Z';
}

/** The perforation between the notches: one line on the tear line's pixel, stopping clear of both notches. */
function seamLine(w: number, h: number, seam: TicketSeam, rtl: boolean): { x1: number; y1: number; x2: number; y2: number } {
  const e = TICKET_NOTCH.inset;
  if (seam.axis === 'inline') {
    const x = rtl ? w - seam.at - 0.5 : seam.at + 0.5;
    return { x1: x, y1: e, x2: x, y2: h - e };
  }
  return { x1: e, y1: seam.at + 0.5, x2: w - e, y2: seam.at + 0.5 };
}

interface TicketGeom {
  w: number;
  h: number;
  rtl: boolean;
  seam: TicketSeam | null;
  /** The offset per ticket behind (--ticket-stack-step: 8 px, 6 px in a narrow stack). */
  step: number;
  /** The corner: the frame's `--ticket-cut` when its CSS sets one (a smaller corner on a phone), else the `cut` prop. */
  cut: number;
}

/** The frame's own seam element: the first `[data-ticket-seam]` whose nearest ticket is this frame (a ticket nested
 *  inside keeps its own). */
function ownedSeam(frame: HTMLElement): HTMLElement | null {
  return [...frame.querySelectorAll<HTMLElement>('[data-ticket-seam]')].find((x) => x.closest('[data-ticket]') === frame) ?? null;
}

/** The seam the marked element names, against the frame (logical px), or null without a marked element. */
function readSeam(frame: HTMLElement, rtl: boolean): TicketSeam | null {
  const el = ownedSeam(frame);
  if (!el) return null;
  const f = frame.getBoundingClientRect();
  const a = el.getBoundingClientRect();
  if (a.width <= 0 && a.height <= 0) return null;
  const edge = getComputedStyle(el).getPropertyValue('--ticket-seam').trim() || 'inline-start';
  switch (edge) {
    case 'inline-end':
      return { axis: 'inline', at: Math.round(rtl ? f.right - a.left : a.right - f.left) };
    case 'block-start':
      return { axis: 'block', at: Math.round(a.top - f.top) };
    case 'block-end':
      return { axis: 'block', at: Math.round(a.bottom - f.top) };
    default:
      return { axis: 'inline', at: Math.round(rtl ? f.right - a.right : a.left - f.left) };
  }
}

/** A ticket's size, direction and tear line, read before paint and again whenever the frame or its marked seam element
 *  changes size (the same flushSync recipe as useFrameSize). */
function useTicketGeom(ref: RefObject<HTMLElement | null>, enabled: boolean, cutProp: number): TicketGeom | null {
  const [g, setG] = useState<TicketGeom | null>(null);
  const read = useRef<() => void>(() => {});
  const ro = useRef<ResizeObserver | null>(null);
  const observed = useRef<HTMLElement | null>(null);
  read.current = () => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const w = r.width > 0 ? Math.floor(r.width) : el.offsetWidth;
    const h = r.height > 0 ? Math.floor(r.height) : el.offsetHeight;
    const css = getComputedStyle(el);
    const rtl = css.direction === 'rtl';
    const cut = Number.parseFloat(css.getPropertyValue('--ticket-cut')) || cutProp;
    const seam = readSeam(el, rtl);
    // The step resolved by layout (the token may be a calc()): the stack's top room is its slots times the step.
    const pad = el.parentElement;
    const n = Number(pad?.dataset.stackSlots ?? 0);
    const step = pad && n > 0 ? Number.parseFloat(getComputedStyle(pad).paddingTop) / n || 8 : 8;
    setG((p) => (p && p.w === w && p.h === h && p.rtl === rtl && p.step === step && p.cut === cut && p.seam?.axis === seam?.axis && p.seam?.at === seam?.at ? p : { w, h, rtl, seam, step, cut }));
  };
  /** Keeps the observer on the frame's own seam element: one that appears, changes or goes after mount (a card that
   *  was loading) is watched from the commit that brings it. */
  const watchSeam = useRef<() => void>(() => {});
  watchSeam.current = () => {
    const el = ref.current;
    const now = el ? ownedSeam(el) : null;
    if (!ro.current || now === observed.current) return;
    if (observed.current) ro.current.unobserve(observed.current);
    if (now) ro.current.observe(now);
    observed.current = now;
  };
  // Every commit may move the seam (a wrapped line, a field note) without resizing the frame.
  useLayoutEffect(() => {
    if (!enabled) return;
    watchSeam.current();
    read.current();
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => flushSync(() => read.current()));
    ro.current = obs;
    obs.observe(el);
    watchSeam.current();
    return () => {
      obs.disconnect();
      ro.current = null;
      observed.current = null;
    };
  }, [ref, enabled]);
  return g;
}

export interface CutFrameProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** The element the frame is (an article for a card in a list). */
  as?: 'div' | 'article' | 'section';
  /** The corner's size in px (16 by default, the Hub's card corner). */
  cut?: number;
  /** Classes of the clipped inner box, which holds the content and its background. */
  innerClassName?: string;
  /** Draw the frame as a ticket: notches on the tear line (the element inside marked `data-ticket-seam`), the
   *  perforation between them, and for a wallet the tickets behind. Without it the frame is the plain card frame. */
  ticket?: TicketSpec;
  /** A ticket's stub, after the content behind the tear line (Copy link, Create). With no ticket it follows the
   *  content. */
  footer?: ReactNode;
  /** Content supplied by the caller. */
  children: ReactNode;
}

/** Frame a surface with the shared cut corner. */
export function CutFrame({ ticket, footer, ...p }: CutFrameProps) {
  if (ticket) return <TicketFrame ticket={ticket} footer={footer} {...p} />;
  const { as: Tag = 'div', cut = 16, className, innerClassName, style, children, ...rest } = p;
  return (
    <PlainFrame as={Tag} cut={cut} className={className} innerClassName={innerClassName} style={style} {...rest}>
      {children}
      {footer}
    </PlainFrame>
  );
}

/** A plain frame takes the look's corner as a kit card does (CardEdge). Its border box is rounded by the look's
 *  --r-card (CutFrame.module.css), which is read back and drawn along (useFrameCorner on the frame itself); its cut is
 *  its own size scaled by the look's --card-cut (lookFrameCut: none in a look that cuts no card). In a look that rounds
 *  its cards (--r-card above 0) it is a card like any other: no cut at all inside a card (the card scope, CardEdge's
 *  CardScope), where it keeps its radius, and a card scope for what it holds, so a card inside it is a nested card. In
 *  a square look (the default, Console, Swiss) it is what it always was: cut wherever it sits (a settings drawer's
 *  summary plate keeps its cut), its scope passed through untouched. The default look cuts 16 px: every frame draws the
 *  outline it always drew. */
function PlainFrame({ as: Tag = 'div', cut: own = 16, className, innerClassName, style, children, ...rest }: Omit<CutFrameProps, 'ticket' | 'footer'>) {
  const frame = useRef<HTMLElement>(null);
  const scope = useContext(InCard);
  const size = useFrameSize(frame, 'self');
  const corner = useFrameCorner(frame, 'self', 'card', KIT_CARD_CUT);
  const rounded = corner.lookRound > 0;
  const cut = rounded && scope ? 0 : lookFrameCut(own, corner.cut);
  return (
    <Tag
      {...rest}
      ref={frame as RefObject<never>}
      className={className ? `${s.frame} ${s.plain} ${className}` : `${s.frame} ${s.plain}`}
      data-frame-cut={cut > 0 ? '' : undefined}
      style={{ ...style, ['--cut' as string]: `${cut}px` } as CSSProperties}
    >
      <div className={innerClassName ? `${s.inner} ${innerClassName}` : s.inner}>
        <InCard.Provider value={rounded ? true : scope}>{children}</InCard.Provider>
      </div>
      {size && size.w > cut && size.h > cut ? (
        <svg className={s.edge} width={size.w} height={size.h} aria-hidden="true" data-cut-edge="">
          <path d={cutFramePath(size.w, size.h, cut, corner.round)} />
        </svg>
      ) : null}
    </Tag>
  );
}

const KIND_CLASS: Record<TicketKind, string | undefined> = { wallet: s.wallet, blank: s.blank, plate: s.plate, quiet: s.quiet };
const BACK_CLASS = [s.back1, s.back2, s.back3];

function TicketFrame({ ticket, footer, as: Tag = 'div', cut: cutProp = 16, className, innerClassName, style, children, ...rest }: CutFrameProps & { ticket: TicketSpec }) {
  const frame = useRef<HTMLElement>(null);
  const g = useTicketGeom(frame, true, cutProp);
  const cut = g?.cut ?? cutProp;
  const mask = `ticket-backs${useId().replace(/[^\w-]/g, '')}`;
  const split = footer !== undefined && footer !== null && footer !== false;
  const slots = ticket.stack ? Math.max(0, Math.min(3, Math.floor(ticket.stack.slots))) : 0;
  const active = ticket.stack ? Math.max(0, Math.min(slots, Math.floor(ticket.stack.active))) : 0;
  const ok = g && g.w > cut && g.h > cut;
  const clip = ok ? `path('${pointsPath(ticketPoints(g.w, g.h, cut, g.seam, 0), g.w, g.rtl)}')` : undefined;
  const line = ok ? ticketPoints(g.w, g.h, cut, g.seam, 0.5) : [];
  // The notches drew only when the seam left room for them (more points than the plain outline's five).
  const notched = line.length > 5;
  const cls = [s.frame, s.ticket, KIND_CLASS[ticket.kind], ticket.owned ? s.owned : '', split ? s.split : '', className ?? ''].filter(Boolean).join(' ');
  const body = (
    <Tag
      {...rest}
      ref={frame as RefObject<never>}
      className={cls}
      data-ticket={ticket.kind}
      data-owned={ticket.owned ? '' : undefined}
      style={{ ...style, ['--cut' as string]: `${cut}px` } as CSSProperties}
    >
      <div className={innerClassName ? `${s.inner} ${innerClassName}` : s.inner} style={clip ? { clipPath: clip } : undefined}>
        {split ? (
          <>
            <div className={s.splitBody}>{children}</div>
            <div className={s.splitStub} data-ticket-seam="">
              {footer}
            </div>
          </>
        ) : (
          children
        )}
      </div>
      {ok ? (
        <svg className={`${s.edge} ${s.ticketEdge}`} width={g.w} height={g.h} aria-hidden="true" data-cut-edge="">
          <path className={s.outline} d={pointsPath(line, g.w, g.rtl)} />
          {g.seam && notched ? <line className={s.perforation} {...seamLine(g.w, g.h, g.seam, g.rtl)} /> : null}
        </svg>
      ) : null}
    </Tag>
  );
  if (!ticket.stack) return body;
  // The tickets behind: each masked out of the ticket just in front of it (the front ticket for the first), so only its
  // edges above and at the end show, one step each, nearest strongest. The offset runs along the cut, so the ticket in
  // front covers every part of this one that any nearer ticket covers (the outline is convex): no edge draws through
  // a free ticket in front, and the slanted corners never stack. The stack keeps room for the farthest one above and
  // at the end.
  const step = g?.step ?? 8;
  const depth = slots * step;
  return (
    <div className={s.stack}>
      <div className={s.stackPad} style={{ ['--stack-depth' as string]: `calc(${slots} * var(--ticket-stack-step))` } as CSSProperties} data-stack-slots={slots} data-stack-active={active}>
      {ok && slots > 0 ? (
        <svg className={s.backs} width={g.w} height={g.h} aria-hidden="true">
          <defs>
            {[1, 2, 3]
              .filter((k) => k <= slots)
              .map((k) => (
                <mask key={k} id={`${mask}-${k}`} data-mask-for={k} maskUnits="userSpaceOnUse" x={-depth - 2} y={-depth - 2} width={g.w + 2 * depth + 4} height={g.h + 2 * depth + 4}>
                  <rect x={-depth - 2} y={-depth - 2} width={g.w + 2 * depth + 4} height={g.h + 2 * depth + 4} fill="white" />
                  <path d={pointsPath(ticketPoints(g.w, g.h, cut, null, 0), g.w, g.rtl, (k - 1) * step, -(k - 1) * step)} fill="black" />
                </mask>
              ))}
          </defs>
          {[3, 2, 1]
            .filter((k) => k <= slots)
            .map((k) => (
              <path
                key={k}
                className={`${s.back} ${BACK_CLASS[k - 1]} ${k <= active ? s.occupied : ''}`}
                data-back={k}
                data-occupied={k <= active ? '' : undefined}
                mask={`url(#${mask}-${k})`}
                d={pointsPath(ticketPoints(g.w, g.h, cut, null, 0.5), g.w, g.rtl, k * step, -k * step)}
              />
            ))}
        </svg>
      ) : null}
        {body}
      </div>
    </div>
  );
}
