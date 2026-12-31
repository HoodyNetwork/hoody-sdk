// What a person writes on a folder's page and has not sent: it stands there again after a look at another page and after a reload of the
// tab (kit/keptWords.ts). It goes once what it was written for is there, or once the person empties the box.
import { keptRow } from '@kit';
import type { FolderAt } from './data';

/** The name of one box of this folder, for the kit's kept words. */
export const boxOf = (at: FolderAt, box: string): string => ['folder', at.target.container.id, at.realm, at.cwd, box].join('|');

function box(account: string | null | undefined, place: string) {
  const kept = (): string => keptRow.back(account, place)?.text ?? '';
  let text = kept();
  const listeners = new Set<() => void>();
  return {
    get: () => text,
    set: (next: string) => { text = next; keptRow.put(account, place, next); for (const l of [...listeners]) l(); },
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
    /** Nobody looks at it now: what stands in the store counts, which a sign-out has emptied. */
    again: () => { if (listeners.size === 0) text = kept(); },
  };
}
export type MessageBox = ReturnType<typeof box>;

const boxes = new Map<string, MessageBox>();
/** The commit message being written: one box for a folder, so that a commit confirmed after the person left the page empties the one they
 *  find when they come back. Only what shows it is drawn again for a letter. */
export function messageBox(account: string | null | undefined, at: FolderAt): MessageBox {
  const place = boxOf(at, 'commit');
  const key = `${account ?? ''}|${place}`;
  const there = boxes.get(key);
  if (there) { there.again(); return there; }
  const made = box(account, place);
  boxes.set(key, made);
  return made;
}
