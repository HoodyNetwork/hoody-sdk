// A press that looks like the words it stands on: the name of a row, a line of a list, one stop of a way. No button face, no size of its
// own; the caller's class gives the look. PressWords.term.tsx is the terminal's. For a button that looks like one: Button, TextButton.
import { Button as AriaButton } from 'react-aria-components';
import type { ReactNode } from 'react';

export interface PressWordsProps {
  className?: string | undefined;
  /** The whole name, when the words alone do not say what the press does ("linear, Edit"). */
  label?: string | undefined;
  /** It chooses one of several: whether it is the chosen one, and the id of what it opens. */
  'aria-pressed'?: boolean | undefined;
  'aria-controls'?: string | undefined;
  /** Marks for the caller's own styles. */
  [mark: `data-${string}`]: string | undefined;
  onPress: () => void;
  children: ReactNode;
}

export function PressWords({ className, label, onPress, children, ...rest }: PressWordsProps) {
  return <AriaButton {...rest} className={className ?? ''} {...(label ? { 'aria-label': label } : {})} onPress={() => onPress()}>{children}</AriaButton>;
}
