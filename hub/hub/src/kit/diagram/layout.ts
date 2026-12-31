// Where each box of the diagram stands. Pure. The root (a Bot) at the left; the others (its tasks) to the right of it, each on its own line. Many stand
// in frames by what they need (Needs you, Working, Done), as many beside each other as the window holds. The map never opens smaller
// than its words are written. It takes the richest form that fits whole (formOf): boxes with all they say, else close ones of one or two
// lines, else those in frames that show as many as there is room for. What waits for the person is never folded away.

/** Where a thing stands for the person: it waits for them, it works, or it has nothing to do now. */
export type DiagramGroup = 'needs' | 'works' | 'done';
export interface Size { w: number; h: number }
export interface Spot extends Size { id: string; x: number; y: number; group: DiagramGroup }
/** `down`: the others stand below the root, not beside it. */
export interface Plan extends Size { root: Spot; items: Spot[]; frames: Spot[]; down?: true }

export const BOX_W = 320;
export const ANSWER_W = 420;
const LANE = 136;
const GAP = 24;
const PAD = 24;
const FRAME_PAD = 12;
const FRAME_HEAD = 48;
/** The distances of a plan. */
interface Gaps { lane: number; gap: number; pad: number; framePad: number; frameHead: number }
const ROOMY: Gaps = { lane: LANE, gap: GAP, pad: PAD, framePad: FRAME_PAD, frameHead: FRAME_HEAD };
/** Close boxes, each on a line of its own (when it was started stands on the line) or in frames. */
const LINED: Gaps = { ...ROOMY, gap: 12, pad: 16 };
const PACKED: Gaps = { lane: 72, gap: 10, pad: 12, framePad: 8, frameHead: 36 };
/** The height a close box is given (Diagram.tsx); the root's is its own. */
export const CLOSE_H: Readonly<Record<DiagramGroup, number>> = { needs: 104, works: 56, done: 56 };
const CLOSE_ROOT_W = 248;
/** A close box holds a title from this width on, and needs no more than the other. */
const CLOSE_W = 272;
const CLOSE_MAX_W = 380;
/** What a roomy box takes at most, before it is measured. */
const ROOMY_H: Readonly<Record<DiagramGroup, number>> = { needs: 200, works: 190, done: 170 };
const ANSWER_H = 450;
/** Up to this many tasks each have a line of their own; more stand in frames. */
export const FEW = 9;
/** Above this a few boxes look blown up. */
const LARGEST = 1.4;

type Item = Size & { id: string; group: DiagramGroup };

/** Boxes in rows of at most `width`, in their order. */
function flow(items: readonly Item[], x0: number, y0: number, width: number, gap: number): { spots: Spot[]; h: number } {
  let x = 0, y = 0, row = 0;
  const spots = items.map((it): Spot => {
    if (x > 0 && x + it.w > width + 0.5) { x = 0; y += row + gap; row = 0; }
    const spot = { ...it, x: x0 + x, y: y0 + y };
    x += it.w + gap;
    row = Math.max(row, it.h);
    return spot;
  });
  return { spots, h: y + row };
}

function planWith(bot: Item, items: readonly Item[], cols: number, framed: boolean, room: Size, g: Gaps = ROOMY, box = BOX_W): Plan {
  const left = g.pad + bot.w + g.lane;
  const width = Math.max(cols * box + (cols - 1) * g.gap, ...items.map((x) => x.w));
  const tasks: Spot[] = [];
  const frames: Spot[] = [];
  let y = g.pad, w = 0;
  if (!framed) {
    for (const it of items) { tasks.push({ ...it, x: left, y }); y += it.h + g.gap; w = Math.max(w, it.w); }
  } else {
    for (const group of ['needs', 'works', 'done'] as const) {
      const own = items.filter((x) => x.group === group);
      if (own.length === 0) continue;
      const f = flow(own, left + g.framePad, y + g.frameHead, width, g.gap);
      tasks.push(...f.spots);
      const h = g.frameHead + f.h + g.framePad;
      frames.push({ id: group, group, x: left, y, w: width + 2 * g.framePad, h });
      y += h + g.gap;
      w = width + 2 * g.framePad;
    }
  }
  const h = Math.max(y - g.gap, g.pad + bot.h) + g.pad;
  // Beside its tasks' middle where all is in sight; else at the top, or the map would open without the Bot.
  const top = h > room.h ? g.pad : Math.max(g.pad, (h - bot.h) / 2);
  return { w: items.length === 0 ? 2 * g.pad + bot.w : left + w + g.pad, h, items: tasks, frames, root: { ...bot, x: g.pad, y: top } };
}

