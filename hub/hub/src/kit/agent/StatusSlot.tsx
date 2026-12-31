// StatusSlot: the slot of a status row that comes and goes (a working bar, a working row, a "sent" line). With useSteadyPhase it
// is one element per run: it opens when it mounts and closes while `leaving`, so the log or the box beside it glides instead of
// jumping by the row's height. `data-*` attributes go on the slot (tests and specs find it there).
import type { ReactNode } from 'react';
import s from './StatusSlot.module.css';

export interface StatusSlotProps {
  /** The row is leaving: its slot closes (useSteadyPhase's `leaving`). */
  leaving: boolean;
  /** The row takes no room: it lies over the lower edge of what stands above it, and presses go through it. For words only, never with a
   *  control in them. */
  over?: boolean;
  children: ReactNode;
  [data: `data-${string}`]: string | undefined;
}

/** A status row's slot that opens and closes (see the head of this file). */
export function StatusSlot({ leaving, over = false, children, ...data }: StatusSlotProps) {
  return (
    <div className={over ? `${s.slot} ${s.over}` : s.slot} {...data} data-leaving={leaving ? '' : undefined}>
      <div className={s.clip}>{children}</div>
    </div>
  );
}
