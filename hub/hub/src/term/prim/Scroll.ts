// Scroll: a Box whose content scrolls (wheel, and keys when it has the focus through the engine).
import { useMemo, useRef, useState, type ReactElement, type Ref, useEffect } from 'react';
import { el, type ScrollBoxRenderable } from './otui';
import { layoutOf, type BoxProps } from './Box';
import { mergeRefs, useSem } from './semantics';
import { useFocusedNode } from './focus';
import { fill, colourTier } from './tokens';
import { oweMeasurement, paidMeasurement } from './measuring';

export interface ScrollProps extends Omit<BoxProps, 'boxRef' | 'wrap' | 'clip'> {
  /** Keep the end in view as content is added (logs). */
  stickBottom?: boolean;
  scrollRef?: Ref<ScrollBoxRenderable>;
  /** Keep the focused thing in view: Tab to something below the fold scrolls it up (the browser's focus scroll). */
  followFocus?: boolean;
  /** What is shown (a page's route), for a Scroll that outlives it: a bar kept for one thing is not kept for the next. */
  showing?: string;
}

/** Hosts content that can scroll within a terminal viewport. */
export function Scroll(p: ScrollProps): ReactElement {
  const { flexDirection, gap, paddingX, paddingY, ...outer } = layoutOf(p) as Record<string, unknown>;
  const sized = p.height !== undefined || (p.grow ?? 0) > 0 || p.basis !== undefined;
  const props: Record<string, unknown> = {
    ...outer,
    // Unsized: the content keeps its own height (the engine otherwise stretches it to the viewport), so its height is
    // what the box is capped to below.
    contentOptions: { flexDirection, ...(gap !== undefined && { gap }), ...(paddingX !== undefined && { paddingX }), ...(paddingY !== undefined && { paddingY }), ...(!sized && { minHeight: 0 }) },
    scrollY: true,
    viewportCulling: true,
  };
  if (p.stickBottom) Object.assign(props, { stickyScroll: true, stickyStart: 'bottom' });
  // The scrollbar: the thumb in the strong line colour on a track of the current row's ground, so the thumb reads
  // 4.5:1 against its track and the page (a thumb on a `line` track was 1.6:1). The engine's own thumb (#9a9ea3) was
  // the brightest mark on a page. On the 16-colour tier the thumb is the line slot on the terminal's own ground; mono
  // has no colours and keeps the engine's pair.
  const thumb = colourTier() === 'mono' ? undefined : fill('lineStrong');
  const track = colourTier() === 'mono' ? undefined : fill('selected');
  // One object while the colours stand (a new one each render would re-set the engine's bar each render).
  const bar = useMemo(() => (thumb && track ? { trackOptions: { foregroundColor: thumb, backgroundColor: track } } : null), [thumb, track]);
  if (bar) props.scrollbarOptions = bar;
  const semRef = useSem(p.sem, {});
  const self = useRef<ScrollBoxRenderable | null>(null);
  // A Scroll with no size of its own (no height, no grow, no basis) is as tall as its content, at most the room it is
  // given, as a CSS `overflow: auto` box in an auto-height column. The engine's scrollbox instead took the height of the
  // nearest sized ancestor (a 6-row picker list stood 281 rows tall, and every box around it was measured shorter than
  // its child: Bots settings, Helpers). Its content's laid-out height caps it.
  const [contentH, setContentH] = useState<number | null>(null);
  useEffect(() => {
    const content = (self.current as unknown as { content?: { height: number; onSizeChange?: () => void } } | null)?.content;
    if (sized || !content) return;
    const read = (): void => { const h = content.height; setContentH((o) => (o === h ? o : h)); };
    content.onSizeChange = read;
    read();
    return () => { content.onSizeChange = undefined; };
  }, [sized]);
  // 0 = not measured yet (the panel had no width when the content was first read: its children are not laid out). A
  // cap of 0 would keep them unlaid for good (a Dialog body that never showed), so no cap until a real height.
  if (!sized && contentH !== null && contentH > 0) {
    // Padding sits on the content (contentOptions), so it is inside the content's height already.
    const cap = contentH;
    props.maxHeight = typeof p.maxHeight === 'number' ? Math.min(p.maxHeight, cap) : p.maxHeight === undefined ? cap : p.maxHeight;
  }
  // The bar takes a cell from the content, so a page on the edge of its view has two layouts that both hold: with the
  // bar the words wrap a cell narrower, the content is a line too tall and needs the bar; without it everything fits.
  // Which one drew depended on how the page got there (one tall paint while it loaded was enough for the bar to stay).
  // The layout without the bar is the one to draw whenever it fits: a bar that shows is held hidden for two paints,
  // once for each content height and box it shows for, and let go again. If the content fits without it, it stays
  // away; if not, it comes back at once, the reader's place is put back, and it is not asked again for that height and
  // box (a card inside that chooses by its own width settles by itself; asking it again each time made the two go
  // back and forth).
  const follows = p.stickBottom === true;
  const what = useRef('');
  what.current = p.showing ?? '';
  const watch = useMemo(() => {
    const asked = new Set<string>();
    // Paints left with the bar held hidden: the words inside wrap again one layout after the view got its cell back.
    let asking = 0;
    // Owed while the question is open (measuring.ts): a frame is not final, and nothing acts on its layout, before the
    // answer is drawn.
    let debt = 0;
    let place = 0;
    // Content that chooses its own height by its width (a list that shows as many whole rows as fit) can need the bar only while
    // the bar is away: the bar came and went without end (Bots at 120x40). A bar that turned BAR_TURNS times in quick succession
    // stays, whatever fits. It is let go when the box has another size, shows something else (`showing`) or stops scrolling, and
    // when the content has another height than it was kept for, once it stood still for `calm` ms (in time, not in paints: a page
    // nobody touches is not painted). Each time that brings the turning back, the next wait is twice as long.
    let of = '';
    let shown = false;
    let turns = 0;
    let since = 0;
    let kept = false;
    let keptAt = 0;
    let height = 0;
    let stood = 0;
    let changed = false;
    let calm = BAR_CALM_MS;
    /** Whether the bar is kept for now, so that nothing below asks for it. */
    const keeps = (n: ScrollBoxRenderable, bar: { visible: boolean | null }): boolean => {
      const box = n.scrollY ? `${n.width}x${n.height}:${what.current}` : 'still';
      if (of !== box) {
        of = box; turns = 0; since = 0; calm = BAR_CALM_MS;
        if (kept) { kept = false; bar.visible = null; n.requestRender(); }
        shown = bar.visible === true;
        return false;
      }
      if (kept) {
        const tall = contentRows(n);
        const at = performance.now();
        const rested = at - stood >= calm;
        if (tall !== height) {
          height = tall; stood = at;
          // Right after the bar was kept the content only takes its place beside it: the last turn, not a change.
          if (at - keptAt >= calm / 2) changed = true;
        }
        if (!changed || !rested) return true;
        kept = false; turns = 0; calm *= 2;
        bar.visible = null;
        n.requestRender();
        return true;
      }
      since++;
      const now = bar.visible === true;
      if (now === shown) return false;
      shown = now;
      turns = since <= BAR_QUICK_PAINTS ? turns + 1 : 1;
      since = 0;
      if (!now || turns < BAR_TURNS) return false;
      kept = true; changed = false; height = contentRows(n); keptAt = stood = performance.now();
      bar.visible = true;
      return true;
    };
    return (n: ScrollBoxRenderable | null): void => {
      if (!n) { if (debt) { paidMeasurement(debt); debt = 0; } return; }
      (n as unknown as { renderBefore?: () => void }).renderBefore = function () {
        const bar = n.verticalScrollBar as unknown as { visible: boolean | null };
        if (asking > 0) { asking--; if (asking === 0) bar.visible = null; n.requestRender(); return; }
        const view = (n as unknown as { viewport: { height: number } }).viewport.height;
        if (debt) {
          paidMeasurement(debt); debt = 0;
          if (bar.visible === true && n.scrollTop !== place) n.scrollTop = place;
        }
        if (keeps(n, bar) || bar.visible !== true) return;
        // Only when the content is a row or two over (what words wrapped a cell narrower add): a longer page keeps
        // its bar without a paint that drops it, and so does a transcript that follows its end.
        if (follows || n.scrollHeight - view > BAR_ASK_ROWS) return;
        const now = `${n.width}x${n.height}:${n.scrollHeight}`;
        if (asked.has(now)) return;
        if (asked.size > 64) asked.clear();
        asked.add(now);
        asking = 2;
        debt = oweMeasurement();
        place = n.scrollTop;
        bar.visible = false;
        n.requestRender();
      };
    };
  }, [follows]);
  props.ref = useMemo(() => mergeRefs(p.scrollRef, semRef, self, watch), [p.scrollRef, semRef, watch]);
  const follow = p.followFocus === true;
  // Read by focus.ts clipping-aware Tab: a following scroll brings a clipped focusable into view, so Tab may stop on it.
  if (self.current) (self.current as unknown as { hxFollowFocus?: boolean }).hxFollowFocus = follow;
  useEffect(() => { if (self.current) (self.current as unknown as { hxFollowFocus?: boolean }).hxFollowFocus = follow; });
  useFocusedNode((node, how, _reasks, rect, again) => {
    const box = self.current;
    // A control that turned off under the focus did not move: nothing scrolls to it.
    if (again === 'off') return;
    // An autoFocus nobody asked for never scrolls (a browser does not scroll the page to it): only Tab, a click, focus().
    if (!follow || !box || !node || how === 'auto') return;
    // Only a node inside this scroll's content.
    for (let n: { parent?: unknown } | null = node as unknown as { parent?: unknown }; n; n = (n.parent as { parent?: unknown } | null | undefined) ?? null) {
      if (n === (box as unknown)) {
        try {
          // A focusable with a cursor inside it (a list taller than the view): its cursor rows are brought into view.
          if (rect) revealRows(box, (node as unknown as { y: number }).y + rect.y, Math.max(1, rect.height));
          else {
            const tgt = revealTarget(node, box);
            // Taller than the view with its top already in view (a tall editor a wizard step opens on): nothing scrolls,
            // so the step's heading and words above it stay; one whose top is out of view is brought in at its top.
            if (!tallTopShown(tgt, box)) box.scrollChildIntoView(tgt as never, { align: 'nearest' });
          }
        } catch { /* gone mid-scroll */ }
        return;
      }
    }
  });
  return el('scrollbox', props, p.children);
}

