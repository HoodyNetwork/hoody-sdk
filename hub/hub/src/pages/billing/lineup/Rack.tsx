// A machine for rent as an object: the Bare metal card's rack with as many drives in it as the machine has, and its maker's mark.
import { Machine } from './Machine';
import s from './rent.module.css';

/** The bay's places: 4, then 6, then 8. More drives than that fill all of them. */
const placesFor = (drives: number): number => (drives <= 4 ? 4 : drives <= 6 ? 6 : 8);

export function Rack({ drives }: { drives: number }) {
  const places = placesFor(drives);
  const rows = places / 2;
  const h = 26 / rows;
  return (
    <Machine kind="bare" bay={(
      <svg className={s.bay} viewBox="0 0 56 26">
        {Array.from({ length: places }, (_, i) => {
          const x = (i % 2) * 28 + 0.8;
          const y = Math.floor(i / 2) * h + 0.7;
          const full = i < drives;
          return (
            <g key={i} data-full={full ? '' : undefined}>
              <rect x={x} y={y} width={26.4} height={h - 1.4} rx={0.8} />
              {full && <><rect data-grip="" x={x + 2} y={y + h / 2 - 1.5} width={15} height={1.6} /><rect data-light="" x={x + 21} y={y + h / 2 - 1.7} width={3} height={2} /></>}
            </g>
          );
        })}
      </svg>
    )} />
  );
}

/** The makers' own marks (simple-icons, CC0), with the box each one fills. */
const MAKERS = {
  AMD: { box: '0 9.1 24 5.8', d: 'M18.324 9.137l1.559 1.56h2.556v2.557L24 14.814V9.137zM2 9.52l-2 4.96h1.309l.37-.982H3.9l.408.982h1.338L3.432 9.52zm4.209 0v4.955h1.238v-3.092l1.338 1.562h.188l1.338-1.556v3.091h1.238V9.52H10.47l-1.592 1.845L7.287 9.52zm6.283 0v4.96h2.057c1.979 0 2.88-1.046 2.88-2.472 0-1.36-.937-2.488-2.747-2.488zm1.237.91h.792c1.17 0 1.63.711 1.63 1.57 0 .728-.372 1.572-1.616 1.572h-.806zm-10.985.273l.791 1.932H2.008zm17.137.307l-1.604 1.603v2.25h2.246l1.604-1.607h-2.246z' },
  Intel: { box: '0 7.3 24 9.4', d: 'M20.42 7.345v9.18h1.651v-9.18zM0 7.475v1.737h1.737V7.474zm9.78.352v6.053c0 .513.044.945.13 1.292.087.34.235.618.44.828.203.21.475.359.803.451.334.093.754.136 1.255.136h.216v-1.533c-.24 0-.445-.012-.593-.037a.672.672 0 0 1-.39-.173.693.693 0 0 1-.173-.377 4.002 4.002 0 0 1-.037-.606v-2.182h1.193v-1.416h-1.193V7.827zm-3.505 2.312c-.396 0-.76.08-1.082.241-.327.161-.6.384-.822.668l-.087.117v-.902H2.658v6.256h1.639v-3.214c.018-.588.16-1.02.433-1.299.29-.297.642-.445 1.044-.445.476 0 .841.149 1.082.433.235.284.359.686.359 1.2v3.324h1.663V12.97c.006-.89-.229-1.595-.686-2.09-.458-.495-1.1-.742-1.917-.742zm10.065.006a3.252 3.252 0 0 0-2.306.946c-.29.29-.525.637-.692 1.033a3.145 3.145 0 0 0-.254 1.273c0 .452.08.878.241 1.274.161.395.39.742.674 1.032.284.29.637.526 1.045.693.408.173.86.26 1.342.26 1.397 0 2.262-.637 2.782-1.23l-1.187-.904c-.248.297-.841.699-1.583.699-.464 0-.847-.105-1.138-.321a1.588 1.588 0 0 1-.593-.872l-.019-.056h4.915v-.587c0-.451-.08-.872-.235-1.267a3.393 3.393 0 0 0-.661-1.033 3.013 3.013 0 0 0-1.02-.692 3.345 3.345 0 0 0-1.311-.248zm-16.297.118v6.256h1.651v-6.256zm16.278 1.286c1.132 0 1.664.797 1.664 1.255l-3.32.006c0-.458.525-1.255 1.656-1.261zm7.073 3.814a.606.606 0 0 0-.606.606.606.606 0 0 0 .606.606.606.606 0 0 0 .606-.606.606.606 0 0 0-.606-.606z' },
} as const;

/** The mark stands for the maker's name where there is one; any other processor keeps its whole name. */
export function splitMaker(cpu: string): { maker: keyof typeof MAKERS | null; model: string } {
  const maker = (Object.keys(MAKERS) as (keyof typeof MAKERS)[]).find((k) => cpu.toLowerCase().startsWith(`${k.toLowerCase()} `)) ?? null;
  return { maker, model: maker ? cpu.slice(maker.length + 1).trim() : cpu };
}

export function MakerMark({ maker }: { maker: keyof typeof MAKERS }) {
  return <svg className={s.maker} data-maker={maker} viewBox={MAKERS[maker].box} aria-hidden="true"><path d={MAKERS[maker].d} /></svg>;
}
