// glide: a log that follows its end moves there in one step (its scroll place is always the true one, so every rule that reads it stays
// exact), and the eye sees the way: the rows in sight start from where they stood and come to rest in a short transform. Nothing is
// laid out for it and no scroll event is made; while it runs the thread clips below its end, so the log is never taller for it. Off with
// reduced motion, in performance mode and where the browser has no animations.

/** How long a move takes. */
export const GLIDE_MS = 180;
const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';
/** A smaller move is already smooth (a slot that opens frame by frame). */
const LEAST = 5;
/** A row this near to where another one went stands in its place. */
const SAME_PLACE = 48;

const still = (): boolean => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-hx-perf');
const offsetOf = (el: Element): number => {
  const m = getComputedStyle(el).transform;
  return m && m !== 'none' && typeof DOMMatrixReadOnly === 'function' ? new DOMMatrixReadOnly(m).m42 : 0;
};

export interface Glide {
  /** The rows of `list` stood `px` lower in `log` than they stand now: they glide from there. `most`: a longer way is not shown.
   *  `inner`: a row that is itself a list of rows. */
  from(log: HTMLElement, list: HTMLElement, px: number, most: number, inner?: HTMLElement | null): void;
  /** Only remembers where the rows stand, for the next move: of a log whose move is not shown (its first moments, a new size). */
  note(log: HTMLElement, list: HTMLElement, inner?: HTMLElement | null): void;
  /** Ends the move where it stands; answers how much lower the rows were drawn at that moment. */
  stop(): number;
}

/** How far each row (the last one first) stood lower than it stands now. `was`: where the rows stood in the thread, `now`: where they
 *  stand; the log went `px` further down. What stands under the place that grew stayed where it was in sight: it does not move. A new row
 *  comes along with the one before it, and one that came between two rows is simply there, unless one that went stood about where it is
 *  drawn now (`gone`: their places): it comes from there. */
export function waysOf<K>(rows: readonly { el: K; now: number }[], was: ReadonlyMap<K, number>, px: number, gone: readonly number[] = []): Map<K, number> {
  const out = new Map<K, number>();
  const left = [...gone];
  let known = false;
  for (const { el, now } of rows) {
    const old = was.get(el);
    const at = old === undefined && known ? left.findIndex((y) => Math.abs(px - (now - y)) <= SAME_PLACE) : -1;
    const from = at < 0 ? old : left.splice(at, 1)[0];
    out.set(el, from !== undefined ? px - (now - from) : known ? 0 : px);
    known ||= old !== undefined;
  }
  return out;
}

export function glideOf(): Glide {
  let run: { list: HTMLElement; all: Map<HTMLElement, Animation> } | null = null;
  let stood = new Map<HTMLElement, number>();
  /** Ends the move; answers how much lower each row was drawn at that moment. */
  const halt = (): Map<HTMLElement, number> => {
    const left = new Map<HTMLElement, number>();
    if (!run) return left;
    const was = run;
    run = null;
    for (const el of was.all.keys()) if (el.isConnected) left.set(el, offsetOf(el));
    for (const a of was.all.values()) a.cancel();
    was.list.style.overflowY = '';
    return left;
  };
  /** The rows in sight, and those within `more` of it, the last one first; what stood before them. */
  const look = (log: HTMLElement, list: HTMLElement, more: number, inner: HTMLElement | null) => {
    const high = log.clientHeight;
    const rows: { el: HTMLElement; now: number }[] = [];
    const walk = (of: HTMLElement): boolean => {
      for (let el = of.lastElementChild as HTMLElement | null; el; el = el.previousElementSibling as HTMLElement | null) {
        if (el === inner) { if (!walk(el)) return false; continue; }
        const tall = el.offsetHeight, y = placeIn(log, el);
        if (tall > 0 && y + tall < -more) return false;
        if (y <= high + more && tall > 0) rows.push({ el, now: y + log.scrollTop });
      }
      return true;
    };
    walk(list);
    const was = stood;
    stood = new Map(rows.map((r) => [r.el, r.now]));
    return { rows, was };
  };
  return {
    stop: () => Math.max(0, ...halt().values()),
    note(log, list, inner = null) { if (!still()) look(log, list, 0, inner); },
    from(log, list, px, most, inner = null) {
      if (still()) return;
      const { rows, was } = look(log, list, Math.min(Math.abs(px), most), inner);
      // A small step is already smooth, and a move that is on its way goes on. (A short talk that stands at the log's end moves its rows
      // up without a scroll: their own ways say so.)
      const ways = waysOf(rows, was, px, [...was].flatMap(([el, y]) => (el.isConnected ? [] : [y])));
      if (Math.abs(px) < LEAST && !rows.some(({ el }) => was.has(el) && Math.abs(ways.get(el) ?? 0) >= LEAST)) return;
      const left = halt();
      const all = new Map<HTMLElement, Animation>();
      for (const { el } of rows) {
        const at = (ways.get(el) ?? 0) + (left.get(el) ?? 0);
        if (Math.abs(at) < 1 || Math.abs(at) > most || typeof el.animate !== 'function' || getComputedStyle(el).position === 'sticky') continue;
        all.set(el, el.animate([{ transform: `translateY(${at}px)` }, { transform: 'none' }], { duration: GLIDE_MS, easing: EASE }));
      }
      const [first] = all.values();
      if (!first) return;
      list.style.overflowY = 'clip';
      const mine = { list, all };
      run = mine;
      first.onfinish = () => { if (run === mine) { run = null; list.style.overflowY = ''; } };
    },
  };
}

