// The Hub works on the computer of what is open: opening a computer's own page, or a note, a Bot, a chat, a script, a browser or a program of another computer, makes that one
// the chosen computer, so the path at the top, the AI panel and "New" all mean the same one. Once for each thing opened: a computer the person
// picks afterwards stays.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useRouter } from '@tanstack/react-router';
import { computerHandle, computerSel } from '@core';
import { useLocationEntry, usePathname, useSearch } from '@kit/nav';
import { useShellData } from '../context';
import { listenSaid, saidNow, saidRev } from './here';
import { SWITCHED } from './way';
import { whose } from './whose.pure';

export function useFollowOpened(): void {
  const router = useRouter();
  const key = useLocationEntry();
  const path = usePathname();
  const search = useSearch();
  const { computers, computerId, setComputer } = useShellData();
  useSyncExternalStore(listenSaid, saidRev, saidRev);
  const said = saidNow();
  const told = said?.key === key ? said.here.computer : undefined;
  const id = whose(path, search, computers.map((c) => ({ id: c.id, handle: computerHandle(c), sel: computerSel(c) }))) ?? (computers.some((c) => c.id === told) ? told : undefined);
  const thing = id && `${path}?${search.sel ?? ''}|${id}`;
  const done = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (done.current === thing) return;
    done.current = thing;
    // An entry made by picking a computer on the page: the pick is the later word, also after a reload.
    const picked = (router.history.location.state as { [SWITCHED]?: number })[SWITCHED] !== undefined;
    if (id && id !== computerId && !picked) setComputer?.(id);
  }, [router, thing, id, computerId, setComputer]);
}
