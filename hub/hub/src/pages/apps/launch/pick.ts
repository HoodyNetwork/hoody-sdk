// Open an app as a picker (Programs' drawer): a press on a row, or Enter, picks and opens it; Space only picks it, and the
// drawer's one primary opens the pick. One pick at a time across the drawer's lists (opened recently, the coding
// agents, the apps ready to install, the results). The drawer holds the pick; the pane opens it (its `run`), because
// only the pane knows how each kind opens (an agent's program is looked for first, a result opens only for the words
// it answers).
// A pick lives only as long as its row: each list tells the drawer the rows it draws now (useDrawn), and a pick whose
// row is no longer drawn (a failed read, a list that moved it out, a filter, another computer) is dropped, so Open app
// and Enter never open what the drawer does not show.
import { useEffect, useRef } from 'react';
import type { Item } from '../logic';

/** What a row press picked: a found app, a coding agent (by id) or an app opened recently (its key in the Apps list);
 *  `cid` is the computer it was picked on (the drawer sets it). */
export type LaunchPick = (
  | { kind: 'item'; key: string; item: Item }
  | { kind: 'coding'; key: string; id: string }
  | { kind: 'recent'; key: string; app: string }
) & { cid?: string | undefined };

/** The drawer's lists, each reporting what it draws. */
export type DrawnPart = 'find' | 'recent' | 'agents';

/** The drawer's side of the picker, given to the pane. */
export interface PickHost {
  /** A catalogue row requested by a launcher link. Only the Programs host keeps it. */
  windowName?: string;
  takeWindow?: () => void;
  /** The picked row's key (one key space across the lists), or undefined. */
  picked: string | undefined;
  /** The pick itself: a pane checks a found app's pick against the rows it draws now (a row that changed). */
  chosen: LaunchPick | null;
  onPick: (p: LaunchPick | null) => void;
  /** Set by the pane on every render: opens a pick (a press or Enter on a row; the footer's primary). */
  run: { current: ((p: LaunchPick) => void) | null };
  /** A list's rows drawn now (their keys). */
  onDrawn: (part: DrawnPart, keys: readonly string[]) => void;
  /** Read at the press: whether this pick's row is drawn now and was picked on this computer. */
  canRun: (p: LaunchPick) => boolean;
}

/** Tells the drawer which rows a list draws now (none when it draws none, and when it goes). */
export function useDrawn(pick: PickHost | undefined, part: DrawnPart, keys: readonly string[]): void {
  const report = useRef(pick?.onDrawn);
  report.current = pick?.onDrawn;
  const sig = JSON.stringify(keys);
  useEffect(() => {
    report.current?.(part, JSON.parse(sig) as string[]);
  }, [part, sig]);
  useEffect(() => () => report.current?.(part, []), [part]);
}

/** A found app's row key: its table id. */
export const itemKey = (i: Pick<Item, 'type' | 'id'>): string => `${i.type}:${i.id}`;
export const agentKey = (id: string): string => `agent:${id}`;
export const recentKey = (app: string): string => `recent:${app}`;

/** Whether a found app can be opened from here (an app, sure of how it opens, and a starter that is available). */
export const openable = (i: Item): boolean => i.runnable && !i.unsure && (i.type !== 'starter' || i.ready);
