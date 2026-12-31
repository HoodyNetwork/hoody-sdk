// The "..." of a computer in the List, where a table draws its own menu: the entries and their order are the one menu's
// (quick/entries.ts), all of them at once.
import type { RowActionEntry } from '@kit';
import { quick } from '@kit/quick/ask';
import { useRealms } from '../../../data';
import { bucket } from '../../../logic';
import { arrange, useComputerEntries } from '../../../quick/entries';
import type { Computer } from '../../../types';
import type { ComputersListProps } from '../../ComputersList';

export type MenuSource = Pick<ComputersListProps, 'caps' | 'ops' | 'currentId' | 'projects' | 'onAction'>;

/** `onAccess` opens who can open the computer; absent where that window has no place. */
export function useComputerMenu(list: MenuSource, onAccess?: (c: Computer) => void) {
  const { entriesOf, defaults } = useComputerEntries({ ...list, realms: useRealms(), onAccess, onSnapshot: (c) => quick.ask('snapshot', [c.id]) });
  const menuOf = (c: Computer): RowActionEntry[] => {
    const { first, rest } = arrange(entriesOf(c), bucket(c.status) === 'running');
    return [...first, '-', ...rest] as RowActionEntry[];
  };
  return { menuOf, defaults };
}
