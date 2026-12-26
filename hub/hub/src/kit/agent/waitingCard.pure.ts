// The cards that wait for an answer in the terminal, and whether the keyboard is on one of them. The card (GateCard.term.tsx) says
// so here, and the shell's page keys ask (shell/pageShortcuts.pure.ts). The browser reads the card's own mark instead
// (shell/pageShortcuts.ts).
const cards = new Set<() => boolean>();

/** For a waiting card in the terminal: `has` says whether the keyboard is on it. Returns the removal. */
export function addWaitingCard(has: () => boolean): () => void {
  cards.add(has);
  return () => { cards.delete(has); };
}

/** Whether the keyboard is on a waiting card. */
export const onWaitingCard = (): boolean => [...cards].some((has) => has());
