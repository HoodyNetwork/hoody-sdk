// The one sentence beside every link into a computer: who can open it today. It is read from the real access rules, so it
// never says "anyone" of a computer that lets only some people in.
import { useStrings } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { useAccessRules, useAccessScope } from '../access.data';
import strings from './strings.en.json';
import type * as WhoMod from './who';
import type { LinkCan, LinkTo } from './who';

export type { LinkCan, LinkTo } from './who';

type Who = typeof WhoMod;
let loaded: Who | null = null;
/** What works the rules out, loaded when the first sentence is wanted: links.ts, which holds these hooks, comes with every page. Null
 *  while it loads, and `failed` where it could not be loaded; the next sentence that is opened tries again. */
function useWho(on: boolean): { who: Who | null; failed: boolean } {
  const [got, setGot] = useState({ who: loaded, failed: false });
  const wants = on && got.who === null;
  useEffect(() => {
    if (!wants) return undefined;
    let here = true;
    import('./who').then((who) => { loaded = who; if (here) setGot({ who, failed: false }); }, () => { if (here) setGot({ who: null, failed: true }); });
    return () => { here = false; };
  }, [wants]);
  return got;
}

/** Undefined while it is read; null where it cannot be read. `enabled`: read only while the sentence is in view. `fresh`: an
 *  answer from before counts as being read until the new one is there, for a press that acts on it at once. */
export function useLinkCan(computerId: string | undefined, to: LinkTo, enabled = true, fresh = false): LinkCan | null | undefined {
  const on = enabled && !!computerId;
  const { who, failed } = useWho(on);
  const rules = useAccessRules(computerId, on);
  const scope = useAccessScope(computerId, on);
  // A change just saved takes some seconds to hold: until then nothing is said.
  const onWay = !!rules.data?.onWay;
  const mode = useMemo(() => (who && rules.data && scope.data && !rules.data.onWay ? who.modeOf(rules.data, scope.data) : null), [who, rules.data, scope.data]);
  if (on && fresh && (rules.isFetching || scope.isFetching)) return undefined;
  // The new read failed, or waits for a connection: the answer from before is no answer to this press.
  if (on && fresh && (rules.isError || scope.isError || rules.isPaused || scope.isPaused)) return null;
  if (who && mode) return who.linkCan(mode, to);
  if (on && !who && !failed && !rules.isError) return undefined;
  return on && (onWay || rules.isPending || (scope.isPending && !rules.isError)) ? undefined : null;
}

/** The sentence itself. Without a computer (none is chosen yet) it says what holds for every one. */
export function useLinkWho(computerId: string | undefined, to: LinkTo, enabled = true): string {
  const t = useStrings(strings);
  const can = useLinkCan(computerId, to, enabled);
  if (!computerId || !enabled) return t('general');
  return t(can === undefined ? 'reading' : can ?? 'unknown');
}
