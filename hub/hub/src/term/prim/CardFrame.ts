// A card's frame, with its title where a terminal has room for it: IN the top border, not on a row inside.
//
//   framed   ┌ Security ───────────────────────────── [Review] ┐     the title in bold after the corner, the card's
//            │ ✓ Your email address is verified.               │     actions (`end`) before the far corner
//            └─────────────────────────────────────────────────┘
//   open     ── Security ──────────────────────────── [Review] ─     a titled rule: no sides, no bottom
//            ✓ Your email address is verified.                         (on the page its body keeps one cell clear at
//                                                                      the end, where a scrollbar may stand)
//
// `density: 'auto'` (the default) frames a card that stands on a page at least FRAME_MIN_COLS wide, and draws it open
// when the pane is narrower (two columns of sides are a lot of an 80-column screen) or when the card is INSIDE another
// card: a frame inside a frame is a second box around the same words, so a nested card is always open. The body of a
// layer (a drawer, a dialog) is its own pane, so a card in it asks the layer's width, not the page's. A caller that
// draws its own frame around cards wraps them in <CardNest>, and they are open too.
// The frame's colour: `line`, `lineStrong` for the current card (`tone: 'current'`), the danger or warning colour for
// a card of that tone. Blue on a frame means focus and nothing else. The top row is a real row (text and a grown
// rule), so the title and the actions never lie over the border: nothing here overdraws. Actions too wide to share the
// top row with the WHOLE title take the first row inside the card instead, at its end: a title is never cut to make
// room for buttons (it is cut only when it is wider than the card).
import { createContext, createElement, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode, type Ref } from 'react';
import { Box } from './Box';
import { Text } from './Text';
import { GLYPH } from './look';
import { oweMeasurement, paidMeasurement } from './measuring';
import type { BoxRenderable } from './otui';
import type { Sem } from './semantics';
import { usePaneSize } from './size';
import type { Colour } from './tokens';

/** From this many columns of pane a top-level card is framed; narrower, it is open. */
export const FRAME_MIN_COLS = 100;

/** Cells of the top row that are neither title nor actions: the corners, the pads around both, one cell of rule. */
const TOP_CHROME = 7;
/** The title's own two pad cells (its measured width holds them already). */
const TITLE_PADS = 2;

/** From this many rows of pane an open card on the page keeps one blank row under it: it has no bottom border to part
 *  it from what follows. A shorter pane keeps the row for content (the next card's rule parts them). */
const AIR_ROWS = 30;

/** How deep in cards this is (0 = on the page). */
const Depth = createContext(0);
/** True inside a card (or a layer that said so with CardNest). */
export const useInCard = (): boolean => useContext(Depth) > 0;
/** What is inside counts as inside a card: its cards draw open. For the body of a layer that has its own frame. */
export function CardNest({ children }: { children?: ReactNode }): ReactElement {
  const depth = useContext(Depth);
  return createElement(Depth.Provider, { value: depth + 1 }, children);
}

export type CardTone = 'current' | 'danger' | 'warn';
const LINE: Readonly<Record<CardTone, Colour>> = { current: 'lineStrong', danger: 'danger', warn: 'warn' };

export interface CardFrameProps {
  /** The title, drawn in the top border (already styled: a bold Text, or a row of a mark, a title and a count). */
  title?: ReactNode;
  /** The card's actions, at the top border's end. */
  end?: ReactNode;
  tone?: CardTone;
  density?: 'auto' | 'framed' | 'open';
  /** Cells of pad inside the frame on each side (0 for a flush body: a table edge to edge). Default 1. */
  padX?: number;
  boxRef?: Ref<BoxRenderable>;
  raw?: Readonly<Record<string, unknown>>;
  sem?: Sem;
  /** Passed to the card's box (a dashboard cell sizes its card). */
  box?: Readonly<Record<string, unknown>>;
  children?: ReactNode;
}

/** Whether a card draws its frame here: `framed` and `open` say so; `auto` asks the pane and the nesting. */
export function useCardFramed(density: 'auto' | 'framed' | 'open' = 'auto'): boolean {
  const depth = useContext(Depth);
  const { cols } = usePaneSize();
  return density === 'framed' || (density === 'auto' && depth === 0 && cols >= FRAME_MIN_COLS);
}

