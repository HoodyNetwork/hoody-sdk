// The strip at the top of the detail side: where it stands on the map, or the kind's sign on plain ground. Decoration only.
import { asCode } from '../format';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { WORLD } from './world';
import s from './Pick.module.css';

/** Longitude and latitude, in whole degrees, of the countries the map can point at. */
const AT: Readonly<Record<string, readonly [number, number]>> = {
  AE: [54, 24], AR: [-60, -34], AT: [15, 48], AU: [148, -32], BE: [4, 51], BG: [25, 43], BR: [-47, -20], CA: [-79, 46], CH: [8, 47], CL: [-71, -33],
  CZ: [15, 50], DE: [10, 51], DK: [10, 56], ES: [-3, 40], FI: [25, 62], FR: [2, 47], GB: [-1, 53], HK: [114, 22], ID: [107, -6], IE: [-8, 53],
  IL: [35, 32], IN: [77, 20], IT: [12, 43], JP: [139, 36], KR: [127, 37], LT: [24, 55], LU: [6, 50], MX: [-100, 21], MY: [102, 3], NL: [5, 52],
  NO: [10, 61], NZ: [174, -40], PL: [20, 52], PT: [-8, 39], RO: [25, 45], SE: [16, 60], SG: [104, 1], TR: [32, 40], TW: [121, 24], UA: [31, 49],
  US: [-90, 39], VN: [106, 14], ZA: [25, -29],
};

/** 120 by 32 cells of the world around the place, and a pin on it. */
function WorldMap({ at: [lon, lat] }: { at: readonly [number, number] }) {
  const x = Math.floor((lon + 180) / 2);
  const y = Math.floor((84 - lat) / 2);
  const left = Math.max(0, Math.min(60, x - 72));
  const top = Math.max(0, Math.min(40, y - 18));
  return (
    <svg className={s.map} width="240" height="64" viewBox={`${left} ${top} 120 32`} aria-hidden="true" shapeRendering="crispEdges">
      <path fill="var(--pk-land)" d={WORLD} />
      <g transform={`translate(${x} ${Math.max(y, top + 12)})`}>
        <path fill="var(--pk-pin-edge)" d="M-3 -11h6v1h1v1h1v5h-1v1h-1v1h-1v1h-1v2h-2v-2h-1v-1h-1v-1h-1v-1h-1v-5h1v-1h1z" />
        <path fill="var(--pk-pin)" d="M-3 -10h6v1h1v5h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-5h1z" />
        <path fill="var(--pk-pin-edge)" d="M-1 -8h2v2h-2z" />
      </g>
    </svg>
  );
}

export function PickScene({ place, sign }: { place?: string | undefined; sign?: PixelSignName | undefined }) {
  const at = AT[String(asCode(place) ?? '').toUpperCase()];
  if (at) return <WorldMap at={at} />;
  return sign ? <span className={s.sceneSign}><PixelSign name={sign} size={32} /></span> : null;
}
