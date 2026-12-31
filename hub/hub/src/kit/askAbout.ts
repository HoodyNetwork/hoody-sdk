// askAbout: a page tells the AI panel which one thing is open on it (useAskAbout), and opens the panel on it (askAbout). Nothing is
// sent by either: the panel shows the thing over its message box, and the person's first message carries it (ask/pageSees, ask/pageContext).
// The terminal's panel draws no such line, so there it is told nothing and askAbout does nothing.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { capture, chooseComputer } from '@core';
import { hostEnv } from '../core/host-env';
import { askOn, focusAskDock, openAskDock } from './ask';
import { afterDockDrawn } from './ask.web';
import { ABOUT_ASKS_MAX, type AskAbout } from './askAbout.pure';
export type { AskAbout, AskAboutAsk } from './askAbout.pure';

// The things told now, the last one on top: a note opened over another page's thing gives way to it again when it goes.
let told: readonly { a: AskAbout }[] = [];
/** The thing the panel was asked to open on (its id), until the panel has done so. */
let wanted: string | null = null;
const listeners = new Set<() => void>();
const changed = () => { for (const l of listeners) l(); };
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const open = (): AskAbout | null => told[told.length - 1]?.a ?? null;
const wantedNow = (): string | null => (wanted !== null && open()?.id === wanted ? wanted : null);

/** Tells the panel of a thing until the answer is called. A page uses useAskAbout; this is for that hook, tests and trials. */
export function tellAbout(a: AskAbout): () => void {
  const row = { a };
  told = [...told, row];
  changed();
  return () => { told = told.filter((x) => x !== row); changed(); };
}

/** The open thing, or null. A new object at every render is fine: only a change of what it says is told. */
export function useAskAbout(about: AskAbout | null | undefined): void {
  const now = useRef(about);
  now.current = about;
  const says = about ? JSON.stringify([about.id, about.kind, about.title, about.part, about.sign, about.context, about.computer.id, about.computer.name, about.computer.project_id, about.computer.server_name, about.asks?.map((x) => [x.id, x.label, x.words])]) : '';
  useEffect(() => {
    const a = now.current;
    if (!says || !a || hostEnv().browserPage !== true) return;
    const { asks, ...rest } = a;
    return tellAbout({
      ...rest,
      // The page's own function as it is at the press, not as it was when it was told.
      ...(asks ? { asks: asks.slice(0, ABOUT_ASKS_MAX).map((x) => (x.onPress ? { id: x.id, label: x.label, onPress: () => now.current?.asks?.find((y) => y.id === x.id)?.onPress?.() } : x)) } : {}),
    });
  }, [says]);
}

/** Opens the panel on the open thing, on its computer, with the caret in the message box; sends nothing. A chat already about it stays;
 *  any other one stays in the list and a new chat takes its place. With nothing told it only opens the panel. */
export function askAbout(): boolean {
  if (!askOn() || hostEnv().browserPage !== true) return false;
  const a = open();
  if (a) {
    if (capture().target?.container.id !== a.computer.id) chooseComputer(a.computer);
    wanted = a.id;
    changed();
  }
  openAskDock();
  afterDockDrawn(focusAskDock);
  return true;
}

/** The panel's own reads. */
export const useOpenAbout = (): AskAbout | null => useSyncExternalStore(subscribe, open, open);
export const useAboutWanted = (): string | null => useSyncExternalStore(subscribe, wantedNow, wantedNow);
/** The panel stands on it. */
export function aboutTaken(): void {
  if (wanted === null) return;
  wanted = null;
  changed();
}
