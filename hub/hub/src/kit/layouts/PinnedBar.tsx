// The first line over a long list (a folder's path): it stays at the top of whatever scrolls around it, and the search line and
// heading of the table under it (DataTable pinned) stay below it. The box that holds both takes the class pinScope and the mark
// data-pin-scope: the heights are written there. What stands beside the rows and stays as well begins at --pin-beside.
import type { ReactNode } from 'react';
import { pinHeight } from './pinned';
import s from './PinnedBar.module.css';

export const pinScope = s.scope!;

const attach =(el: HTMLElement | null): (() => void) | undefined => (el ? pinHeight(el, '--pin-bar') : undefined);

/** `on` false (a phone): only what it holds, with no element around it. */
export function PinnedBar({ on = true, children }: { on?: boolean; children: ReactNode }) {
  return on ? <div ref={attach} className={s.bar}>{children}</div> : <>{children}</>;
}
