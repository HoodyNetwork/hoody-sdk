// The waiting pictures of the arrival hero, in ServerArt's frame and projection: a dotted map laid on the floor, small
// servers standing on it, and in the middle the place where this account's server will stand, drawn as a dashed outline
// of ServerArt's stack (the server is not there yet).
// `list`: the place is lit, rings travel out from it across the map, map dots light as a ring passes, and an envelope
// floats above. `invite`: the envelope carries a check seal and nothing is searched yet. `busy`: every server on the map
// has its light on, and a clock stands where the envelope was.
// Every loop is slow and returns to where it began: nothing fills up, counts or finishes, so it shows no progress, no
// place in a queue and no time (the clock's hands never move). The motion is the picture's own (SVG animation elements,
// as the kit's LoadTour), left out under reduced motion and Performance mode: the attributes alone are the still
// picture, complete without the loops. Decorative only: all of the information is in the accompanying text.
import { useId } from 'react';
import { motionOff, usePerf } from '@kit';

export type WaitScene = 'list' | 'busy' | 'invite';

const ink = 'var(--hx-ink)';
const paper = 'var(--hx-card)';
const shade = 'var(--hx-btn-plate)';
const light = 'var(--hx-acc)';
const black = 'var(--hx-acc-ink)';

/** Floor units to the screen: ServerArt's 2:1 projection, with the stack's footprint as the square -46..46. */
const FLOOR = 'matrix(1 .5 -1 .5 210 162)';
const CELL = 9;
const EDGE = 13;
/** The widest a ring gets, in floor units (170 to each side on the screen). */
const REACH = 120;
/** A ring starts at this part of its reach, under the server's place. */
const START = 0.42;
/** The server's place on the floor, a little wider than the stack. */
const PLACE = 'M94 162L210 220L326 162L210 104Z';
/** One round of the search, in seconds: a ring's way from the place to the rim. Three rings share it, a third apart. */
const ROUND = 9;
/** How far into its round each ring is at the start, in seconds; its still size and strength are that moment's. */
const RINGS = [2, 5, 8].map(at => ({ at, scale: START + ((1 - START) * at) / ROUND, opacity: [0.5, 0.32, 0.14][(at - 2) / 3] }));
const EASE = { calcMode: 'spline', keyTimes: '0;.5;1', keySplines: '.4 0 .6 1;.4 0 .6 1', repeatCount: 'indefinite' } as const;

/** On the map and outside the server's place (the square -58..58), which covers the floor under it. */
const onMap = (i: number, j: number) => i * i + j * j <= 170 && (Math.abs(i * CELL) > 60 || Math.abs(j * CELL) > 60);
const isLand = (i: number, j: number) =>
  onMap(i, j) && Math.sin(i * 0.5 + 0.6) * Math.cos(j * 0.45 - 0.4) + 0.6 * Math.sin((i + j) * 0.33 + 1.2) + 0.4 * Math.cos((i - j) * 0.7) > 0.1;

/** The map's dots, as one path of squares in floor units: the land, or the sea around it. */
const dots = (land: boolean) => {
  let d = '';
  for (let j = -EDGE; j <= EDGE; j++)
    for (let i = -EDGE; i <= EDGE; i++) if (onMap(i, j) && isLand(i, j) === land) d += `M${i * CELL - 2} ${j * CELL - 2}h4v4h-4z`;
  return d;
};
const LAND = dots(true);
const SEA = dots(false);

/** The land dots that light as a ring passes: [column, row, ring]. Each is lit once a round, by the ring it names.
 *  All are land, spread over the map away from the place, and none is behind the stack or under a small server. */
const SEEK: readonly (readonly [number, number, number])[] = [
  [-6, 8, 0], [9, -9, 1], [10, 6, 2], [-12, 0, 0], [3, 12, 1], [8, -4, 2], [12, 2, 0], [6, 8, 1], [-2, 9, 2], [-5, 11, 0], [10, -6, 1], [8, -7, 2],
];
/** When a dot's turn begins, in seconds (always before the start, so the round is under way from the first frame):
 *  a moment before its ring gets there. */
const turn = (i: number, j: number, ring: number) => {
  const reached = (((Math.hypot(i, j) * CELL) / REACH - START) / (1 - START)) * ROUND - RINGS[ring]!.at - 0.3;
  return `${(((reached % ROUND) - ROUND) % ROUND).toFixed(2)}s`;
};

/** The small servers, back to front: [x, y, behind the stack, only when every server is in use]. */
const RACKS: readonly (readonly [number, number, boolean, boolean])[] = [
  [84, 116, true, true], [356, 132, true, false], [52, 146, true, false], [336, 196, false, false], [92, 204, false, true],
];

/** A small server standing on the map: one unit of the stack at a fifth of its size. `beat`: in use, its light on
 *  (and, moving, flickering on its own beat). */
function Rack({ x, y, beat, still }: { x: number; y: number; beat?: number; still: boolean }) {
  const on = beat !== undefined;
  return (
    <g transform={`translate(${x} ${y})`} strokeWidth="1.3">
      <path d="M-20 0L0 10L20 0V9L0 19L-20 9Z" fill={paper} />
      <path d="M0 10L20 0V9L0 19Z" fill={shade} />
      <path d="M-20 0L0-10L20 0L0 10Z" fill={paper} />
      <path d="M-17 4l6 3v4l-6-3Z" fill={on ? paper : ink} strokeWidth="1" />
      {on && (
        <path d="M-17 4l6 3v4l-6-3Z" fill={light} stroke={black} strokeWidth="1">
          {!still && <animate attributeName="opacity" values="1;.35;1" dur="2.7s" begin={`${-0.8 * beat}s`} {...EASE} />}
        </path>
      )}
      <path d="M5 11.5v4m4-6v4m4-6v4" strokeWidth="1" />
    </g>
  );
}

