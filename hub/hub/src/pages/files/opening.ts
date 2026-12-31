// A pane that names no folder yet (`ap=~`): finds the folder to open (homeFolder.ts), puts it in the address in place, and
// keeps with that history entry that Files chose it, and why (chosen.ts).
import { useCore } from '@core';
import { useGo, useLiveLocation, useLocationEntry, usePathname } from '@kit';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { chosenAt, keepChosen, onFolderRead, type Chosen } from './chosen';
import { stateOf, useFolder, type FilesComputer } from './data';
import { useOpeningFolder, type Opening } from './homeFolder';
import { HOME_PATH, keepWindow, paneHref, panesOf, problemOf, type PaneKey, type PaneUrl } from './logic';

/** The address's search as it is now, for a pane that writes its own part of it in an effect: the other pane may have written
 *  its part since this one was drawn. null once the browser shows another page. */
export function useLiveSearch(): () => Readonly<Record<string, string>> | null {
  const route = usePathname();
  const live = useLiveLocation();
  return useCallback(() => {
    const now = live();
    return now.pathname === route ? Object.fromEntries(new URLSearchParams(now.searchStr)) : null;
  }, [live, route]);
}

/** What the panes' choices are at the history entry shown (useChoices). `at`: the folder each pane's address names, null while
 *  it names none. `carried`: a choice that came along from the entry before. `past`: the entries shown so far. */
interface Trail {
  readonly entry: string | null;
  readonly account: string | null;
  readonly at: Readonly<Record<PaneKey, string | null>>;
  readonly carried: Readonly<Record<PaneKey, Chosen | null>>;
  readonly past: ReadonlySet<string>;
}
const NO_CHOICE: Trail['carried'] = { a: null, b: null };
const START: Trail = { entry: null, account: null, at: { a: null, b: null }, carried: NO_CHOICE, past: new Set() };
const placeOf = (u: PaneUrl): string | null => (u.home || !u.handle || u.path === null ? null : JSON.stringify([u.handle, u.id ?? '', !!u.idBad, u.path]));
const isAt = (x: Chosen | null, id: string, path: string): x is Chosen => x !== null && x.id === id && x.path === path;

export interface Choices {
  readonly carried: Trail['carried'];
}

/** What Files chose, for both panes, from one history entry to the next. A step that leaves a pane on the folder its address
 *  named (the other pane moved, a sort, another tab) takes that pane's choice along to the new entry; an address that names
 *  the pane's folder in another way is the person's own. Asked by the page, not by a pane: a pane that is not drawn keeps its
 *  choice too. An entry seen before keeps what it was left with. */
export function useChoices(search: Readonly<Record<string, string>>): Choices {
  const { account } = useCore();
  const entry = useLocationEntry();
  const [kept, setTrail] = useState<Trail>(START);
  let trail = kept;
  if (kept.entry !== entry || kept.account !== account) {
    const urls = panesOf(search);
    const at = { a: placeOf(urls.a), b: placeOf(urls.b) };
    const on = kept.entry !== null && kept.account === account && !kept.past.has(entry);
    const from = (k: PaneKey): Chosen | null => (on && at[k] !== null && at[k] === kept.at[k] ? chosenAt(kept.entry ?? '', k) : null);
    trail = { entry, account, at, carried: on ? { a: from('a'), b: from('b') } : NO_CHOICE, past: kept.account === account ? new Set([...kept.past, entry]) : new Set([entry]) };
    setTrail(trail);
  }
  const { carried } = trail;
  useEffect(() => {
    for (const k of ['a', 'b'] as const) if (carried[k]) keepChosen(entry, k, carried[k]);
  }, [carried, entry]);
  // A folder was read well: whatever pane or entry shows it, its opening is no failed one any more. In a layout effect, so that
  // it hears the panes' own effects of the first drawing too.
  useLayoutEffect(() => onFolderRead((id, path, marked) => {
    const ended = (x: Chosen | null): Chosen | null => (isAt(x, id, path) && x.failed !== null ? { ...x, failed: null } : x);
    setTrail((was) => {
      const now = { a: ended(was.carried.a), b: ended(was.carried.b) };
      return marked || now.a !== was.carried.a || now.b !== was.carried.b ? { ...was, carried: now } : was;
    });
  }), []);
  return { carried };
}

/** What the pane shows of an opening. `chosen`: Files' choice, while the pane shows it. `held`: the folder's failed read is the
 *  opening's own, already here: the pane shows it and reads again only when asked to. `waits`: the folder an opening that takes
 *  long is waiting for. */
