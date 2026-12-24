// Whether a Board pages at a view size, from the Board itself. The view draws by this, and a change queued against an older
// render reads it again from the Board it is made on (data.ts replays a change on another tab's newer write), so geometry,
// the arrows, a close and a new tile's place never go by what an earlier render saw.
import { PAGE_MAX, type Board } from './model/boards';
import { pageCapacity, pageLayoutOf, readingOrder } from './model/geom';
import { layoutFits } from './scroll';

type Shape = Pick<Board, 'mode' | 'layout'>;

/** More than this size shows at once: the layout does not fit, or a Fit Board holds more than a page. */
export function overflowsAt(b: Shape, w: number, h: number): boolean {
  return !layoutFits(b.mode, b.layout, w, h) || (b.mode !== 'scroll' && readingOrder(b.layout).length > PAGE_MAX);
}

/** The Board is drawn as pages here: it overflows, there is room for more than one tile, and no tile is maximised. */
export function pagedAt(b: Board, w: number, h: number): boolean {
  return pageCapacity(w, h) > 1 && !b.max && overflowsAt(b, w, h);
}

/** The slots drawn out of sight: behind the one tile shown (`shown`: one at a time, or a maximised tile) or off the page
 *  on screen (`page`: its slots, when the Board pages). The view hides exactly these, and the Waiting control names the
 *  waiting tiles among them, so the two never disagree. */
export function offScreen(order: readonly string[], shown: string | null, page: readonly string[] | null): Set<string> {
  return new Set(order.filter((s) => (shown !== null && s !== shown) || (page !== null && !page.includes(s))));
}

/** The waiting tile the Waiting control's Show brings on screen: the first waiting slot out of sight after the active one
 *  in reading order, wrapping, so pressing Show again reaches each in turn. Undefined when none is out of sight. */
export function nextWaiting(order: readonly string[], active: string, waiting: ReadonlySet<string>, off: ReadonlySet<string>): string | undefined {
  const at = order.indexOf(active);
  for (let k = 1; k <= order.length; k++) {
    const s = order[(Math.max(0, at) + k) % order.length] as string;
    if (waiting.has(s) && off.has(s)) return s;
  }
  return undefined;
}

/** What the arrows and swaps move over here: the page on screen when the Board pages, otherwise the saved layout. */
export function navLayoutAt(b: Board, w: number, h: number): Board['layout'] {
  return pagedAt(b, w, h) ? pageLayoutOf(b.layout, b.active, pageCapacity(w, h)) : b.layout;
}