interface Sizes { rowW: number; endW: number; titleW: number | null }
const NO_SIZES: Sizes = { rowW: 0, endW: 0, titleW: null };

const shown = (n: ReactNode): boolean => n !== undefined && n !== null && n !== false && n !== '';

/** The laid-out geometry of a box and its ancestors, as far as the scrollbar rule reads it. */
interface RowGeo { screenX: number; width: number; parent: RowGeo | null }
interface ScrollGeo extends RowGeo { verticalScrollBar?: { visible: boolean }; viewport?: { screenX: number; width: number } }
/** 1 when the nearest scroll around `n` shows no bar now and `n` reaches the scroll's right edge (the cell its bar takes
 *  when it shows), else 0. */
function barCellFree(n: RowGeo): number {
  for (let a = n.parent as ScrollGeo | null; a; a = a.parent as ScrollGeo | null) {
    const bar = a.verticalScrollBar;
    if (!bar) continue;
    const view = a.viewport;
    if (bar.visible || !view) return 0;
    return n.screenX + n.width >= view.screenX + view.width ? 1 : 0;
  }
  return 0;
}

/** Draws the frame around terminal card content. */
export function CardFrame({ title, end, tone, density = 'auto', padX = 1, boxRef, raw, sem, box, children }: CardFrameProps): ReactElement {
  const depth = useContext(Depth);
  const framed = useCardFramed(density);
  const { rows } = usePaneSize();
  const air = !framed && depth === 0 && rows >= AIR_ROWS;
  const line: Colour = tone ? LINE[tone] : 'line';
  const rule = (key: string, grow: boolean, cells = 1): ReactElement =>
    (grow
      ? createElement(Box, { key, grow: 1, shrink: 1, minWidth: 1, height: 1, border: ['top'], borderColour: line })
      : createElement(Text, { key, colour: line, shrink: 0 }, GLYPH.rule.repeat(cells)));
  const hasTitle = shown(title);
  const hasEnd = shown(end);
  // Measured, each on its own, so where the actions are drawn changes none of them and the choice cannot go back and
  // forth, or depend on how the card got here (a rename, a resize): the row's width is its parent's, the actions' width
  // their own, and the title's its WHOLE width, read from a copy of it that nothing squeezes (laid out off the card and
  // never drawn), never from the title's own box, which the actions beside it narrow. Until the title is measured the
  // actions stand inside the card; they go up when the whole title fits beside them.
  // Inside a scroll the row's width counts the scrollbar's cell as taken whether the bar shows or not: a card on the
  // edge of its view otherwise chose by the bar, and the bar by the card's height (two stable layouts of one page).
  // A measurement that changes the choice is owed until this card's next commit (measuring.ts, as useBoxSize does), so
  // settling never takes a frame drawn before the card chose where its actions go.
  const [m, setM] = useState<Sizes>(NO_SIZES);
  const mRef = useRef(m);
  const debt = useRef(0);
  const pay = (): void => { if (debt.current) { paidMeasurement(debt.current); debt.current = 0; } };
  useLayoutEffect(() => { pay(); });
  useLayoutEffect(() => () => pay(), []);
  const { rowW, endW, titleW } = m;
  const below = hasEnd && (hasTitle
    ? titleW === null || (rowW > 0 && endW > 0 && endW + titleW + TOP_CHROME - TITLE_PADS + (framed ? 0 : 1) > rowW)
    : rowW > 0 && endW > 0 && endW + TOP_CHROME > rowW);
  const report = (next: Partial<Sizes>): void => {
    const cur = mRef.current;
    const n = { ...cur, ...next };
    if (n.rowW === cur.rowW && n.endW === cur.endW && n.titleW === cur.titleW) return;
    if (!debt.current) debt.current = oweMeasurement();
    mRef.current = n;
    setM(n);
  };
  // Read before each paint: the row's width, less the scrollbar's cell when a scroll around it shows no bar now and the
  // row reaches the scroll's edge (the cell the bar takes when it shows).
  const hook = useRef<((n: RowGeo) => void) | null>(null);
  hook.current = (n) => report({ rowW: n.width - barCellFree(n) });
  const topRef = useCallback((n: BoxRenderable | null) => {
    if (n) (n as unknown as { renderBefore?: () => void }).renderBefore = function () { hook.current?.(n as unknown as RowGeo); };
  }, []);
  const endBox = hasEnd ? createElement(Box, { key: 'e', dir: 'row', gap: 2, shrink: 0, onSize: (w: number) => report({ endW: w }) }, end) : null;
  // The top row: corner (or a rule's start), the title, the rule grown between, the actions, the far corner.
  const top = createElement(Box, { key: 'top', dir: 'row', height: 1, shrink: 0, boxRef: topRef },
    createElement(Text, { key: 'a', colour: line, shrink: 0 }, framed ? '┌' : GLYPH.rule.repeat(2)),
    hasTitle ? createElement(Box, { key: 't', dir: 'row', gap: 1, shrink: 1, minWidth: 0, pad: { left: 1, right: 1 } }, title) : null,
    rule('r', true),
    // Beside the title the actions' place on the row is kept by a blank of their width; they are drawn over it (below).
    endBox && !below ? createElement(Box, { key: 'ew', width: endW + 2, height: 1, shrink: 0 }) : null,
    createElement(Text, { key: 'z', colour: line, shrink: 0 }, framed ? '┐' : GLYPH.rule));
  // An open card keeps no clear cell at its end: a cell kept there while the scroll's bar takes one more made the words
  // wrap one cell narrower whenever the bar showed, and a page on the edge of its view drew the bar in one run and not
  // in the next. The words wrap at the content's width, as everything else on the page does.
  const body = createElement(Box, { key: 'body', dir: 'column', grow: 1, shrink: 0, ...(framed ? { border: ['left', 'right', 'bottom'] as Array<'left' | 'right' | 'bottom'>, borderColour: line, padX } : depth === 0 && air ? { pad: { bottom: 1 } } : {}) },
    createElement(Depth.Provider, { key: 'kids', value: depth + 1 }, children));
  // The actions keep ONE parent whether they stand beside the title or inside the card: moving them between the top row
  // and the body remounted them, so a menu open on them closed and lost its focused item when the card was narrowed.
  // Beside, the holder lies over the top row's blank at its end (one cell in from the far corner); inside, it is the
  // card's first row, between the frame's sides (it carries the sides itself, so they run on unbroken into the body).
  // Not a popup: it lies within the card, so the popup check (Box `absolute`) is not asked.
  const holder = endBox
    ? createElement(Box, below
      ? { key: 'eh', dir: 'row', justify: 'end', shrink: 0, ...(framed ? { border: ['left', 'right'] as Array<'left' | 'right'>, borderColour: line, padX: padX === 0 ? 1 : padX } : {}) }
      : { key: 'eh', dir: 'row', shrink: 0, height: 1, pad: { left: 1, right: 1 }, raw: { position: 'absolute', top: 0, right: 1 } }, endBox)
    : null;
  // The title's whole width: the same title in a box that does not shrink, laid out far off the card (which clips it)
  // and out of the semantics tree. Not a popup (no Box `absolute`). The copy is a second live title, so it sits in a
  // holder styled 0 cells wide: the focus store counts everything under a box styled to size 0 as hidden (a collapsed
  // section), so a control in the title (a section's InfoTip) is never a second tab stop. The copy itself is placed
  // absolute in the holder and takes its natural width.
  // The holder declares that it drops what does not fit (`drops`): the copy is cut whole by design, so the layout
  // gate does not read it as a popup clipped by the card's section.
  const titleCopy = hasTitle
    ? createElement(Box, { key: 'tm', width: 0, height: 1, shrink: 0, drops: true, sem: { hidden: true }, raw: { position: 'absolute', left: 100000, top: 0 } },
      createElement(Box, { dir: 'row', gap: 1, shrink: 0, height: 1, pad: { left: 1, right: 1 }, raw: { position: 'absolute', left: 0, top: 0 }, onSize: (w: number) => report({ titleW: w }) }, title))
    : null;
  return createElement(Box, { dir: 'column', shrink: 0, ...(box ?? {}), ...(boxRef ? { boxRef } : {}), ...(raw ? { raw } : {}), ...(sem ? { sem } : {}) }, top, holder, body, titleCopy);
}
