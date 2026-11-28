// Test fixtures of the Notes page that other pages' tests may import (never the app: links.ts is the page's only
// production entry). The Board's New page shares the Notes hold store (holds.ts), so its tests and the Notes page's own
// write that store the same way, through this one writer.
import { usePrefUpdate, useRealms } from '@core';
import { ID, parseKept } from './holds';

/** Another tab writing the shared Notes hold store: core's account prefs under the key, scope and parser holds.ts uses.
 *  The shipping hook (useNotesKept) only claims, moves, answers, settles and releases: it has no way to write a hold over
 *  another one, so a test that needs one written from elsewhere writes the store itself. `held` is stored as given. */
export function useOtherTab(): (computer: string, held: object) => void {
  const realm = useRealms().selected;
  const { update } = usePrefUpdate('hub_notes_v1', parseKept, { scope: 'account+realm', part: ID.test(realm) ? realm : 'x' });
  return (computer, held) => { update((now) => ({ ...now, holds: { ...now.holds, [computer]: held as never } })); };
}
