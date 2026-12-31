// useWindow: whether one of the page's windows is open, kept in the address (?win=new-bot), so every window has a link of
// its own and Back closes it.
import { useCallback } from 'react';
import { useSearchParam } from '../nav';

export function useWindow(name: string): [boolean, (open: boolean) => void] {
  const [win, setWin] = useSearchParam('win');
  // A window closes only after its own question about typed words (Drawer, Dialog): the address follows without a second one, which
  // would hold the window open (`guardParams` with 'win'). Back does not come through here and is still asked about.
  const set = useCallback((open: boolean) => (open ? setWin(name) : setWin(undefined, { gone: true })), [name, setWin]);
  return [win === name, set];
}