/** The most rows over its view a content may be for its bar to be asked whether it is needed (Scroll, below). */
const BAR_ASK_ROWS = 2;
/** So many turns of the bar (it comes, it goes), each within BAR_QUICK_PAINTS of the one before, and it stays (Scroll, above). */
const BAR_TURNS = 6;
const BAR_QUICK_PAINTS = 12;
/** So long (ms) a content under a kept bar stands still before another height lets the bar go. */
const BAR_CALM_MS = 1000;

/** The rows the content's own boxes take: scrollHeight is never less than the view, so it hides that a short content got shorter. */
function contentRows(n: ScrollBoxRenderable): number {
  const content = (n as unknown as { content: { y: number; getChildren(): { y: number; height: number }[] } }).content;
  return Math.max(0, ...content.getChildren().map((c) => c.y + c.height - content.y));
}

/** True when `n` is taller than the scroll's viewport and its first row is inside it. */
function tallTopShown(n: unknown, box: ScrollBoxRenderable): boolean {
  const v = (box as unknown as { viewport?: { y: number; height: number } }).viewport;
  const t = n as { y?: number; height?: number };
  if (!v || typeof t.y !== 'number' || typeof t.height !== 'number') return false;
  return t.height > v.height && t.y >= v.y && t.y < v.y + v.height;
}

