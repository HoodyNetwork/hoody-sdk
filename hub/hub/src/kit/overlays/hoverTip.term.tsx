// hoverTip in the terminal: nothing hovers there, so the words stand after the element, quiet. On a sign inside a link or a button (`host`)
// they are left out: they would become part of its name.
import { useRef } from 'react';
import type * as Web from './hoverTip';
import { Text } from '../../term/prim';

export type { HoverTip } from './hoverTip';

/** Terminal useHoverTip — the words as text, where the web shows its tip. */
export const useHoverTip = <E extends HTMLElement>(words: string | undefined, { host = false }: { host?: boolean } = {}): Web.HoverTip<E> => {
  const ref = useRef<E>(null);
  if (!words) return { on: { ref }, tip: null };
  return { on: { ref, 'aria-description': words }, tip: host ? null : <Text colour="muted">{` (${words})`}</Text> };
};
