// The small part of access.logic.ts: a computer's own rules as they are read, whether they are still on their way, and whether its
// project has rules. Apart from it because every page that links to a computer loads access.data.ts with links.ts: what the rules add up
// to (modeOf) is loaded when a sentence about them is wanted (linkWho/index.ts).
import { recordOrNull as rec, rulesFrom, type AccessRules } from '@core';

export type ProjectRules = 'yes' | 'no' | 'unknown';

/** Whether the rules in an answer are saved and still on their way to the computer's addresses (its `propagation`): until
 *  then the rules from before hold. The counts decide, not the state's name alone: with every target reached nothing is on
 *  its way, although the API then still says `superseded` for good once the computer's own rules were removed, and
 *  `pending` for every computer while its publisher starts. `failed` is tried again by the API, so it is on its way too.
 *  An answer that does not say (no `propagation`, or `unknown`) is taken as it stands. */
export function stillOnWay(answer: unknown): boolean {
  const p = rec(rec(answer)?.propagation);
  if (!p) return false;
  const some = (v: unknown) => typeof v === 'number' && v > 0;
  const open = some(p.pending_count) || some(p.failed_count);
  if (p.state === 'pending') return open || !some(p.target_count);
  return (p.state === 'failed' || p.state === 'superseded') && open;
}

/** A computer's own read of its rules: the document, and whether it is still on its way. */
export function ownRulesFrom(answer: unknown): AccessRules | null {
  const rules = rulesFrom(answer);
  return rules && stillOnWay(answer) ? { ...rules, onWay: true } : rules;
}

/** How long rules may be on their way before the page says that they are late, in ms. */
export const ON_WAY_LATE_MS = 60_000;
/** The rules on their way as this page has seen them: the version, when it first read them so, and whether that is long ago. */
export interface OnWay { version: number; since: number; late: boolean }
/** What the page knows after a read at `at` (ms): null once nothing is on its way; another version starts its own wait. */
export function onWayAfter(was: OnWay | null, rules: AccessRules | null | undefined, at: number): OnWay | null {
  if (!rules?.onWay) return null;
  if (was?.version !== rules.version) return { version: rules.version, since: at, late: false };
  return was.late || at - was.since < ON_WAY_LATE_MS ? was : { ...was, late: true };
}

/** Project rules from a computer's proxy_permissions_scope: 'project' or 'both' means the project has some. */
export function projectRulesOf(scope: string | undefined): ProjectRules {
  if (scope === 'project' || scope === 'both') return 'yes';
  return scope === 'none' || scope === 'computer' ? 'no' : 'unknown';
}
