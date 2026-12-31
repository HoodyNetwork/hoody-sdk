// Draws its children in another place of the page. A file of its own: the terminal has no such places (Into.term.tsx).
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function Into({ place, children }: { place: HTMLElement; children: ReactNode }) {
  return createPortal(children, place);
}
