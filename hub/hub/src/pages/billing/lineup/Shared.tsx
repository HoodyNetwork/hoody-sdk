// "12 computers": what a computer is and that all of them share one server, with a small drawing of it.
import { InfoTip } from '@kit';
import type { ReactNode } from 'react';
import s from './lineup.module.css';

/** The computers in the drawn server: x, width and height, each of another size. */
const INSIDE = [[14, 60, 44], [80, 36, 28], [122, 26, 18], [154, 48, 36], [208, 20, 14]] as const;

function OneServer() {
  return (
    <svg className={s.oneServer} viewBox="0 0 248 76" shapeRendering="crispEdges" aria-hidden="true">
      <path className={s.oneCase} d="M4 0h240v4h4v64h-4v4H4v-4H0V4h4z" />
      <path className={s.oneRoom} d="M6 6h236v60H6z" />
      {INSIDE.map(([x, w, h]) => (
        <g key={x}>
          <path className={s.oneScreen} d={`M${x} ${62 - h}h${w}v${h}h-${w}z`} />
          <path className={s.oneGlass} d={`M${x + 3} ${65 - h}h${w - 6}v${h - 9}h-${w - 6}z`} />
        </g>
      ))}
      <path className={s.oneLight} d="M228 68h8v2h-8z" />
    </svg>
  );
}

export function Shared({ text, subject, children }: { text: string; subject: string; children: ReactNode }) {
  return <InfoTip text={text} subject={subject} definition={<><OneServer />{text}</>}>{children}</InfoTip>;
}