export function WaitArt({ scene }: { scene: WaitScene }) {
  const id = useId();
  const still = usePerf().on || motionOff();
  const list = scene === 'list';
  const busy = scene === 'busy';
  const racks = RACKS.filter(([, , , extra]) => busy || !extra).map(([x, y, behind], n) => ({ x, y, behind, beat: busy ? n : undefined }));
  return (
    <svg viewBox="0 0 420 248" width="100%" aria-hidden="true" focusable="false" fill="none" stroke={ink} strokeLinejoin="round" data-wait-art={scene}>
      <defs>
        {/* The map fades toward its rim. A mask reads brightness only, so its white is no colour of the picture. */}
        <radialGradient id={id} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={REACH}>
          <stop offset=".62" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity=".2" />
        </radialGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x={-REACH} y={-REACH} width={2 * REACH} height={2 * REACH}>
          <rect x={-REACH} y={-REACH} width={2 * REACH} height={2 * REACH} fill={`url(#${id})`} stroke="none" />
        </mask>
      </defs>
      <g transform={FLOOR} stroke="none">
        <g mask={`url(#${id}m)`}>
          <path d={SEA} fill={ink} opacity=".08" />
          <path d={LAND} fill={ink} opacity=".4" />
        </g>
        {list && (
          <>
            {/* A search ring leaves the server's place small and clear, crosses the map and fades. */}
            {RINGS.map(({ at, scale, opacity }) => (
              <circle key={at} r={REACH} transform={`scale(${scale.toFixed(2)})`} opacity={opacity} stroke={ink} strokeWidth="1.3" vectorEffect="non-scaling-stroke">
                {!still && (
                  <>
                    <animateTransform attributeName="transform" type="scale" values={`${START};1`} dur={`${ROUND}s`} begin={`${-at}s`} repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0;.55;0" keyTimes="0;.14;1" dur={`${ROUND}s`} begin={`${-at}s`} repeatCount="indefinite" />
                  </>
                )}
              </circle>
            ))}
            {SEEK.map(([i, j, ring], n) => (
              <rect key={n} x={i * CELL - 3} y={j * CELL - 3} width="6" height="6" opacity={[1, 0.55, 0.25][n % 3]} fill={light} stroke={black} strokeWidth="1" vectorEffect="non-scaling-stroke">
                {!still && <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.05;.14;.4;1" dur={`${ROUND}s`} begin={turn(i, j, ring)} repeatCount="indefinite" />}
              </rect>
            ))}
          </>
        )}
      </g>
      <path d="M88 71h16m-8-8v16m219-22h20m-10-10v20m-32 14h10m-5-5v10" strokeWidth="1.5" opacity=".5" />
      {racks.filter(r => r.behind).map(r => <Rack key={r.x} x={r.x} y={r.y} beat={r.beat} still={still} />)}
      <path d={PLACE} fill={paper} stroke="none" />
      {list ? (
        <>
          {/* Lit, and breathing: this place is kept. */}
          <path d={PLACE} fill={light} opacity=".9" stroke="none">
            {!still && <animate attributeName="opacity" values=".9;.45;.9" dur="4.5s" {...EASE} />}
          </path>
          <path d={PLACE} strokeWidth="1.5" />
        </>
      ) : (
        <path d={PLACE} fill={ink} opacity=".07" stroke="none" />
      )}
      {/* The server that is not there yet: the stack's outline, its three units and their faces drawn faintly. */}
      <g strokeWidth="1.6" strokeDasharray="5 4" strokeLinecap="round">
        <path d="M118 97L210 51L302 97V162L210 208L118 162Z" fill={paper} />
        <path d="M118 97L210 143L302 97M210 143V208" />
        <path d="M118 119L210 165L302 119M118 141L210 187L302 141" opacity=".45" />
      </g>
      {[0, 1, 2].map(i => (
        <path key={i} transform={`translate(0 ${-i * 22})`} d="M128 153l6 3v5l-6-3ZM141 162l23 11.5M228 183v7m6-10v7m6-10v7m6-10v7m6-10v7m6-10v7m6-10v7" strokeWidth="1.2" opacity=".4" />
      ))}
      {racks.filter(r => !r.behind).map(r => <Rack key={r.x} x={r.x} y={r.y} beat={r.beat} still={still} />)}
      <g strokeWidth="2">
        <path d="M210 99V84" strokeDasharray="3 4" />
        <path d="M205 99l5-3 5 3-5 3Z" fill={ink} />
        {/* The tile floats a little over the place. */}
        <g stroke={black}>
          {!still && <animateTransform attributeName="transform" type="translate" values="0 2;0 -3;0 2" dur="7.2s" {...EASE} />}
          {busy ? (
            <>
              <circle cx="210" cy="49" r="29" fill={light} />
              <path d="M210 29v20l14 8" strokeWidth="3" />
            </>
          ) : (
            <>
              <path d="M169 27h82v50h-82Z" fill={light} />
              <path d="M169 27l41 29 41-29M169 77l30-28m22 0 30 28" />
            </>
          )}
          {scene === 'invite' && (
            <>
              <path d="M251 50l17 6v11q0 14-17 22-17-8-17-22V56Z" fill={paper} stroke={ink} />
              <path d="M243 68l6 6 11-12" stroke={ink} strokeWidth="2.5" />
            </>
          )}
        </g>
      </g>
    </svg>
  );
}
