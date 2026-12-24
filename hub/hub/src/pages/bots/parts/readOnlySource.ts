// The conversation of a task the last read did not prove open (kept while it is looked for among the finished ones, or shown from
// an out-of-date list): read only. Every action but reading back what was already sent (`check`) is refused as read-only (the
// kit's own reason, said on the card), so nothing new is decided, answered or sent from it; the kit checks `can` again at each
// press. Everything else is the conversation's own: the same source, so the view showing it is never dropped and redrawn.
import type { Action, ActiveSource, Capability } from '@kit';
import { useMemo } from 'react';

function readOnlyOf(source: ActiveSource): ActiveSource {
  const can = (a: Action): Capability => (a === 'check' ? source.can(a) : { ok: false, reason: 'read_only' });
  return new Proxy(source, { get: (target, key) => (key === 'can' ? can : Reflect.get(target, key)) });
}

/** `source` itself, or (readOnly) its read-only view; the same view while neither changes. Shaped as the kit's hold
 *  (`{ source }`, useActiveConversationHold): the page-anatomy walk reads a hook's destructured result as a name, not text. */
export function useReadOnlySource(source: ActiveSource, readOnly: boolean): { source: ActiveSource } {
  return useMemo(() => ({ source: readOnly ? readOnlyOf(source) : source }), [source, readOnly]);
}
