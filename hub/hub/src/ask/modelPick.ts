// The model the person picked in the panel for its new conversations (a picker spec: an ordinary model's, or a plan's as
// `claude-code/<id>`), per account, in memory only: like the panel's drafts it goes with the account and with a reload. None
// picked: the computer's own default answers (GET /acp/default), as before. An open conversation keeps its model.
// Beside it, how hard that model thinks (kit ThinkLevel): held with the model it was picked for, so another model starts without one.
import { onBump, type agent } from '@core';

/** A level, or '' for the model's own setting. */
export type PickedLevel = agent.Effort | '';

const picks = new Map<string, string>();
const levels = new Map<string, { spec: string; level: PickedLevel }>();
const listeners = new Set<() => void>();
const changed = (): void => { for (const l of [...listeners]) l(); };
onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback' || (picks.size === 0 && levels.size === 0)) return;
  picks.clear();
  levels.clear();
  changed();
});

export const pickedModel = (account: string): string | null => picks.get(account) ?? null;
/** null: the computer's own default again. */
export function pickModel(account: string, spec: string | null): void {
  if (spec === null) picks.delete(account);
  else picks.set(account, spec);
  changed();
}
/** The level picked for new conversations on that model. */
export const pickedLevel = (account: string, spec: string): PickedLevel => {
  const held = levels.get(account);
  return held?.spec === spec ? held.level : '';
};
export function pickLevel(account: string, spec: string, level: PickedLevel): void {
  if (level === '') levels.delete(account);
  else levels.set(account, { spec, level });
  changed();
}
export function subscribePick(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
