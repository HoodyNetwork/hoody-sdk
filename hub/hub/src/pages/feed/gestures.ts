// Movement, as numbers: one movement is one card. Pure: no DOM, no clock. useGestures.ts feeds it the browser's events.
// Up (a swipe up, a wheel turned down) goes on, down goes back. A movement never presses an answer.

export type Move = 'on' | 'back';

/** A swipe counts from this part of the card's height … */
export const SWIPE_PART = 1 / 4;
/** … or as a quick one from this many px. */
export const FLICK_PX = 48;
/** Quick: at least this many px a millisecond over the whole movement. */
const FLICK_SPEED = 0.3;
/** After a card the wheel is deaf for this long. */
export const WHEEL_DEAF_MS = 450;
/** A pause this long ends one movement of a touchpad: what comes before it is the same roll. */
const ROLL_GAP_MS = 150;
/** How far the wheel must turn to count (one notch of any mouse is more). */
const WHEEL_MIN_PX = 30;
/** One notch of a mouse is at least this much, and each the same. */
const NOTCH_PX = 100;
const LINE_PX = 16;
/** A finger that moved this far no longer presses the button under it. */
export const NOT_A_TAP_PX = 10;

export interface Swipe {
  dx: number;
  /** Below 0: upwards. */
  dy: number;
  ms: number;
  /** The card's height. */
  height: number;
}

/** What a finished touch meant; null: nothing, the card stays. */
export function swipeMove({ dx, dy, ms, height }: Swipe): Move | null {
  const far = Math.abs(dy);
  if (far <= Math.abs(dx)) return null;
  const quick = far >= FLICK_PX && far / Math.max(1, ms) >= FLICK_SPEED;
  if (!quick && !(height > 0 && far >= height * SWIPE_PART)) return null;
  return dy < 0 ? 'on' : 'back';
}

export interface WheelState {
  /** When the last wheel event came. */
  at: number;
  /** How far this movement has turned since it began. */
  sum: number;
  /** This movement already moved a card. */
  spent: boolean;
  deafUntil: number;
  /** The size of the last event. */
  size: number;
  /** The smallest event since the wheel hears again: a new push grows from there, a roll never does. */
  low: number;
}
export const WHEEL_START: WheelState = { at: -Infinity, sum: 0, spent: false, deafUntil: -Infinity, size: 0, low: 0 };

export interface WheelInput {
  deltaY: number;
  /** WheelEvent.deltaMode: 0 px, 1 lines, 2 pages. */
  deltaMode: number;
  t: number;
}

/** One wheel event. What a touchpad rolls on after the finger has left gets smaller and has no pause: no new movement. */
export function wheelMove(s: WheelState, e: WheelInput): { state: WheelState; move: Move | null } {
  const dy = e.deltaMode === 1 ? e.deltaY * LINE_PX : e.deltaMode === 2 ? e.deltaY * NOTCH_PX : e.deltaY;
  const size = Math.abs(dy);
  if (size === 0) return { state: s, move: null };
  // A mouse gives the same large step each time; a finger pushed again gives a clearly larger one than the roll before it.
  const notch = e.deltaMode !== 0 || (size >= NOTCH_PX && size === s.size);
  const pushed = size > s.low * 1.5 + WHEEL_MIN_PX;
  const fresh = e.t - s.at > ROLL_GAP_MS || (s.spent && (notch || pushed));
  if (e.t < s.deafUntil) return { state: { ...s, at: e.t, size, low: size, spent: true, sum: 0 }, move: null };
  const base = fresh ? { sum: 0, spent: false } : { sum: s.sum, spent: s.spent };
  if (base.spent) return { state: { ...s, at: e.t, size, low: Math.min(s.low, size) }, move: null };
  const sum = Math.sign(base.sum) === -Math.sign(dy) ? dy : base.sum + dy;
  if (Math.abs(sum) < WHEEL_MIN_PX) return { state: { at: e.t, sum, spent: false, deafUntil: s.deafUntil, size, low: size }, move: null };
  return { state: { at: e.t, sum: 0, spent: true, deafUntil: e.t + WHEEL_DEAF_MS, size, low: size }, move: sum > 0 ? 'on' : 'back' };
}
