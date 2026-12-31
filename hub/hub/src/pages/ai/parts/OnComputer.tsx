// Which computer a window of the AI pages makes something on, and in which folder where that is known (kit PlaceLine).
import type { Target } from '@core';
import { useShellData } from '@kit';
import { PlaceLine } from '../../../kit/path/PlaceLine';

/** `name`: the computer's name where the page has it. Without one, nothing while the computer is not in the list the Hub has read:
 *  never a name made up. */
export function OnComputer({ target, name, path }: { target: Target; name?: string; path?: string }) {
  const c = useShellData().computers.find((x) => x.id === target.container.id);
  const known = name || c?.name;
  return known ? <PlaceLine computer={{ name: known, color: c?.color }} path={path} /> : null;
}