export interface PaneOpening { readonly chosen: Chosen | null; readonly held: boolean; readonly waits: string | null }
type Made = Chosen & { readonly account: string | null };

const sameMade = (a: Made, b: Made): boolean =>
  a.id === b.id && a.account === b.account && a.path === b.path && a.failed === b.failed && a.own === b.own && a.why?.kind === b.why?.kind && a.why?.folder === b.why?.folder;

/** `opening`: the pane names a running computer and no folder. `handle`: how its address names the computer; `exact`: that name
 *  can be no other computer's, so the address needs no id beside it. `topId`: the id an address with no folder in it needs (a
 *  link's own, or two computers share the name), or null. `choices`: the page's (useChoices). */
export function useOpening({ c, opening, pane, url, handle, exact, topId, choices }: { c: FilesComputer | undefined; opening: boolean; pane: PaneKey; url: PaneUrl; handle: string | undefined; exact: boolean; topId: string | null; choices: Choices }): PaneOpening {
  const go = useGo();
  const { account } = useCore();
  const liveSearch = useLiveSearch();
  const entry = useLocationEntry();
  const id = c?.id;
  const [made, setMade] = useState<Made | null>(null);
  const { carried } = choices;
  // Read again when the page's choices change: one of their folders may have been read well meanwhile.
  const kept = useMemo(() => ({ account, chosen: chosenAt(entry, pane) ?? carried[pane] }), [entry, pane, account, carried]).chosen;
  const shown = (x: Chosen | null): x is Chosen => x !== null && !opening && x.id === id && x.path === url.path;
  const mine = made !== null && made.account === account && shown(made) ? made : null;
  const chosen = mine ?? (shown(kept) ? kept : null);
  const { step, slow } = useOpeningFolder(c, opening ? url.home ?? null : null, pane, mine?.failed ? mine.path : null);

  const to: Opening | null = step !== null && 'go' in step ? step.go : null;
  // Runs with every render of an opening that found its folder, and acts once: only while this pane of the address still waits for a folder on the same computer.
  useEffect(() => {
    const search = to ? liveSearch() : null;
    if (!to || !search || id === undefined) return;
    const now = panesOf(search)[pane];
    if (!now.home || now.home !== url.home || now.handle !== url.handle || now.id !== url.id) return;
    const next: Made = { ...to, id, account };
    setMade((was) => (was && sameMade(was, next) ? was : next));
    // The folder is this one computer's: its address names no other that may get the same short name one day. Every computer has
    // a top folder. The person goes nowhere by it, so no question about unsaved words of an open form holds it.
    go(keepWindow(search, paneHref(search, pane, { handle, path: to.path, id: exact ? null : url.idBad || to.path === '/' ? topId : id })), { replace: true, gone: true });
  }, [to, liveSearch, go, pane, id, account, url.home, url.handle, url.id, url.idBad, handle, exact, topId]);

  // The pane went on to another folder: coming here again is the person's own doing. A computer that stopped meanwhile is read
  // anew when it runs again.
  const left = made !== null && !opening && c !== undefined && (mine === null || stateOf(c) !== 'running');
  useEffect(() => { if (left) setMade(null); }, [left]);
  useEffect(() => { if (chosen && !chosen.own) keepChosen(entry, pane, chosen); }, [chosen, entry, pane]);

  // Reads nothing: what the opening's read of the chosen folder said, and what a later one says.
  const read = useFolder(c, chosen?.path ?? '/', false);
  const why = chosen !== null && read.isError ? problemOf(read.error, c?.rules ?? 'unknown') : null;
  // One good answer ends the failure for good (useFolder ends what is stored of it): a folder deleted after it is one that is
  // not there, as any other.
  const good = chosen !== null && chosen.failed !== null && read.data !== undefined && !read.isError ? chosen.path : null;
  useEffect(() => {
    if (good === null || id === undefined) return;
    setMade((was) => (isAt(was, id, good) && was.failed !== null ? { ...was, failed: null } : was));
  }, [good, id]);
  // The computer answers again, and this folder was only where the opening had to stop: it goes on.
  const resume = chosen?.failed === 'down' && (why === 'gone' || why === 'refused' || why === 'denied');
  useEffect(() => {
    const search = resume ? liveSearch() : null;
    if (search) go(paneHref(search, pane, { path: HOME_PATH }), { replace: true });
  }, [resume, liveSearch, go, pane]);

  return { chosen, held: mine !== null && mine.failed !== null && read.isError && read.data === undefined, waits: opening && slow && step !== null && 'wait' in step ? step.wait : null };
}
