import { hostEnv } from '@core';
import { LAMP_SIGN, type FaceState } from './face.pure';
import { useSkin } from '../pro/pro';
import s from './Lamp.module.css';

export type LampState = Exclude<FaceState, 'rest'>;

/** The same signs with smooth lines, for a skin (kit/pro): works is the plain light. */
const PRO_LAMP: Record<LampState, string> = { working: '', needs: 'M4 1.5v3M4 5.5v1.2', failed: 'm2.5 2.5 3 3m0-3-3 3' };

export interface LampProps {
  state: LampState;
  /** 8 in a row and on a 20 px face, 12 on a 32 px face. */
  size?: 8 | 12;
  /** How many: the lamp becomes a small square with the number in it, for the strip. Finished text ("3", "99+"). */
  count?: string | undefined;
  /** Softly rounded in Objects instead of round, for the outline signs of the strip. */
  soft?: boolean | undefined;
  /** The state in words, where no word stands beside it; without it the lamp is hidden from screen readers. */
  label?: string | undefined;
  className?: string | undefined;
}

/** The one sign for a state in the whole Hub: green works, yellow with "!" needs you, red with a cross failed. Rest has no lamp. */
export function Lamp({ state, size = 8, count, soft, label, className }: LampProps) {
  const look = useSkin();
  if (!hostEnv().browserPage) return null;
  const spoken = label ? { role: 'img', 'aria-label': label } as const : { 'aria-hidden': true } as const;
  if (count) return <span className={className ? `${s.count} ${className}` : s.count} data-state={state} data-soft={(soft && look === 'objects') || undefined} {...spoken}>{count}</span>;
  if (look) {
    const p = PRO_LAMP[state];
    return (
      <svg className={className ? `${s.lamp} ${className}` : s.lamp} data-state={state} data-size={size} viewBox="0 0 8 8" focusable="false" {...spoken}>
        <rect className={s.ground} width="8" height="8" rx={look === 'ink' &&state !== 'working' ? 0 : soft && look === 'objects' ? 2.5 : 4} />
        {p && <path d={p} fill="none" stroke="var(--lamp-sign)" strokeWidth="1.3" />}
      </svg>
    );
  }
  return (
    <svg className={className ? `${s.lamp} ${className}` : s.lamp} data-state={state} data-size={size} viewBox="0 0 8 8" shapeRendering="crispEdges" focusable="false" {...spoken}>
      <path className={s.ground} d="M0 0h8v8H0z" />
      <path className={s.sign} d={LAMP_SIGN[state]} />
    </svg>
  );
}
