// searchPresence: whether the screen holds a search field `/` can reach. The kit's SearchField (kit/forms/fields.term)
// and a data table's toolbar field report each mounted field; the `?` sheet and the other key lists
// (shell/shortcuts.term.ts) leave the `/` row out while none is drawn, so the sheet never offers a key that only answers
// "This page has no search field".
import { useSyncExternalStore } from 'react';
import { unseen } from './listPresence';

const fields = new Set<{ node: () => unknown }>();
const listeners = new Set<() => void>();
const emit = (): void => { for (const l of [...listeners]) l(); };
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Not a field in a hidden box (the list a detail covers on a narrow page): `/` does not reach it. */
const present = (): boolean => [...fields].some((f) => !unseen(f.node()));

/** A search field, drawn in `node`, is mounted from now until the returned function runs (an effect's cleanup). */
export function searchFieldMounted(node: () => unknown): () => void {
  const f = { node };
  fields.add(f);
  emit();
  return () => { if (fields.delete(f)) emit(); };
}

/** True while at least one search field is drawn (one hidden or shown again since is seen at the caller's next render: the
 *  `?` sheet's opening). */
export function useSearchFieldPresent(): boolean { return useSyncExternalStore(subscribe, present, present); }

// The search `/` reaches: every mounted search field (the kit SearchField and a data table's own toolbar field) registers
// a target; the shell's `/` focuses the newest one that can take the focus (shown, enabled). One path for every field,
// whatever has the focus: before, a table's toolbar field answered `/` only from its own rows and a top-bar button got
// "This page has no search field" with the field on screen.
const targets: Array<{ focus(): boolean }> = [];
/** A search field `/` can focus: `focus()` focuses it and says whether it now has the focus. Returns the undo. */
export function registerSearchTarget(t: { focus(): boolean }): () => void {
  targets.push(t);
  return () => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); };
}
/** `/`: focus the newest search field that takes it; false when none does. */
export function focusSearch(): boolean {
  for (let i = targets.length - 1; i >= 0; i--) if (targets[i]!.focus()) return true;
  return false;
}
