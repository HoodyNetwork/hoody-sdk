// The Find a domain art: a name of your own, as a small isometric scene in the family of ServerArt and WaitArt (the
// same 2:1 projection, line weights, dotted floor and accent). On a lit plot the Hoody logo stands as a solid block on
// a base that reads "your-name"; the ending is an accent block (a keycap) set against the base, and more endings wait
// on the floor as small blocks. Decorative only (aria-hidden): the lettering is part of the drawing, not copy, and
// nothing here is live or interactive. All ink follows the Hub theme, but for the logo, which keeps its own white and
// black; the accent is the only colour.
// The motion is the picture's own (SVG animation elements, as WaitArt's): the ending on the accent block rolls on to
// the next and round again, and the lit floor dots breathe. It is left out under reduced motion and Performance mode:
// the attributes alone are the still picture, which reads ".com".
import { useId } from 'react';
import { motionOff, usePerf } from '@kit';
import s from './Domains.module.css';

const ink = 'var(--hx-ink)';
const paper = 'var(--hx-card)';
const shade = 'var(--hx-btn-plate)';
const light = 'var(--hx-acc)';
const black = 'var(--hx-acc-ink)';
/** The Hoody logo keeps its own two colours in both themes: a white square (the token an email's page uses) and black bars. */
const white = 'var(--hx-paper)';

/** The Hoody logo as the brand mark draws it: a 26 by 26 square holding these five bars. */
const MARK = 26;
const MARK_BARS = 'M4.0625 4.0625h3.25v9.75h-3.25zM4.0625 17.0625h3.25v4.875h-3.25zM18.6875 4.0625h3.25v9.75h-3.25zM7.3125 13.8125h11.375v3.25H7.3125zM18.6875 17.0625h3.25v4.875h-3.25z';

/** Floor units to the screen, the family's 2:1 projection: x runs down and right, y down and left, z up. */
const OX = 158;
const OY = 144;
const FLOOR = `matrix(1 .5 -1 .5 ${OX} ${OY})`;
const at = (x: number, y: number, z = 0) => `${OX + x - y} ${OY + (x + y) / 2 - z}`;
const quad = (...corners: string[]) => `M${corners.join('L')}Z`;
/** A box's face toward the reader's left (the one that carries lettering) as a drawing plane: units run along the
 *  face and down it from the corner given, `k` to a floor unit. A square drawn there stands a little taller than wide. */
const RISE = 1.12;
const face = (x: number, y: number, z: number, k = 1) => `matrix(${k} ${k / 2} 0 ${+(k * RISE).toFixed(3)} ${at(x, y, z)})`;

interface Box { x0: number; y0: number; x1: number; y1: number; h: number; z?: number }

/** A box from (x0, y0) to (x1, y1), `h` tall, standing at height `z`: its top, far side and lettered face. */
function Block({ x0, y0, x1, y1, h, z = 0, fill = paper, side = shade, stroke }: Box & { fill?: string; side?: string; stroke?: string }) {
  const t = z + h;
  return (
    <g stroke={stroke}>
      <path d={quad(at(x0, y0, t), at(x1, y0, t), at(x1, y1, t), at(x0, y1, t))} fill={fill} />
      <path d={quad(at(x1, y1, t), at(x1, y0, t), at(x1, y0, z), at(x1, y1, z))} fill={side} />
      <path d={quad(at(x0, y1, t), at(x1, y1, t), at(x1, y1, z), at(x0, y1, z))} fill={fill} />
    </g>
  );
}

/** The drawing's lettering: the Hub's heading face, sized in the plane's units. */
const type = { fontFamily: 'var(--font-head)', fontWeight: 600, stroke: 'none' } as const;

const NAME = 'your-name';
/** The endings the accent block rolls through, the first being the still frame's (repeated last, so the roll comes round). */
const ENDINGS = ['.com', '.dev', '.ai', '.com'];
/** How far apart the endings sit on the roll, in the plane's units. */
const STEP = 24;
/** One round of the roll, in seconds: each ending rests, then gives way to the next (three rests, three steps). */
const ROUND = 9;
const EASE = '.4 0 .6 1';
const REST = '0 0 1 1';
const ROLL = {
  values: [0, 0, 1, 1, 2, 2, 3].map(n => `0 ${-n * STEP}`).join(';'),
  keyTimes: '0;.29;.3333;.6233;.6666;.9566;1',
  keySplines: [REST, EASE, REST, EASE, REST, EASE].join(';'),
};

/** The plot, on the floor's own grid (9 to a dot). */
const PLOT: Box = { x0: -81, y0: -36, x1: 72, y1: 36, h: 3, z: -3 };
/** The base that carries the name, the accent block closing it, and the logo block standing on the base. */
const BASE: Box = { x0: -66, y0: -19, x1: 18, y1: 19, h: 24 };
const KEY: Box = { x0: 21, y0: -21, x1: 59, y1: 22, h: 27 };
const LOGO: Box = { x0: -53, y0: -12, x1: 5, y1: 12, h: 58 * RISE, z: BASE.h };
/** The endings waiting on the floor: [text, x, y]. */
const WAITING = [['.org', 40, -66], ['.net', -136, -26], ['.app', -40, 68]] as const;
/** Floor dots lit in the accent: [column, row, strength]. */
const LIT = [[3, 7, 1], [9, -2, 0.5], [-1, -9, 0.3]] as const;

