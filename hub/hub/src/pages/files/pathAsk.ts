// Which folder's or file's menu is asked for outside the list: the columns, the path line and the left menu only say which one it is
// and where it stands; one PathMenu.tsx beside them draws the menu and its windows.
import { useCallback, useRef, useState } from 'react';
import type { Entry } from './logic';

export interface PathAsk {
  /** A new number for each time it is asked: a menu starts anew. */
  readonly n: number;
  readonly isOpen: boolean;
  /** The element the menu opens at. */
  readonly at: Element;
  readonly path: string;
  /** The item as its folder listed it; without it the folder is read first. */
  readonly entry?: Entry | undefined;
  /** What it is called here ("Home folder"), where that is not its own name. */
  readonly name?: string | undefined;
  /** A place of the computer (its home, its disk, a storage): nothing here moves, renames or deletes one. `manage`: its own page. */
  readonly place?: { readonly manage?: string | undefined } | undefined;
}
export type AskPath = (ask: Omit<PathAsk, 'n' | 'isOpen'>) => void;

/** What a part that names folders gets: `asked` is the path whose menu is open. */
export interface PathMenus { readonly asked: string | undefined; readonly open: AskPath }

export function usePathAsk(): { ask: PathAsk | null; open: AskPath; close: () => void } {
  const [ask, setAsk] = useState<PathAsk | null>(null);
  const n = useRef(0);
  return {
    ask,
    open: useCallback((x) => { n.current += 1; setAsk({ ...x, n: n.current, isOpen: true }); }, []),
    // It stays: what its menu opened is still there.
    close: useCallback(() => setAsk((x) => x && { ...x, isOpen: false }), []),
  };
}
