// A computer that heads a group in the menu (Browsers, Notes), with the three dots it has on its row in Computers.
import { ComputerGroup, ComputerSquare, type ComputerGroupProps } from '@kit/data/ComputerGroup';
import { useShellData } from '../context';
import { ComputerHover } from './ComputerHover';
import { useDots } from './useDots';

export function MenuComputer(p: ComputerGroupProps) {
  const listed = useShellData().computers.find((c) => c.id === p.computer.id);
  const dots = useDots(p.computer.id, p.computer.name, <ComputerSquare name={p.computer.name} color={p.computer.color ?? listed?.color} />);
  // Its card, as on its row in Computers: the card says the place, so the name has no tip of its own.
  return <ComputerGroup {...p} dots={dots} tip="" around={(head) => <ComputerHover id={p.computer.id} name={p.computer.name}>{head}</ComputerHover>} />;
}
