// Opens the search. The frame with its field stands within the press (bar/find/FindFrame.tsx); the window with all its rows is drawn
// behind it and takes its place. A part of its own, so that opening it draws nothing of the shell again.
import { memo, startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useWindow } from '@kit/overlays/useWindow';
import type { PageManifest } from '@kit/page';
import { useStrings } from '@kit/strings';
import { dropFind, FindFrame, findHeld, FindReady, raiseFind } from './bar/find/FindFrame';
import bar from './bar/strings.en.json';
import { findWanted, loadPalette, onFindWanted } from './findWarm';
import { openCommandPalette, setPaletteOpener } from './shortcutsOpen';
import { useOnContextSwitch } from './switch';
import { forgetTyped } from './typedAhead';
import { usePanel } from './usePanel';

let closeOpen: (() => boolean) | null = null;
/** Ctrl/⌘K: opens the search, or closes it. */
export function toggleFind(): void {
  if (!closeOpen?.()) openCommandPalette();
}

export interface FindHostProps {
  pages: readonly PageManifest[];
  /** The menu is the Hub's own, which offers All tools. */
  catalogue: boolean;
  themed: boolean;
  toChat: (to: string) => string;
}

export const FindHost = memo(function FindHost({ pages, catalogue, themed, toChat }: FindHostProps) {
  // A shortcut can open above another window. Keep that window's address and guarded state intact.
  const [here, setHere] = useState(false);
  const [link, setLink] = useWindow('search');
  const [toolsWindow, setToolsWindow] = useWindow('all-tools');
  const tools = toolsWindow && catalogue;
  const open = here || link || tools;
  const change = tools ? setToolsWindow : link ? setLink : setHere;
  const Palette = usePanel(open, change, loadPalette, useStrings(bar)('field.search'), useSyncExternalStore(onFindWanted, findWanted));
  const close = useRef<() => boolean>(() => false);
  close.current = () => {
    const framed = dropFind();
    // Behind the frame the window may be on its way already, with `open` still false here.
    if (framed) setHere(false);
    if (open) change(false);
    return framed || open;
  };
  useEffect(() => {
    const mine = () => close.current();
    closeOpen = mine;
    return () => { if (closeOpen === mine) closeOpen = null; };
  }, []);
  const openNow = useCallback(() => {
    if (findHeld()) return;
    raiseFind(() => setHere(false));
    const mine = findHeld();
    if (!mine) return setHere(true);
    // The rows are made at once, in pieces that let the browser show the frame between them. Closed meanwhile: nothing opens.
    setTimeout(() => { if (findHeld() === mine) startTransition(() => setHere(true)); });
  }, []);
  useEffect(() => setPaletteOpener(openNow), [openNow]);
  // An account or realm switch: nothing of the old context stays in the search.
  useOnContextSwitch(() => {
    close.current();
    forgetTyped();
  });
  return <>
    <FindFrame />
    {Palette && <FindReady isOpen={open}>{(ready) => <Palette pages={pages} isOpen={ready && open} tools={tools} onOpenChange={change} themed={themed} toChat={toChat} />}</FindReady>}
  </>;
});
