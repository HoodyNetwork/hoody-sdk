// A part of the opened computer's Overview: an area of the shared look in the browser, today's section in the terminal.
import { hostEnv } from '@core';
import { AnatomySection, type SectionState } from '@kit';
import { Area } from '@kit/look';
import type { ReactNode } from 'react';
import s from './wall.module.css';

const READY: SectionState = { kind: 'ready' };

export function Part({ id, title, note, action, flush, children }: {
  id: string;
  title: string;
  note?: string | undefined;
  /** One quiet action at the right of the head. */
  action?: ReactNode;
  /** The terminal's section runs its rows to the edges. */
  flush?: boolean;
  children: ReactNode;
}) {
  if (hostEnv().browserPage === true) return <Area id={id} title={title} note={note} action={action} className={s.part ?? ''}>{children}</Area>;
  return <AnatomySection headingStyle="group" id={id} title={title} state={READY} {...(note ? { description: note } : {})} {...(flush ? { flush } : {})}>{children}</AnatomySection>;
}
