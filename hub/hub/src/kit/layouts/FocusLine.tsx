// The slim line above a conversation in Focus mode (shell/focusMode.ts hides the rest): who one talks to, its state, what else
// waits for the person, and the way out.
import type { ReactNode } from 'react';
import { Button, IconButton } from '../controls/Button';
import { useIsPhone } from '../overlays/Overlays';
import { Heading, HeadingBelow } from './anatomy/Heading';
import s from './FocusLine.module.css';

export interface FocusLineProps {
  /** The picture of who one talks to. */
  icon?: ReactNode;
  /** Its name. */
  title: string;
  /** Its state. */
  status?: ReactNode;
  /** Another one that waits for the person, in words. */
  waitingLabel?: string;
  /** The same for a phone: a name, or how many. */
  waitingName?: string;
  /** Goes to the one that waits. */
  onWaiting?: () => void;
  /** The way back to the one the person came from by such a press, in words. */
  backLabel?: string;
  /** Its name alone. */
  backName?: string;
  /** Goes back. */
  onBack?: () => void;
  /** The words of the way out. */
  leaveLabel: string;
  /** Leaves Focus mode. */
  onLeave: () => void;
}

/** The slim line above a conversation in Focus mode. */
export function FocusLine({ icon, title, status, waitingLabel, waitingName, onWaiting, backLabel, backName, onBack, leaveLabel, onLeave }: FocusLineProps) {
  const phone = useIsPhone();
  const back = backLabel !== undefined && onBack !== undefined;
  const waiting = waitingLabel !== undefined && onWaiting !== undefined;
  return (
    <header className={s.line} data-focus-line="">
      {back && (phone
        ? <IconButton size="sm" icon="chevron-left" label={backLabel} onPress={onBack} />
        : <Button literal size="sm" variant="ghost" icon="chevron-left" aria-label={backLabel} onPress={onBack}>{backName}</Button>)}
      {icon}
      <div className={s.title} data-hub-title="" tabIndex={-1}><HeadingBelow level={1}><Heading>{title}</Heading></HeadingBelow></div>
      {status && !(phone && back && waiting) && <span className={s.status}>{status}</span>}
      <span className={s.end}>
        {waiting && (
          <Button literal className={s.waiting} size="sm" variant="ghost" icon="warn" aria-label={waitingLabel} onPress={onWaiting}>
            <span className={s.words}>{phone ? waitingName : waitingLabel}</span>
          </Button>
        )}
        {phone
          ? <IconButton size="sm" variant="secondary" icon="minimize" label={leaveLabel} onPress={onLeave} />
          : <Button literal size="sm" variant="secondary" chip={false} shortcut="Esc" onPress={onLeave}>{leaveLabel}</Button>}
      </span>
    </header>
  );
}
