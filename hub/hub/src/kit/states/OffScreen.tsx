// A computer that is off or on its way, in the place of what a page shows of it: its dark screen with the few words on it.
// One form for every page (shell/ComputerRequired). It stays the same screen from "is off" over "Starting" until the page opens.
import type { ReactNode } from 'react';
import { ShellPicture } from '../drawings/ShellPicture';
import { useInStrictSection } from '../layouts/anatomy/Heading';
import s from './OffScreen.module.css';

export interface OffScreenProps {
  /** "atlas is off", "Starting atlas". */
  title: string;
  /** What stays as it is. */
  kept?: string;
  /** What the page needs it for, or what happens next. */
  why?: ReactNode;
  /** The one thing to do. */
  action?: ReactNode;
  /** It is starting: three dots where the button was. An action then stands under them. */
  waits?: boolean;
}

export function OffScreen({ title, kept, why, action, waits = false }: OffScreenProps) {
  const Title = useInStrictSection() ? 'p' : 'h2';
  return (
    <div className={s.off} data-off-screen={waits ? 'waits' : ''}>
      <div className={s.glass}>
        <div className={s.picture}><ShellPicture kind="off" /></div>
        {/* reason: the words change by themselves while the computer starts, and are said once when they do */}
        <div role="status">
          <Title className={s.title}>{title}</Title>
          {kept && <p className={s.line}>{kept}</p>}
          {why && <p className={s.line}>{why}</p>}
        </div>
        {waits && <div className={s.dots} aria-hidden="true"><i /><i /><i /></div>}
        {action && <div className={s.act}>{action}</div>}
      </div>
    </div>
  );
}
