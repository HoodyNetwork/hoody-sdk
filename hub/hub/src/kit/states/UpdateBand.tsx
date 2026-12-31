// A computer waits for its restart: the yellow "!" with the frame and the ground of "Needs you" (look/Lit), never the orange of a
// danger. One bold line, the reason after it, and the ways at the end. In a terminal it is the warning band with its own "!".
import { hostEnv } from '@core';
import type { ReactNode } from 'react';
import { Lamp } from '../chat/Lamp';
import { cx } from '../controls/Button';
import lit from '../look/Lit.module.css';
import { Band } from './Band';
import s from './UpdateBand.module.css';

/** The full stop that short words still need before a second sentence; none where they end with a sign of their own. */
export const stopOf = (own: string): string => (/[.!?。！？؟…]\s*$/u.test(own) ? '' : /[\u3040-\u30ff\u4e00-\u9fff]/u.test(own) ? '。' : '.');

export interface UpdateBandProps {
  /** What to do, or what waits. */
  title: string;
  /** Why, in one or two short sentences. */
  why?: string | null | undefined;
  actions: ReactNode;
  /** A row in the frame of a terminal's table. */
  flush?: boolean;
  /** What came of a press: said out loud. */
  spoken?: boolean;
}

export function UpdateBand({ title, why, actions, flush = false, spoken = false }: UpdateBandProps) {
  const web = hostEnv().browserPage === true;
  return (
    // It stands there from the page's first answer on and must not interrupt.
    <Band live="off" actions={actions} {...(web ? { className: cx(lit.tone, s.update), lead: <Lamp state="needs" size={12} /> } : { tone: 'warn' as const, flush })}>
      <span role={spoken ? 'status' : undefined}><strong>{title}</strong>{why ? `${stopOf(title)} ${why}` : null}</span>
    </Band>
  );
}
