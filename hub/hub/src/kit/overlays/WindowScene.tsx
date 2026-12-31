import type { CSSProperties, ReactNode } from 'react';
import { PixelSign } from '../PixelSign';
import { HandSign } from '../pro/HandSign';
import { useSkin } from '../pro/pro';
import { feet } from '../pro/signs/hand/feet';
import { handOf } from '../pro/signs/names';
import { windowAreas, type WindowSceneName } from './windowAreas';
import s from './WindowScene.module.css';

/** What stands in the window's picture: three machines, or the one thing the window is about before two of them. */
const MACHINES: ReadonlySet<WindowSceneName> = new Set(['general', 'computers', 'computer', 'server', 'market', 'onboarding', 'home', 'demo']);

/** The ground line of the drawing, in squares of 2 px. */
const GROUND = 31;

type Thing = (typeof windowAreas)[WindowSceneName][2];

/** The empty px under the sign at 64 px, measured on the drawing: it is let down by them, so it stands on the ground line. */
const feetOf = (thing: Thing) => feet[handOf(thing)] ?? 0;

/** One machine on the ground line. The lamp of each shelf is lit. */
function Machine({ x, high }: { x: number; high: number }) {
  const y = GROUND - high;
  const shelves = Array.from({ length: Math.floor((high - 5) / 4) }, (_, i) => y + 4 + i * 4);
  return (
    <>
      <path className={s.case} d={`M${x} ${y}h14v${high - 1}h-1v1h-3v-1h-6v1h-3v-1h-1z`} />
      <path className={s.front} d={`M${x + 1} ${y + 1}h12v${high - 3}h-12z`} />
      <path className={s.light} d={`M${x + 1} ${y + 1}h12v1h-11v${high - 4}h-1z${shelves.map((r) => `M${x + 7} ${r}h4v1h-4z`).join('')}`} />
      <path className={s.case} d={shelves.map((r) => `M${x + 3} ${r}h2v1h-2z`).join('')} />
      <path className={s.lamp} d={shelves.map((r) => `M${x + 3} ${r}h1v1h-1z`).join('')} />
    </>
  );
}

/** Home's planet in ink behind the title, and one still thing before it. The line under the head is the ground.
 *  `figure`: this stands there alone, in place of the machines and the sign. A skin draws the thing with its own signs
 *  (kit/pro) instead of the pixel machines. */
export default function WindowScene({ name, figure }: { name: WindowSceneName; figure?: ReactNode }) {
  const machines = MACHINES.has(name);
  const skin = useSkin();
  if (figure) return <><span className={s.planet} data-window-land="" /><span className={s.figure} data-window-figure="">{figure}</span></>;
  if (skin) {
    const thing: Thing = machines ? 'computer' : windowAreas[name][2];
    return (
      <>
        <span className={s.planet} data-window-land="" />
        <span className={s.own} data-window-thing="own" style={{ '--feet': `${feetOf(thing)}px` } as CSSProperties}>
          <PixelSign name={thing} size={64} />
          {name === 'delete' && <svg className={s.ownCross} viewBox="0 0 24 24" width={24} height={24}><circle cx="12" cy="12" r="11" /><path d="m8 8 8 8m0-8-8 8" /></svg>}
        </span>
      </>
    );
  }
  return (
    <>
      <span className={s.planet} data-window-land="" />
      <svg aria-hidden="true" focusable="false" className={s.thing} data-window-thing="" viewBox={machines ? '-1 0 48 32' : '-1 0 54 32'} shapeRendering="crispEdges">
        <Machine x={0} high={19} />
        <Machine x={16} high={27} />
        {machines
          ? <Machine x={32} high={21} />
          : <>
              <g className={s.sign}><HandSign name={handOf(windowAreas[name][2])} size={40} at={{ x: 32, y: 11, width: 20 }} /></g>
              {name === 'delete' && <path className={s.cross} d="M34 13h3v3h2v2h4v-2h2v-3h3v3h-2v2h-2v5h2v2h2v3h-3v-2h-2v-3h-4v3h-2v2h-3v-3h2v-2h2v-5h-2v-2h-2z" />}
            </>}
      </svg>
    </>
  );
}
