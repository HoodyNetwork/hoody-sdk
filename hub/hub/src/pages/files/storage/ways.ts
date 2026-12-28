// What the page that shows the storage adds to it: from each open folder the ways to its files. This folder knows neither the
// Files page's addresses nor the computer's programs, so the host hands them in, words and all (Files: ../reach/ways.tsx).
// Without them the tab offers none.
import type { Mount } from './logic';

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
