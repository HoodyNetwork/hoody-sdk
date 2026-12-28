// What a wheel event is: a notch of a mouse, or a part of a swipe on a touchpad. A touchpad sends many small events and glides on after
// the fingers have left, soft or for more than a second. One swipe is one step, however strong it is. Pure: no DOM, no clock.

/** So far a touchpad has to be pushed before it counts as a swipe. */
const SWIPE_PX = 24;
/** After a swipe has counted: without an event for so long a stronger one is a new swipe, and after the second time any is. A busy
 *  computer leaves gaps in a glide: what comes after a short one and is no stronger still belongs to it. */
const GAP_MS = 120;
const END_MS = 400;
/** So long after a swipe has counted its own push may still grow; after that a stronger event is a new push. */
const PUSH_MS = 250;
/** A finger that rests or leaves gives a pixel or two the other way: that is no way back. */
const BACK_PX = 8;
/** One tick of a mouse in Chrome on a Mac, where a turned wheel gives whole numbers of it. */
const MAC_TICK_PX = 4.000244140625;

/** The parts of a WheelEvent that are read here. */
export interface WheelLike { deltaX: number; deltaY: number; deltaMode: number; wheelDeltaY?: number | undefined; timeStamp: number }
export type Dir = 1 | -1;
export const dirOf = ({ deltaY }: Pick<WheelLike, 'deltaY'>): Dir => (deltaY > 0 ? 1 : -1);

/** A notch of a mouse wheel, not the glide of a touchpad. Some browsers would scroll back after a notch, for it is far less than half
 *  a card; so a notch is one card. */
export function isNotch({ deltaX, deltaY, deltaMode, wheelDeltaY = 0 }: WheelLike): boolean {
  if (deltaMode !== 0) return true;
  if (deltaX !== 0 || deltaY === 0) return false;
  return (wheelDeltaY !== 0 && wheelDeltaY % 120 === 0 && Math.abs(deltaY) >= 48) || Number.isInteger(deltaY / MAC_TICK_PX);
}

export interface Swipes {
  /** One event. `step`: one card on or back now. `isOurs`: false for a sideways swipe, which stays the browser's own. `isFree`: asked
   *  when a step is due; as long as it says no, the step waits for the next event. */
  takes(e: WheelLike, isFree: () => boolean): { isOurs: boolean; step: Dir | 0 };
  /** This event is of a swipe that goes on. */
  goesOn(e: WheelLike): boolean;
  /** This event has done something else already (a notch that counted, a field that scrolled): what glides on after it is no swipe. */
  spends(e: WheelLike): void;
}

export function createSwipes(): Swipes {
  /** `low`: the weakest event since it counted, so that a new push during the glide is noticed. `side`: how far it went sideways,
   *  `back`: how far the other way in between. */
  let s = { dir: 0, last: -Infinity, sum: 0, side: 0, back: 0, counted: -Infinity, low: 0 };
  /** The last event that did something else. */
  let spent = { dir: 0, at: -Infinity };
  const hasCounted = (): boolean => s.counted !== -Infinity;
  const begin = (dir: number, sum = 0): void => { s = { ...s, dir, sum, side: 0, back: 0, counted: -Infinity }; };
  return {
    goesOn: ({ timeStamp }) => timeStamp - s.last < GAP_MS,
    spends(e) {
      spent = { dir: dirOf(e), at: e.timeStamp };
    },
    takes(e, isFree) {
      const [size, side, at] = [Math.abs(e.deltaY), Math.abs(e.deltaX), e.timeStamp];
      const gap = at - s.last;
      s.last = at;
      if (size === 0) {
        if (gap >= END_MS) begin(0);
        s.side += side;
        return { isOurs: false, step: 0 };
      }
      const dir = dirOf(e);
      const isAgain = hasCounted() && at - s.counted > PUSH_MS && size > s.low * 1.8 + 6;
      // Fingers that push slowly pause as well: as long as nothing counted, a short gap ends nothing.
      if (gap >= END_MS || (gap >= GAP_MS && (dir !== s.dir || (hasCounted() && size > s.low)))) begin(dir);
      else if (s.dir === 0) s.dir = dir;
      else if (dir !== s.dir) {
        s.back += size;
        if (s.back < BACK_PX) return { isOurs: side <= size, step: 0 };
        begin(dir, s.back - size);
      } else if (isAgain) begin(dir);
      s.back = 0;
      if (!hasCounted() && spent.dir === dir && at - spent.at < GAP_MS) s.counted = spent.at;
      s.sum += size;
      s.side += side;
      s.low = !hasCounted() || at - s.counted <= PUSH_MS ? size : Math.min(s.low, size);
      const isSideways = s.side >= SWIPE_PX && s.side > s.sum;
      const isOurs = side <= size && !isSideways;
      if (hasCounted() || s.sum < SWIPE_PX || s.sum <= s.side || !isFree()) return { isOurs, step: 0 };
      s.counted = at;
      return { isOurs, step: dir };
    },
  };
}
