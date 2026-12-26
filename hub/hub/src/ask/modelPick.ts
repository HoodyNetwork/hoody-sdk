// The model the person picked in the panel for its new conversations (a picker spec: an ordinary model's, or a plan's as
// `claude-code/<id>`), per account, in memory only: like the panel's drafts it goes with the account and with a reload. None
// picked: the computer's own default answers (GET /acp/default), as before. An open conversation keeps its model.
import { onBump } from '@core';

const picks = new Map<string, string>();
const listeners = new Set<() => void>();
const changed = (): void => { for (const l of [...listeners]) l(); };
onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback' || picks.size === 0) return;
  picks.clear();
  changed();
});

export const pickedModel = (account: string): string | null => picks.get(account) ?? null;
/** null: the computer's own default again. */
export function pickModel(account: string, spec: string | null): void {
  if (spec === null) picks.delete(account);
  else picks.set(account, spec);
  changed();
}
export function subscribePick(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
