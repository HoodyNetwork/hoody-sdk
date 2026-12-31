// The place a window of Files makes something at, as a choice (drawn by WherePick.tsx). The place the window was opened for is preset. Another
// one is only for this window: the page behind stays where it is, and what was made elsewhere is said with a way to go there (`said`).
import { showToast, useStrings } from '@kit';
import { useCallback, useEffect, useState } from 'react';
import { useFolder, type FilesComputer } from '../data';
import { useHomeOrWait } from '../homeFolder';
import { displayName } from '../logic';
import { useBrowse } from '../reach/reach';
import frameStrings from './frame.strings.en.json';
import { useWriteOff } from './off';
import strings from './where.strings.en.json';

/** Longer than a plain line: it has a button to reach. */
const SAID_MS = 10_000;

export interface PlaceChoice {
  /** Where it goes now. */
  readonly c: FilesComputer;
  readonly folder: string;
  /** Another computer was chosen and its home folder is still asked for: nothing can go anywhere yet. */
  readonly waiting: boolean;
  /** It is not the place the window was opened for. */
  readonly moved: boolean;
  /** The names in it, where it is another place than the window's own; undefined until they are read. */
  readonly names: readonly string[] | undefined;
  /** Why nothing can be put there, or null. */
  readonly off: string | null;
  readonly toComputer: (c: FilesComputer) => void;
  readonly toFolder: (folder: string) => void;
  /** Opens the chosen folder in Files. */
  readonly open: () => void;
  /** What became of it in another place: says what and where, with the way there. Nothing where it is the window's own place, which shows it.
   *  `unsure` (its answer was lost) stays until it is closed. */
  readonly said: (name: string, how: 'made' | 'going' | 'waits' | 'unsure') => void;
}

export function usePlaceChoice(first: FilesComputer, start: string): PlaceChoice {
  const t = useStrings(strings);
  const tf = useStrings(frameStrings);
  const browse = useBrowse();
  /** `folder` null: another computer, whose home folder is asked for. */
  const [at, setAt] = useState<{ readonly c: FilesComputer; readonly folder: string | null }>({ c: first, folder: start });
  // The window's own computer as the page knows it now (it may stop meanwhile).
  const c = at.c.id === first.id ? first : at.c;
  const home = useHomeOrWait(c, at.folder === null);
  useEffect(() => { if (home !== null) setAt((was) => (was.folder === null ? { ...was, folder: home } : was)); }, [home]);
  const folder = at.folder ?? '/';
  const waiting = at.folder === null;
  const moved = c.id !== first.id || folder !== start;
  const listing = useFolder(c, folder, moved && !waiting);
  const unread = moved && !waiting && listing.isError;
  const off = useWriteOff(c)(folder) ?? (unread ? t('unread') : null);
  const open = () => browse(c, folder);
  return {
    c, folder, waiting, moved, off, open,
    names: moved && !unread ? listing.data?.entries.map((e) => e.name) : undefined,
    toComputer: useCallback((next: FilesComputer) => setAt((was) => (was.c.id === next.id ? was : { c: next, folder: next.id === first.id ? start : null })), [first.id, start]),
    toFolder: useCallback((next: string) => setAt((was) => ({ ...was, folder: next })), []),
    said: (name, how) => {
      if (!moved) return;
      // The page's own line follows every download of the computer it shows: one that waits or is not sure is said there.
      if (c.id === first.id && (how === 'waits' || how === 'unsure')) return;
      showToast({ title: t(how, { name: displayName(name), folder: displayName(folder), computer: c.name }), tone: how === 'unsure' ? 'unknown' : how === 'waits' ? 'info' : 'ok', action: { label: tf('made.open'), onAction: open } }, SAID_MS);
    },
  };
}
