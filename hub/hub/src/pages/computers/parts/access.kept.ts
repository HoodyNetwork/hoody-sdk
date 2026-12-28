// The rules from before a "Replace these rules", kept until the person says that the new ones work.
//
// Contract, in plain words:
//   - One document per computer or project, whole, with its groups' passwords and keys: the API's own answer, read right
//     before the replacement was sent. It lives in this tab's memory only: never in storage, a cache, a log or a held
//     change's record. A reload, and the end of the account's session, forget it.
//   - It is kept before the send, so an answer that is lost never loses it. It is offered back only once the rules read
//     newer than the version it was read at and say something else.
import { onAuthPurge } from '@core';
import { useSyncExternalStore } from 'react';
import { type AccessRules, type asRead, modeOf, readsAs, rulesPrint } from './access.logic';

export interface KeptRules {
  stored: Record<string, unknown>;
  /** What the kept rules read as (rulesPrint), and the version they had. */
  print: string;
  from: number;
  /** What the replacement asked for. */
  want: ReturnType<typeof asRead>;
  /** "Put the old rules back" was refused: said beside them until the next press, also after the tab was left. */
  notBack?: boolean;
}

const kept = new Map<string, KeptRules>();
const watchers = new Set<() => void>();
const tell = () => { for (const w of watchers) w(); };
let hooked = false;
function hookPurge(): void {
  if (hooked) return;
  hooked = true;
  try {
    onAuthPurge(() => { kept.clear(); tell(); });
  } catch {
    /* a unit test's partial @core mock has no purge; the app's core always does */
  }
}

export const keptKey = (of: { computer: string } | { project: string }): string => ('computer' in of ? `computer:${of.computer}` : `project:${of.project}`);

export function keepRules(key: string, v: KeptRules): void {
  hookPurge();
  kept.set(key, v);
  tell();
}
/** Forgets the kept document, only when it is still `v` (a newer replacement keeps its own). */
export function forgetRules(key: string, v?: KeptRules): void {
  if (v && kept.get(key) !== v) return;
  if (kept.delete(key)) tell();
}
/** Marks the kept document as refused (`on`), or not any more. Nothing changes when it says so already. */
export function sayNotBack(key: string, on: boolean): void {
  const v = kept.get(key);
  if (!v || (v.notBack === true) === on) return;
  kept.set(key, { ...v, notBack: on });
  tell();
}
const watch = (w: () => void) => {
  watchers.add(w);
  return () => { watchers.delete(w); };
};
export const useKeptRules = (key: string): KeptRules | undefined => useSyncExternalStore(watch, () => kept.get(key), () => undefined);

/** Whether the kept rules can be put back over `now`: 'same' when these are still the ones the replacement wrote, 'changed'
 *  when somebody changed them since, null when there is nothing to put back (not replaced yet, or back already). */
export function keptOver(v: KeptRules | undefined, now: AccessRules | undefined): 'same' | 'changed' | null {
  if (!v || !now || now.version <= v.from || rulesPrint(now) === v.print) return null;
  const m = modeOf(now, 'no');
  return readsAs(m, { ...v.want, kind: v.want.kind === 'none' ? 'anyone' : v.want.kind }) ? 'same' : 'changed';
}

/** Tests only: forget every kept document. */
export function resetKeptRules(): void {
  kept.clear();
  tell();
}
