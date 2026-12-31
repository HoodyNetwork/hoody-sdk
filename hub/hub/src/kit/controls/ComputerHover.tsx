// Stands around a link that opens a computer, where a row or a tile draws the link itself (else kit ComputerLink): at rest on it, or
// with the keyboard's focus, the computer's card says its state, its server and its places. The facts are the ones the shell has
// listed, so it never sends a request; a computer that list does not hold has no card. No menu: the row has its own three dots.
import type { ReactNode } from 'react';
import { useShellData } from '../../shell/context';
import { ThingHover } from '../thing/Thing';
import { useComputerThing } from '../thing/computerThing';

export function ComputerHover({ id, name, within = false, children }: { /** The computer's full id. */ id: string; name: string; /** The words are a part of a link or a button (kit HoverCard). */ within?: boolean; children: ReactNode }) {
  const c = useShellData().computers.find((x) => x.id === id);
  const thing = useComputerThing()(c);
  // The holder stands also while the list has not answered: the link keeps its element and the focus.
  return <ThingHover thing={{ ...(thing ?? { kind: 'computer', name }), onMenu: undefined }} within={within}>{children}</ThingHover>;
}
