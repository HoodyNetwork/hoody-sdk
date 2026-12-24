// ReasonLine: why the purchase button waits ("Tick the box to agree to the terms first."), said beside it, and the way to
// what it asks for. On a phone that is often above or below the part in view. With `box` a press brings the agreement's
// box into view and puts the focus on it, and never ticks it; with `onPress` it does what the caller says (Add funds).
import type { RefObject } from 'react';
import { setInteractionModality } from 'react-aria/private/interactions/useFocusVisible';
import { TextButton } from '../controls/Link';
import s from './Purchase.module.css';

interface ReasonLineBase {
  /** The sentence ("Tick the box to agree to the terms first."). */
  children: string;
  /** Id of the line, for the button's aria-describedby. */
  id?: string;
}

export type ReasonLineProps = ReasonLineBase & (
  /** The element around the agreement's checkbox. */
  | { box: RefObject<HTMLElement | null>; onPress?: undefined }
  /** What the line leads to. */
  | { onPress: () => void; box?: undefined }
);

/** The footer's line while the purchase waits for something the person can do: a press leads to it. */
export function ReasonLine({ children, id, box, onPress }: ReasonLineProps) {
  const toBox = () => {
    const around = box?.current;
    around?.scrollIntoView?.({ block: 'center' });
    // After a mouse or touch press the box would take the focus without its ring, and nothing would seem to happen.
    setInteractionModality('keyboard');
    around?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.focus({ preventScroll: true });
  };
  return <TextButton literal id={id} className={s.reason} onPress={onPress ?? toBox}>{children}</TextButton>;
}
