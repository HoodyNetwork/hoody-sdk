// The computer's sign beside its name in every list grouped by computer (ComputerGroup, the table's group line). A file of its
// own, so the table loads nothing else with it.
import { ComputerSign } from './ComputerSign';

/** The computer's sign in its own colour. Decorative: the name stands beside it. */
export function ComputerSquare({ color, off }: { name: string; color?: string | undefined; off?: boolean }) {
  return <ComputerSign color={color} off={off} />;
}
