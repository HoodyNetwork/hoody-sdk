// Whether the list of places is folded to a strip of icons. The person's own choice is remembered on this browser for the
// signed-in viewer's session (the registered hub.v3.pane. prefix: cleared at sign-out). Two panes take the room themselves: where
// both and the list do not fit without names being cut, the list folds by itself, and one press opens it for as long as the two
// panes stay; the remembered choice is not touched by that.
import { localSetting, useLocalSetting, type LocalSetting } from '@core';
import { useContainerNarrow, type PaneRange } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import type { PanesMode } from '../viewmode';

export const RAIL: PaneRange = { min: 220, def: 272, max: 360 };
/** The folded list, px: one icon with room around it. */
export const STRIP = 56;
/** A pane this wide shows a name of some twenty letters beside its size, day and kind. */
const PANE_NAMES = 600;
/** Under this much room, px, the open list costs two panes their names. */
export const TWO_PANES_ROOMY = RAIL.def + 2 * PANE_NAMES + 80;

export const FOLD_KEY = 'hub.v3.pane.files.list';
let setting: LocalSetting | null | undefined;
function foldSetting(): LocalSetting | null {
  if (setting === undefined) {
    try {
      setting = localSetting(FOLD_KEY);
    } catch {
      setting = null;
    }
  }
  return setting;
}
const NONE: LocalSetting = Object.freeze({ key: FOLD_KEY, get: () => null, set: () => false, subscribe: () => () => undefined });

export interface ListFold { readonly folded: boolean; readonly toggle: () => void }

export function useListFold(mode: PanesMode): ListFold {
  const [kept, keep] = useLocalSetting(foldSetting() ?? NONE);
  const short = useContainerNarrow(TWO_PANES_ROOMY) && mode === 'two';
  // Opened by hand although two panes are short of room.
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!short) setOpen(false); }, [short]);
  const folded = short ? !open : kept === 'strip';
  return useMemo(() => ({ folded, toggle: () => { if (short) setOpen(folded); else keep(folded ? null : 'strip'); } }), [folded, short, keep]);
}
