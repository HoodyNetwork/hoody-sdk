// The Customize drawer's list of cards where the drawer holds nothing else (a terminal: parts/CardsList.term.tsx draws
// it). A browser page draws the list inside its "Cards on Home" section (parts/Customize.tsx), so this draws nothing.
import type { ReactElement } from 'react';

export interface CardsListProps {
  all: readonly { key: string; title: string }[];
  hiddenKeys: ReadonlySet<string>;
  onToggle: (key: string, show: boolean) => void;
  onMove: (key: string, delta: -1 | 1) => void;
  onMoveTo: (key: string, to: number) => void;
}

/** Typed as a component that may draw, as its terminal sibling (CardsList.term.tsx) does. */
export function CardsList(_props: CardsListProps): ReactElement | null {
  return null;
}