/** How much smaller or larger the plan is drawn so that all of it is seen. */
export const fitOf = (plan: Size, room: Size): number => Math.min(room.w / plan.w, room.h / plan.h);

/** Under this width there is no room beside the Bot: its tasks stand below it, hanging on one line at the left. */
const BESIDE = 2 * PAD + ANSWER_W + LANE + BOX_W;
const HANG = 28;
/** Lines of words longer than in a box this wide are hard to read. */
const WIDEST = 560;

function planDown(bot: Item, items: readonly Item[], room: Size, framed: boolean): Plan {
  const pad = 12;
  const full = Math.min(WIDEST, Math.max(280, room.w - 2 * pad));
  const w = full - HANG;
  const tasks: Spot[] = [];
  const frames: Spot[] = [];
  let y = pad + bot.h + GAP;
  for (const group of framed ? (['needs', 'works', 'done'] as const) : ([null] as const)) {
    const own = group === null ? items : items.filter((x) => x.group === group);
    if (own.length === 0) continue;
    const top = y;
    if (group) y += FRAME_HEAD;
    for (const it of own) { tasks.push({ ...it, w: group ? w - 2 * pad : w, x: pad + HANG + (group ? pad : 0), y }); y += it.h + GAP; }
    if (group) frames.push({ id: group, group, x: pad + HANG, y: top, w, h: y - top });
    if (group) y += GAP;
  }
  return { w: full + 2 * pad, h: y - GAP + pad, items: tasks, frames, down: true, root: { ...bot, w: full, x: pad, y: pad } };
}

/** How the diagram is drawn in a window: `close` boxes or roomy ones, in frames or each on its line, how wide, and how many of those that
 *  work or rest are seen before the rest is asked for (undefined: all). `opens`: there is room for the first request to stand open by itself. */
export interface Form { close: boolean; opens: boolean; framed: boolean; root: number; box: number; cols: number; works?: number; done?: number }
/** The most columns that are of use: no frame holds more boxes beside each other, and none stays empty in all of them. */
const widest = (groups: readonly DiagramGroup[]): number => Math.min(9, Math.max(0, ...(['needs', 'works', 'done'] as const).map((g) => groups.filter((x) => x === g).length)));
/** How many with nothing to do now the roomy frames show first. */
const DONE_FIRST = 4;

/** Decided from what there is and the window alone, never from measured boxes: a box that grows cannot change the form under the reader's
 *  hand. `asks`: the root waits with a request of its own. Roomy boxes with the first request open, else roomy ones whose requests are
 *  opened by a press, else close ones. */