export function Orbit() {
  const id = useId();
  const still = usePerf().on || motionOff();
  return (
    <svg className={s.orbit} viewBox="0 0 320 228" aria-hidden="true" focusable="false" direction="ltr" fill="none" stroke={ink} strokeLinejoin="round">
      <defs>
        <pattern id={`${id}d`} width="9" height="9" patternUnits="userSpaceOnUse">
          <path d="M2.5 2.5h4v4h-4z" fill={ink} stroke="none" />
        </pattern>
        {/* The floor fades toward its rim. A mask reads brightness only, so its white is no colour of the picture. */}
        <radialGradient id={`${id}f`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="108">
          <stop offset=".6" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="-108" y="-108" width="216" height="216">
          <circle r="108" fill={`url(#${id}f)`} stroke="none" />
        </mask>
        {/* The accent's far sides fall off to its edge tone, as the Billing rack's lid does. */}
        <linearGradient id={`${id}s`} x2="0" y2="1">
          <stop stopColor={light} />
          <stop offset="1" stopColor="var(--hx-acc-edge)" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path d={`M0 0h${KEY.x1 - KEY.x0}v${KEY.h / RISE}H0z`} />
        </clipPath>
      </defs>
      <g transform={FLOOR}>
        <g mask={`url(#${id}m)`}>
          <circle r="108" fill={`url(#${id}d)`} opacity=".34" stroke="none" />
        </g>
        <circle r="99" opacity=".22" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
        {LIT.map(([i, j, opacity], n) => (
          <rect key={n} x={i * 9 + 1.5} y={j * 9 + 1.5} width="6" height="6" opacity={opacity} fill={light} stroke={black} strokeWidth="1" vectorEffect="non-scaling-stroke">
            {!still && <animate attributeName="opacity" values={`${opacity};.12;${opacity}`} keyTimes="0;.5;1" calcMode="spline" keySplines={`${EASE};${EASE}`} dur={`${ROUND}s`} begin={`${-3 * n}s`} repeatCount="indefinite" />}
          </rect>
        ))}
      </g>
      <path d="M34 26h14m-7-7v14m229 16h16m-8-8v16m-36-34h10m-5-5v10" strokeWidth="1.5" opacity=".5" />

      {WAITING.map(([text, x, y]) => (
        <g key={text} strokeWidth="1.2">
          <Block x0={x} y0={y} x1={x + 34} y1={y + 12} h={17} />
          <text {...type} transform={face(x, y + 12, 17)} fontSize="10.5" fill={ink} textAnchor="middle" x="17" y="11">{text}</text>
        </g>
      ))}

      {/* the plot: this place is yours */}
      <g strokeWidth="1.4">
        <Block {...PLOT} fill={light} side={`url(#${id}s)`} stroke={black} />
        <path d={quad(at(BASE.x0, BASE.y1 + 7), at(KEY.x1 + 7, BASE.y1 + 7), at(KEY.x1 + 7, BASE.y0 + 4), at(KEY.x1, KEY.y0), at(BASE.x0, BASE.y1))} fill={black} opacity=".14" stroke="none" />
      </g>

      <g strokeWidth="1.5">
        {/* the base, lettered with the name */}
        <Block {...BASE} />
        <text {...type} transform={face(BASE.x0, BASE.y1, BASE.h)} fontSize="13" fill={ink} x="8" y="15">{NAME}</text>

        {/* the Hoody logo, standing on the name as a block */}
        <Block {...LOGO} fill={white} side={white} stroke={black} />
        {/* its face is the logo's square, to scale; the bars are the source's own, laid on that plane */}
        <path d={MARK_BARS} transform={face(LOGO.x0, LOGO.y1, BASE.h + LOGO.h, (LOGO.x1 - LOGO.x0) / MARK)} fill={black} stroke="none" />

        {/* the ending: an accent block, its lettering rolling on */}
        <Block {...KEY} fill={light} side={`url(#${id}s)`} stroke={black} />
        <path d={quad(at(KEY.x0 + 6, KEY.y0 + 6, KEY.h), at(KEY.x1 - 6, KEY.y0 + 6, KEY.h), at(KEY.x1 - 6, KEY.y1 - 6, KEY.h), at(KEY.x0 + 6, KEY.y1 - 6, KEY.h))} stroke={black} strokeWidth="1.1" />
        <g transform={face(KEY.x0, KEY.y1, KEY.h)} clipPath={`url(#${id}c)`}>
          <g>
            {!still && <animateTransform attributeName="transform" type="translate" {...ROLL} calcMode="spline" dur={`${ROUND}s`} repeatCount="indefinite" />}
            {ENDINGS.map((ending, i) => <text key={i} {...type} fontSize="13" fill={black} textAnchor="middle" x={(KEY.x1 - KEY.x0) / 2} y={16.5 + i * STEP}>{ending}</text>)}
          </g>
        </g>
      </g>
    </svg>
  );
}
