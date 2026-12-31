// The model the panel's new conversations run on (a picker spec: an ordinary model's, or a plan's as `claude-code/<id>`) and how hard it
// thinks: the one the person chose last anywhere in the Hub (kit lastModel). None chosen yet: the computer's own default answers
// (GET /acp/default). An open conversation keeps its model.
// What a computer can't run is told to the engine here (`cannotRun`): new conversations there go on its default, and the panel says so.
// One picked in the panel for that very computer stays: the person is asked for its sign-in or key there.
import { capture, onBump, type agent } from '@core';
import { choseModel, lastModel, onLastModel } from '@kit/pickers/lastModel';

/** A level, or '' for the model's own setting. */
export type PickedLevel = agent.Effort | '';

/** By computer: the model that can't run there, as its list says now, and the one picked in the panel for it. */
const cannot = new Map<string, string>();
const wanted = new Map<string, string>();
/** By computer: the level pressed for its default while that stands in. No choice: the last one stays what it is (kit lastModel). */
const standIn = new Map<string, { spec: string; level: PickedLevel }>();
const listeners = new Set<() => void>();
const changed = (): void => { for (const l of [...listeners]) l(); };
onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback') return;
  cannot.clear();
  wanted.clear();
  standIn.clear();
  changed();
});

const lastOf = (account: string, computer?: string) => (capture().account === account ? lastModel(computer) : null);
const ruledOut = (computer: string | undefined, spec: string | null): computer is string =>
  computer !== undefined && spec !== null && cannot.get(computer) === spec && wanted.get(computer) !== spec;
/** `computer`: where that one can't run it, null, or its default once a level was pressed for that. */
export const pickedModel = (account: string, computer?: string): string | null => {
  const spec = lastOf(account, computer)?.spec ?? null;
  return ruledOut(computer, spec) ? standIn.get(computer)?.spec ?? null : spec;
};
/** A level for the computer's default, which stands in for the model chosen last. */
export function pickStandInLevel(computer: string, spec: string, level: PickedLevel): void {
  standIn.set(computer, { spec, level });
  changed();
}
/** The model chosen last, whether or not this computer runs it. */
export const chosenModel = (account: string, computer: string) => lastOf(account, computer);
export const pickedHere = (computer: string, spec: string): boolean => wanted.get(computer) === spec;
export function pickModel(account: string, spec: string, level: PickedLevel = '', name = '', computer?: string): void {
  if (capture().account !== account) return;
  if (computer !== undefined) wanted.set(computer, spec);
  choseModel(spec, level, name);
}
/** The level picked for new conversations on that model. */
export const pickedLevel = (account: string, spec: string, computer?: string): PickedLevel => {
  const last = lastOf(account, computer), stands = computer === undefined ? undefined : standIn.get(computer);
  if (stands?.spec === spec && ruledOut(computer, last?.spec ?? null)) return stands.level;
  return last?.spec === spec ? last.level ?? '' : '';
};
/** The model turned out not to have the level: it goes on with its own setting. On a computer whose default stands in it is that one's. */
export function dropLevel(account: string, computer: string): void {
  const last = lastOf(account), stands = standIn.get(computer);
  if (stands && ruledOut(computer, lastOf(account, computer)?.spec ?? null)) return pickStandInLevel(computer, stands.spec, '');
  if (last?.level) choseModel(last.spec, '', last.name);
}
/** `spec`: what this computer can't run now; null: nothing speaks against the chosen one. */
export function cannotRun(computer: string, spec: string | null): void {
  if ((cannot.get(computer) ?? null) === spec) return;
  if (spec === null) cannot.delete(computer);
  else cannot.set(computer, spec);
  changed();
}
export function subscribePick(fn: () => void): () => void {
  listeners.add(fn);
  const off = onLastModel(fn);
  return () => { listeners.delete(fn); off(); };
}
