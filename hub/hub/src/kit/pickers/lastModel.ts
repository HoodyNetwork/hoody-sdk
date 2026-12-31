// The model a person chose last, anywhere they start something: New Bot, New chat, the ask boxes, the Ask panel, a new schedule. One
// memory for the whole Hub and one answer to "which model do we start with" (startOn); no window keeps one of its own.
//   - Chosen is what the person pressed: a model in such a window, or another model for a chat or a Bot they have. Opening a chat is none,
//     nor are the helpers' model, the reviewer, or a model that stands in for one that can't run.
//   - The order: what the thing itself has or its template names (the caller's), then the later of the last choice and the default the
//     person set for this computer on Models & keys, then Hoody Free.
//   - Where the chosen one can't run on a computer, another stands in there and the window says so. The memory keeps the choice.
// It is kept with the favourites and the recent picks (useModelPrefs).
import { accountPref, agent, capture, plan, providers, type AccountPref } from '@core';
import { useCallback, useSyncExternalStore } from 'react';
import { plainName } from '../agent/slim/plainName';
import { parseModelPrefs, withLast, withMadeDefault, type LastModel, type ModelPrefs, type ThinkingLevel } from './modelPickLogic';

export type { LastModel };

let pref: AccountPref<ModelPrefs> | null = null;
const store = (): AccountPref<ModelPrefs> => (pref ??= accountPref('hub_models_v1', parseModelPrefs));

/** Changes made while the account's settings still open: kept here until they can take them. */
let early: { account: string; prefs: (p: ModelPrefs) => ModelPrefs } | null = null;
const listeners = new Set<() => void>();
let unhear: (() => void) | null = null;
const tell = (): void => { for (const l of [...listeners]) l(); };
function heard(): void {
  if (early && early.account !== capture().account) early = null;
  if (early && store().status() !== 'loading') {
    const { account, prefs } = early;
    early = null;
    store().write(account, prefs(store().get()));
  }
  tell();
}
export function onLastModel(fn: () => void): () => void {
  listeners.add(fn);
  unhear ??= store().subscribe(heard);
  return () => { listeners.delete(fn); };
}

/** What is kept now, with what still waits to be; the same object while nothing changes. */
let seen: { from: ModelPrefs; by: object; is: ModelPrefs } | null = null;
function kept(): ModelPrefs {
  const from = store().get();
  if (!early || early.account !== capture().account) return from;
  if (seen?.from !== from || seen.by !== early) seen = { from, by: early, is: early.prefs(from) };
  return seen.is;
}
function change(prefs: (p: ModelPrefs) => ModelPrefs): void {
  const account = capture().account;
  if (!account) return;
  if (store().write(account, prefs(store().get())) !== 'refused') return;
  const before = early?.account === account ? early.prefs : null;
  early = { account, prefs: before ? (p) => prefs(before(p)) : prefs };
  unhear ??= store().subscribe(heard);
  tell();
}

/** `computer`: a default the person set for it later than their last choice counts. `bot`: the default its Bots start on. */
export function lastModel(computer?: string, bot = false): LastModel | null {
  const p = kept();
  const made = p.made?.find((m) => m.computer === computer && m.bot === bot);
  return made && made.at > (p.last?.at ?? 0) ? made : p.last ?? null;
}
export function useLastModel(computer?: string, bot = false): LastModel | null {
  const read = useCallback(() => lastModel(computer, bot), [computer, bot]);
  return useSyncExternalStore(onLastModel, read, read);
}

const choice = (spec: string, level: string, name: string): LastModel => {
  const effort = agent.EFFORTS.find((e) => e === level);
  return { spec, at: Date.now(), ...(effort ? { level: effort } : {}), ...(name !== '' && name !== spec ? { name } : {}) };
};
/** The person chose this model to work with. `name`: as the list called it, for a computer that does not know it. */
export function choseModel(spec: string, level: ThinkingLevel | string = '', name = ''): void {
  if (spec !== '') change((p) => withLast(p, choice(spec, level, name)));
}
/** The person made it the default of a computer, on Models & keys. */
export function madeDefault(computer: string, bot: boolean, spec: string, name = ''): void {
  if (spec !== '') change((p) => withMadeDefault(p, { ...choice(spec, '', name), computer, bot }));
}

/** Chosen in another browser of the same person (shell/lastModelVault.ts): taken where it is the later one. */
export function chosenElsewhere(last: LastModel): void {
  if (last.at > (kept().last?.at ?? 0)) change((p) => (last.at > (p.last?.at ?? 0) ? withLast(p, last) : p));
}

/** Nothing chosen yet. */
export function forgetLastForTests(): void {
  change((p) => ({ ...p, last: null, made: [] }));
}

/** Why a model can't be started on: its provider or plan isn't connected there, or that computer doesn't have it. null: it can, or
 *  nobody knows yet, and then nothing is said against it. */
export type ModelOff = 'out' | 'gone';
export function modelOff(ev: providers.Evidence | null, spec: string): ModelOff | null {
  if (!ev || spec === '' || spec === providers.FREE) return null;
  const r = providers.readinessOf(ev, spec);
  // A plan that is signed in and merely not switched on here goes on with the press that sends.
  const member = plan.planModelOf(spec)?.member, says = ev.claude?.state === 'ok' ? ev.claude.value : null;
  const signedIn = (member === 'claude' ? says?.login : says?.google?.login) === 'in';
  if (r === 'needs_key' && member && signedIn) return null;
  // Claude signed out lists no models, so the one asked for looks gone: what it needs is the sign-in.
  if (r === 'gone' && member === 'claude' && says?.state === 'setup' && !signedIn) return 'out';
  return r === 'needs_key' ? 'out' : r === 'gone' ? 'gone' : null;
}

/** What a new thing starts on, and what it could not start on. */
export interface ModelStart { spec: string; level: agent.Effort | ''; instead: { spec: string; name: string; why: ModelOff } | null }
/** `fallback`: what the place starts on without a choice. `off`: why this place can't take the chosen one, where it knows more than the list. */
export function startOn(last: LastModel | null, ev: providers.Evidence | null, fallback: string = providers.FREE, off: ModelOff | null = null): ModelStart {
  if (!last) return { spec: fallback, level: '', instead: null };
  const why = off ?? modelOff(ev, last.spec);
  return why ? { spec: fallback, level: '', instead: { spec: last.spec, name: lastName(last), why } } : { spec: last.spec, level: last.level ?? '', instead: null };
}

/** Its name without a list at hand: as it was called when it was chosen, a plan's by the plan, else by its id. */
export function lastName(last: LastModel): string {
  return last.name || (plan.planModelOf(last.spec) ? plan.planModelName(last.spec) : plainName(last.spec));
}
