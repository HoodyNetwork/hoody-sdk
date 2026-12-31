// What the page that shows the storage adds to it: from each open folder the ways to its files. This folder knows neither the
// Files page's addresses nor the computer's programs, so the host hands them in, words and all (Files: ../reach/ways.tsx).
// Without them the tab offers none.
import type { RowActionEntry } from '@kit';
import type { ReactNode } from 'react';
import type { Backend, Mount } from './logic';
import type { StorageComputer } from './StorageTab';

export interface FolderWay {
  /** Opens the folder in the Hub's own file browser. Absent: it can't, and `why` says so. */
  readonly browse?: () => void;
  /** The address of the same folder in the computer's own files program; '' where there is none. */
  readonly url: string;
  /** One sentence: why `browse` is absent. null with it, and while the host is still finding out. */
  readonly why: string | null;
  /** Finds out once more, reads only: there while the host couldn't. */
  readonly again?: () => void;
}

/** The computer whose storage is shown, for a window that says its name. */
export type NamedComputer = StorageComputer & { readonly name: string };

/** What the terminal's Storage tab has beside that, as it has no page of one storage (Files: ../reach/more.term.tsx): in a row's
 *  menu a new key and an open folder's settings, and under the waiting files the records that can't be read. The web hands in none. */
export interface StorageMore {
  /** The entries of one row, before Close and Remove. `open`: a folder of the storage is open. `why`: what keeps it from being changed now. */
  readonly actions: (row: { readonly b: Backend | null; readonly m: Mount | null; readonly name: string; readonly open: boolean; readonly why: string | undefined }) => readonly RowActionEntry[];
  /** What stands under the waiting files, and the windows. */
  readonly under: (live: boolean) => ReactNode;
}

export interface StorageWays {
  /** The ways from one folder of the list as last read. */
  readonly of: (m: Mount) => FolderWay;
  /** A folder of this computer was closed: what the host keeps of its files is no longer so. */
  readonly closed: () => void;
  /** The person had the lists read again: what the host couldn't find out before, it finds out again. Never what it knows. */
  readonly again: () => void;
  readonly words: {
    readonly browse: string;
    readonly browseName: (name: string) => string;
    readonly outside: string;
    readonly copyPath: string;
    /** Where a row shows more than one path. */
    readonly copyPathOf: (path: string) => string;
    /** A folder its storage says it has, which the list of folders lacks. */
    readonly unlisted: string;
    readonly opened: (name: string) => string;
    readonly opening: (name: string) => string;
  };
}
