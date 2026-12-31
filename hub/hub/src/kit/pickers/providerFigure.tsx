// What stands on the scene of a window for connecting one provider: the scene's computer with the maker's mark on its screen. A phone's
// head has no room for the scene; there the same mark stands before the title.
import { useId, type ReactNode } from 'react';
import { Monogram } from '../data/Display';
import { Icon } from '../icons';
import { CLAUDE, GEMINI } from './providerColours';
import { providerLogo } from './providerLogos';
import s from './providerFigure.module.css';

/** The figure for the window's head (`figure`). */
export function providerFigure(id: string, name: string): ReactNode {
  return (
    <span className={s.figure}>
      <svg viewBox="0 0 38 32" width="76" height="64" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
        <path className={s.case} d="M1 0h36v1h1v25h-1v1H1v-1H0V1h1zM15 27h8v3h4v2H11v-2h4z" />
        <path className={s.screen} d="M2 2h34v23H2z" />
      </svg>
      <span className={s.middle}><MakerMark id={id} name={name} /></span>
    </span>
  );
}

/** The mark before the window's title (`titleMark`): seen only where the head draws no figure. */
export function providerTitleMark(id: string, name: string): ReactNode {
  return <span className={s.small} aria-hidden="true"><MakerMark id={id} name={name} /></span>;
}

/** The maker's own mark in its own colours. Claude and Gemini by the product's mark, as the choice in the same window has it. */
function MakerMark({ id, name }: { id: string; name: string }) {
  if (id === 'anthropic') return <span className={s.mark} style={{ color: CLAUDE }}><Icon name="claude" /></span>;
  if (id === 'google') return <span className={s.mark}><Gemini /></span>;
  const logo = providerLogo(id);
  if (!logo) return <Monogram name={name || id} size="md" />;
  return (
    <span className={s.mark} data-padded="">
      <svg viewBox={logo.view} fill="currentColor" aria-hidden="true" focusable="false">
        {logo.paths.map((p, i) => <path key={i} d={p.d} fillRule={p.evenodd ? 'evenodd' : undefined} clipRule={p.evenodd ? 'evenodd' : undefined} fillOpacity={p.opacity} />)}
      </svg>
    </span>
  );
}

function Gemini() {
  const id = `gemini${useId().replace(/\W/g, '')}`;
  return (
    <svg viewBox={GEMINI.view} aria-hidden="true" focusable="false">
      <defs>
        {GEMINI.fades.map((f, i) => (
          <linearGradient key={f.colour} id={`${id}-${i}`} gradientUnits="userSpaceOnUse" x1={f.from[0]} y1={f.from[1]} x2={f.to[0]} y2={f.to[1]}>
            <stop stopColor={f.colour} />
            <stop offset={f.end} stopColor={f.colour} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>
      <path d={GEMINI.d} fill={GEMINI.ground} />
      {GEMINI.fades.map((f, i) => <path key={f.colour} d={GEMINI.d} fill={`url(#${id}-${i})`} />)}
    </svg>
  );
}
