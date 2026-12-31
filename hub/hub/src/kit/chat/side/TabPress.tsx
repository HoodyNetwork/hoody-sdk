// The press of a plain button that stands in a Tooltip: a plain button never tells the tooltip that the pointer is on it, and here the
// press by mouse, finger, Enter and Space is all `onPress`. The terminal's half is TabPress.term.tsx.
import type { ReactElement } from 'react';
import { Pressable } from 'react-aria-components';

export function TabPress({ onPress, children }: { onPress: () => void; children: ReactElement<{ onClick?: () => void }, string> }) {
  return <Pressable onPress={onPress}>{children}</Pressable>;
}
