// TabPress in the terminal: no pointer rests on a tab there, so the button takes the press itself.
import { cloneElement, type ReactElement } from 'react';

export function TabPress({ onPress, children }: { onPress: () => void; children: ReactElement<{ onClick?: () => void }, string> }) {
  return cloneElement(children, { onClick: onPress });
}
