// The terminal's side of hold.tsx: a key acts on the row that has the focus, wherever that row stands, so there is nothing to hold.
import type { ReactElement, ReactNode } from 'react';

export const CALM_MS = 4000;

const NOTHING = { still: false, pressed: false, on: {} };
export function useHold() {
  return NOTHING;
}

export function useAsPressed(picture: ReactElement, _pressed: boolean): ReactElement {
  return picture;
}

export function Steady({ children }: { table?: boolean; children: ReactNode }) {
  return <>{children}</>;
}
