// Whole folders in an upload: which files a dropped or picked folder holds, and where in it each one is.
//
// The computer makes the folders on the way to a file it is sent, so a folder goes as its files, each with its path
// ("holiday/day 1/sea.jpg"). A folder with nothing in it has no file to send: it is counted and said, never sent.
import { hostEnv } from '@core';
import { LIMITS } from './upload';

/** Where a file read from a dropped folder is, from the folder's own name on. */
const inside = new WeakMap<File, string>();
/** A picked file's path as it will stand in the folder it goes to: its name, or its path where it came with its folder. */
export const pathOfPick = (f: File): string => inside.get(f) ?? (f.webkitRelativePath || f.name);

// The kit's drop says how many folders came, not which. The browser names them only while the drop is being handled, so
// they are noted on its way down to the list, which asks for them right after.
let last: readonly FileSystemEntry[] = [];
const note = (e: DragEvent) => {
  last = Array.from(e.dataTransfer?.items ?? []).flatMap((it) => {
    const x = it.kind === 'file' && typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null;
    return x && !x.isFile ? [x] : [];
  });
};
let watchers = 0;
export function watchFolderDrops(): () => void {
  // A terminal has no page to drop on.
  if (!hostEnv().browserPage) return () => {};
  if (watchers++ === 0) document.addEventListener('drop', note, true);
  return () => { if (--watchers === 0) { document.removeEventListener('drop', note, true); last = []; } };
}
/** The folders of the drop being handled now. */
export function droppedFolders(): readonly FileSystemEntry[] { const got = last; last = []; return got; }

export interface FolderFiles {
  readonly files: readonly File[];
  /** Folders with nothing in them. */
  readonly empty: number;
  /** Files and folders the browser could not read. */
  readonly unread: number;
}
/** Every file in these folders, however deep. It stops once there are more than one upload takes: the plan then says so. */
export async function filesIn(folders: readonly FileSystemEntry[], stopped: () => boolean = () => false): Promise<FolderFiles> {
  const files: File[] = [];
  let empty = 0, unread = 0;
  const todo = [...folders];
  for (let e = todo.shift(); e && files.length <= LIMITS.files && !stopped(); e = todo.shift()) {
    const path = e.fullPath.replace(/^\/+/, '') || e.name;
    try {
      if (e.isFile) {
        const f = await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no));
        inside.set(f, path);
        files.push(f);
        continue;
      }
      const reader = (e as FileSystemDirectoryEntry).createReader();
      const found: FileSystemEntry[] = [];
      // One read answers a part of the folder (Chrome: 100 at a time); an empty answer is its end.
      for (;;) {
        const some = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
        if (!some.length) break;
        found.push(...some);
        if (files.length + found.length > LIMITS.files * 2) break;
      }
      if (!found.length) empty += 1;
      todo.unshift(...found);
    } catch { unread += 1; }
  }
  return { files, empty, unread };
}