export function formOf(groups: readonly DiagramGroup[], asks: boolean, room: Size): Form {
  const roomy = { close: false, opens: true, root: BOX_W, box: BOX_W, cols: 0 };
  const framed = groups.length > FEW;
  if (room.w < BESIDE) return { ...roomy, framed, ...(framed ? { done: DONE_FIRST } : {}) };
  const items = (h: Readonly<Record<DiagramGroup, number>>, w: number): Item[] => groups.map((group, i) => ({ id: String(i), group, w, h: h[group] }));
  const whole = (p: Plan): boolean => fitOf(p, room) >= 1;
  const first = groups.indexOf('needs');
  for (const opens of asks || first >= 0 ? [true, false] : [true]) {
    const full = items(ROOMY_H, BOX_W).map((x, i) => (opens && !asks && i === first ? { ...x, w: ANSWER_W, h: ANSWER_H } : x));
    const root: Item = { id: '', group: 'done', w: opens && asks ? ANSWER_W : BOX_W, h: opens && asks ? ANSWER_H : 200 };
    if (!framed && whole(planWith(root, full, 1, false, room))) return { ...roomy, opens, framed: false };
    if (groups.length > 2) for (let cols = 2; cols <= widest(groups); cols++) if (whole(planWith(root, full, cols, true, room))) return { ...roomy, opens, framed: true, cols };
  }

  const near: Item = { id: '', group: 'done', w: CLOSE_ROOT_W, h: 200 };
  const lined = Math.min(CLOSE_MAX_W, room.w - 2 * LINED.pad - CLOSE_ROOT_W - LINED.lane);
  const line = { close: true, opens: false, framed: false, root: CLOSE_ROOT_W, box: lined, cols: 1 };
  if (!framed && whole(planWith(near, items(CLOSE_H, lined), 1, false, room, LINED, lined))) return line;

  const wide = room.w - 2 * PACKED.pad - CLOSE_ROOT_W - PACKED.lane - 2 * PACKED.framePad;
  const most = Math.max(1, Math.floor((wide + PACKED.gap) / (CLOSE_W + PACKED.gap)));
  const boxAt = (cols: number): number => Math.min(CLOSE_MAX_W, Math.floor((wide - (cols - 1) * PACKED.gap) / cols));
  for (let cols = Math.min(2, most); cols <= most; cols++) {
    if (whole(planWith(near, items(CLOSE_H, boxAt(cols)), cols, true, room, PACKED, boxAt(cols)))) return { close: true, opens: false, framed: true, root: CLOSE_ROOT_W, box: boxAt(cols), cols };
  }
  // Not all of them: what waits is whole, then a row of each, then what works before what rests, for as long as there is room.
  const count = (g: DiagramGroup): number => groups.filter((x) => x === g).length;
  const works = Math.ceil(count('works') / most), done = Math.ceil(count('done') / most);
  const tall = (w: number, d: number): number => {
    const rows = [[Math.ceil(count('needs') / most), CLOSE_H.needs], [w, CLOSE_H.works], [d, CLOSE_H.done]].filter(([n]) => n! > 0) as [number, number][];
    return 2 * PACKED.pad + rows.reduce((sum, [n, h]) => sum + PACKED.frameHead + PACKED.framePad + n * h + (n - 1) * PACKED.gap, 0) + (rows.length - 1) * PACKED.gap;
  };
  let w = Math.min(1, works), d = Math.min(1, done);
  while (w < works && tall(w + 1, d) <= room.h) w++;
  while (d < done && tall(w, d + 1) <= room.h) d++;
  return { close: true, opens: false, framed: true, root: CLOSE_ROOT_W, box: boxAt(most), cols: most, works: w * most, done: d * most };
}

export function planOf(bot: Item, items: readonly Item[], room: Size, framed: boolean, form?: Form): Plan {
  if (room.w < BESIDE) return planDown(bot, items, room, framed);
  if (form?.close) return planWith(bot, items, form.cols, framed, room, framed ? PACKED : LINED, form.box);
  const first = planWith(bot, items, 1, framed, room);
  if (!framed) return first;
  let best = first, wide = first;
  for (let cols = 2; cols <= widest(items.map((x) => x.group)); cols++) {
    const next = planWith(bot, items, cols, true, room);
    if (fitOf(next, room) > fitOf(best, room)) best = next;
    if (next.w <= room.w) wide = next;
  }
  return fitOf(best, room) >= 1 ? best : wide;
}

/** The size the plan opens at: all of it in sight, but never smaller than its words are written. */
export function openAt(plan: Plan, room: Size): number {
  if (plan.down) return Math.min(1, room.w / plan.w);
  return Math.max(1, Math.min(plan.items.length === 0 ? 1 : LARGEST, fitOf(plan, room)));
}