/** Scrolls as little as possible so the screen rows [y, y + h) are inside the scroll's viewport. */
function revealRows(box: ScrollBoxRenderable, y: number, h: number): void {
  const b = box as unknown as { viewport: { y: number; height: number }; scrollTop: number; scrollTo(n: number): void };
  const top = b.viewport.y, rows = b.viewport.height;
  if (y < top) b.scrollTo(b.scrollTop - (top - y));
  else if (y + h > top + rows) b.scrollTo(b.scrollTop + Math.min(y - top, y + h - (top + rows)));
}
/** Marks a box that is brought into view whole when focus lands inside it (a field: label, control, description). */
export const REVEAL_FRAME = 'hxRevealFrame';
/** What a focus scroll brings into view: the nearest enclosing reveal frame (FieldFrame) when it fits the viewport, so
 *  a field reached by Shift+Tab (scrolling up) shows its label, not just its control at the top edge (the New realm
 *  "Name" field at 80x24); else the focused node itself. */
export function revealTarget<T>(node: T, box: unknown): T {
  const view = (box as { viewport?: { height?: number } }).viewport?.height;
  for (let n = (node as unknown as { parent?: unknown } | null); n && n !== box; n = (n.parent as { parent?: unknown } | null | undefined) ?? null) {
    if ((n as Record<string, unknown>)[REVEAL_FRAME] === true) {
      const h = (n as { height?: number }).height ?? 0;
      return (view === undefined || h <= view ? n : node) as T;
    }
  }
  return node;
}
