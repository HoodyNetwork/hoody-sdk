// The one place that draws a sign of the Hub, in every look: its pages, things, kinds of files and actions, all in one hand.
// The drawings are lists of paths (signs/hand/*.ts), a part is "<paint>:<path>", parts are joined by "|". Paint: f<n> filled and s<n>
// drawn as a line in color n of the sign's palette (HandSign.module.css), c the color of the text, w<n> how wide, o<n> how strong, e
// even-odd. A round dot is a line without length and with a round end. Nothing in it has an id, so a sign can stand anywhere, any
// number of times.
import type { CSSProperties } from 'react';
import { big } from './signs/hand/big';
import { line } from './signs/hand/line';
import { small } from './signs/hand/small';
import s from './HandSign.module.css';

interface Part { readonly d: string; readonly className: string; readonly strokeWidth?: string | undefined; readonly opacity?: string | undefined; readonly fillRule?: 'evenodd' | undefined }
const read = new Map<string, readonly Part[]>();

function partsOf(drawing: string): readonly Part[] {
  const known = read.get(drawing);
  if (known) return known;
  const parts = drawing.split('|').map((part): Part => {
    const at = part.indexOf(':'), paint = part.slice(0, at).split(' ');
    const value = (kind: string) => paint.find((p) => p.startsWith(kind))?.slice(1);
    return {
      d: part.slice(at + 1), className: paint.map((p) => (/^[fs]/u.test(p) ? s[p] : undefined)).filter(Boolean).join(' '),
      strokeWidth: value('w') ?? '1', opacity: value('o'), fillRule: paint.includes('e') ? 'evenodd' : undefined,
    };
  });
  read.set(drawing, parts);
  return parts;
}

const own = (set: Readonly<Record<string, string>>, name: string) => (Object.hasOwn(set, name) ? set[name] : undefined);

/** Whether the hand has a sign of this name. */
export const hasSign = (name: string): boolean => own(big, name) !== undefined;
/** Whether the hand has this action (play, copy, a chevron). */
export const hasAction = (name: string): boolean => own(line, name) !== undefined;

/** Below 20 px a sign is drawn with fewer parts, on a grid of 16. */
const SMALL_TO = 18;
function drawingOf(name: string, px: number): { box: 16 | 24; drawing: string } | undefined {
  const few = px <= SMALL_TO ? own(small, name) : undefined;
  if (few !== undefined) return { box: 16, drawing: few };
  const drawing = own(big, name), act = own(line, name);
  return drawing !== undefined ? { box: 24, drawing } : act === undefined ? undefined : { box: 16, drawing: act };
}

const Parts = ({ drawing }: { drawing: string }) => (
  <g className={s.parts} strokeLinecap="round" strokeLinejoin="round">{partsOf(drawing).map((p, i) => <path key={i} {...p} />)}</g>
);

/** The inside of a sign and its grid, for an svg that a component of the kit keeps itself (icons.tsx). `px`: how large it stands there.
 *  Its lines take the color of the text around it. */
export function signInside(name: string, px: number) {
  const drawn = drawingOf(name, px);
  return drawn && { viewBox: `0 0 ${drawn.box} ${drawn.box}`, className: s.inText, body: <Parts drawing={drawn.drawing} /> };
}

/** The inside of an action, in the color of the text. */
export function actionInside(name: string) {
  const drawing = own(line, name);
  return drawing === undefined ? undefined : { viewBox: '0 0 16 16', body: <Parts drawing={drawing} /> };
}

/** The drawings stand on whole pixels at 16 and 24 px: a place a little smaller or larger gets that size, over its edge. */
const sharp = (size: number) => (size >= 14 && size <= SMALL_TO ? 16 : size > SMALL_TO && size < 28 ? 24 : size);

/** The width and height of a sign in a place of `size` px, and how far it stands over the edge (`:where(.sign)` takes it: a place that
 *  gives its sign a gap wins). */
export const placeOf = (size: number) => { const px = sharp(size); return { width: px, height: px, ...(px === size ? {} : { style: { '--hand-over': `${(size - px) / 2}px` } as CSSProperties }) }; };

/** Decorative: the words beside it name the thing. `at`: its place inside another svg. */
export function HandSign({ name, size, className, at }: { name: string; size: number; className?: string | undefined; at?: { x: number; y: number; width: number } | undefined }) {
  const drawn = drawingOf(name, size);
  if (!drawn) return null;
  const place = at ? { ...at, height: at.width } : placeOf(size);
  return (
    <svg className={className ? `${s.sign} ${className}` : s.sign} data-sign={name} viewBox={`0 0 ${drawn.box} ${drawn.box}`} {...place} aria-hidden="true" focusable="false">
      <Parts drawing={drawn.drawing} />
    </svg>
  );
}
