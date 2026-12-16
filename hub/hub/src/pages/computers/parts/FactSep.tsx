// A separator between the facts on the Your computer card's first line (name, state, server, size, uptime). The web
// sets them apart with the row's gap and their own shapes (a pill, a flag), so it draws nothing here; the terminal
// sibling draws a middle dot, where the same facts are plain words in a row.
import type { ReactNode } from 'react';

export function FactSep(): ReactNode {
  return null;
}