/** Where a piece of the thread stands in the log's window, without what a glide adds (offsets do not know transforms). */
export function placeIn(log: HTMLElement, el: HTMLElement): number {
  let y = 0;
  for (let x: HTMLElement | null = el; x && x !== log; x = x.offsetParent as HTMLElement | null) y += x.offsetTop;
  return y - log.scrollTop;
}

/** What the reader looks at: the piece of text at the log's upper edge, then what holds it (the block, the turn), with their places. */
export type ReadAt = readonly { el: HTMLElement; y: number }[];

const PIECES = 'p, li, pre, tr, [data-k], [data-turn], [data-seq]';
export function readAt(log: HTMLElement): ReadAt {
  if (typeof document.elementFromPoint !== 'function') return [];
  const r = log.getBoundingClientRect();
  if (r.height < 1) return [];
  const out: { el: HTMLElement; y: number }[] = [];
  // Between two rows there is nothing: a little lower there is.
  for (const down of [6, 30, 60, 120]) {
    let el = document.elementFromPoint(r.left + r.width / 2, r.top + down)?.closest<HTMLElement>(PIECES) ?? null;
    while (el && log.contains(el) && el !== log) {
      out.push({ el, y: placeIn(log, el) });
      el = el.parentElement?.closest<HTMLElement>(PIECES) ?? null;
    }
    if (out.length > 0) break;
  }
  return out;
}

/** Rows above the reader came, went or changed their height: puts the text they look at back where it stood. Answers whether it moved. */
export function keepReading(log: HTMLElement, at: ReadAt): boolean {
  const on = at.find((x) => x.el.isConnected);
  if (!on) return false;
  const by = placeIn(log, on.el) - on.y;
  if (Math.abs(by) < 1) return false;
  log.scrollTop += by;
  return true;
}

/** Whether a move up over `from` scrolls the log itself (not a code block or a table in it that can still go up). */
export function movesLog(log: HTMLElement, from: EventTarget | null): boolean {
  if (log.scrollTop <= 0) return false;
  for (let el = from instanceof Element ? from : null; el && el !== log; el = el.parentElement) {
    if (el.scrollTop > 0 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return false;
  }
  return true;
}

/** Tells `up` when a hand moves the log up (the wheel, a finger), before the log itself has moved. Answers how to stop listening. */
export function handUp(log: HTMLElement, up: () => void): () => void {
  let y = 0;
  const wheel = (e: WheelEvent) => { if (e.deltaY < 0 && !e.ctrlKey && movesLog(log, e.target)) up(); };
  const down = (e: TouchEvent) => { y = e.touches[0]?.clientY ?? 0; };
  const move = (e: TouchEvent) => {
    const now = e.touches[0]?.clientY ?? 0;
    if (now - y > 3 && movesLog(log, e.target)) up();
  };
  log.addEventListener('wheel', wheel, { passive: true });
  log.addEventListener('touchstart', down, { passive: true });
  log.addEventListener('touchmove', move, { passive: true });
  return () => {
    log.removeEventListener('wheel', wheel);
    log.removeEventListener('touchstart', down);
    log.removeEventListener('touchmove', move);
  };
}
