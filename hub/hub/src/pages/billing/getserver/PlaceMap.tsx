// Where the server will stand, on the dropdowns' own land: a pin on the chosen country, small dots on the others that have
// room. Decoration only: the words beside it name the place. A country without a point here simply has no mark.
import { WORLD } from '../../../kit/pick/world';
import s from './getserver.module.css';

/** Longitude and latitude, in whole degrees. */
const AT: Readonly<Record<string, readonly [number, number]>> = {
  AE: [54, 24], AT: [15, 48], AU: [148, -32], BE: [4, 51], BR: [-47, -20], CA: [-79, 46], CH: [8, 47], CZ: [15, 50], DE: [10, 51], DK: [10, 56],
  ES: [-3, 40], FI: [25, 62], FR: [2, 47], GB: [-1, 53], HK: [114, 22], ID: [107, -6], IE: [-8, 53], IN: [77, 20], IT: [12, 43], JP: [139, 36],
  KR: [127, 37], LT: [24, 55], LU: [6, 50], MY: [102, 3], NL: [5, 52], NO: [10, 61], NZ: [174, -40], PL: [20, 52], PT: [-8, 39], RO: [25, 45],
  SE: [16, 60], SG: [104, 1], TR: [32, 40], TW: [121, 24], UA: [31, 49], US: [-77, 39], VN: [106, 14], ZA: [25, -29],
};
const cell = (country: string): readonly [number, number] | null => {
  const at = Object.hasOwn(AT, country.toUpperCase()) ? AT[country.toUpperCase()] : undefined;
  return at ? [Math.floor((at[0] + 180) / 2), Math.floor((84 - at[1]) / 2)] : null;
};

const WIDE = 90;
const HIGH = 60;

export function PlaceMap({ country, others }: { country: string | null; others: readonly string[] }) {
  const pin = country ? cell(country) : null;
  const dots = [...new Set(others)].filter((c) => c !== country).flatMap((c) => { const at = cell(c); return at ? [at] : []; });
  // No place yet: every place with room stays in the frame, whatever its shape ("meet"); the land goes on around them.
  const xs = dots.map(([x]) => x);
  const ys = dots.map(([, y]) => y);
  const wide = pin ? WIDE : dots.length ? Math.max(100, Math.max(...xs) - Math.min(...xs) + 24) : 180;
  const high = pin ? HIGH : dots.length ? Math.max(40, Math.max(...ys) - Math.min(...ys) + 12) : 72;
  const middle = dots.length ? (Math.max(...xs) + Math.min(...xs)) / 2 : 90;
  const left = pin ? Math.max(0, Math.min(180 - wide, pin[0] - Math.round(wide / 2))) : Math.max(0, Math.min(180 - wide, Math.round(middle - wide / 2)));
  // The pin's middle stands in the frame's middle, whatever the frame cuts off above and below.
  const top = pin ? pin[1] - Math.round(high / 2) - 4 : dots.length ? Math.round((Math.max(...ys) + Math.min(...ys) - high) / 2) : 0;
  const big = pin ? 1 : wide > 140 ? 3 : 2;
  return (
    <svg className={s.map} viewBox={`${left} ${top} ${wide} ${high}`} preserveAspectRatio={pin ? 'xMidYMid slice' : 'xMidYMid meet'} aria-hidden="true" shapeRendering="crispEdges">
      <path className={s.land} d={WORLD} />
      {dots.map(([x, y]) => <path key={`${x}.${y}`} className={s.dot} d={`M${x} ${y}h${big}v${big}h-${big}z`} />)}
      {pin && (
        <g transform={`translate(${pin[0]} ${pin[1]})`}>
          <path className={s.pinEdge} d="M-3 -9h6v1h1v1h1v4h-1v1h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-1h-1v-1h-1v-4h1v-1h1z" />
          <path className={s.pin} d="M-3 -8h6v1h1v4h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-1h-1v-4h1z" />
          <path className={s.pinEdge} d="M-1 -6h2v2h-2z" />
        </g>
      )}
    </svg>
  );
}
