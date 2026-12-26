// Which models a Feed works with, as the settings show and change them. Pure.
import { providers } from '@core';
import type { ModelChoice, ModelRef, Models, Setup } from './types';

/** One row of the sign-ins: `key` stands there once per provider, so the provider is part of its name. */
export const choiceKey = (c: Pick<ModelChoice, 'via' | 'provider'>): string => (c.provider ? `${c.via} ${c.provider}` : c.via);

/** Only the sign-ins that can be used now. */
export const readyOf = (choices: readonly ModelChoice[]): ModelChoice[] => choices.filter((c) => c.ready);

/** Every model a sign-in offers, each once. */
export const refsOf = (c: ModelChoice): ModelRef[] => [c.setups.auto, c.setups.thrifty, c.setups.best]
  .flatMap((m) => (m ? [m.questions, m.work, ...(m.repair ? [m.repair] : [])] : []))
  .filter((r, i, all) => r.model !== '' && all.findIndex((x) => same(x, r)) === i);

/** The sign-in a model runs on. Among several keys it is the one that offers it. */
export function choiceFor(choices: readonly ModelChoice[], ref: ModelRef): ModelChoice | null {
  const mine = choices.filter((c) => c.via === ref.via);
  return mine.find((c) => refsOf(c).some((r) => same(r, ref))) ?? (mine.length === 1 ? mine[0]! : null);
}

/** Whether a sign-in that can be used now has this model. */
export const offers = (choices: readonly ModelChoice[], ref: ModelRef): boolean => readyOf(choices).some((c) => refsOf(c).some((r) => same(r, ref)));

/** The sign-in a Feed runs on: the one its questions go to. */
export const choiceOf = (choices: readonly ModelChoice[], now: Models | null): ModelChoice | null => (now ? choiceFor(choices, now.questions) : null);

/** What a press on a setup or on a sign-in sets: the agent's own list for the two, never one made up here. null: the agent
 *  offers none, so it cannot be pressed. */
export function modelsFor(choice: ModelChoice | undefined, setup: Exclude<Setup, 'own'>, checks: boolean): Models | null {
  const m = choice?.ready ? choice.setups[setup] : null;
  return m ? { ...m, checks } : null;
}

/** What a new Feed runs on until somebody chooses: the first ready sign-in in the agent's order, one that costs a key only
 *  where nothing else is ready. null: no sign-in is ready, and the agent takes no Feed without a model. */
export function firstModels(choices: readonly ModelChoice[]): Models | null {
  const ready = readyOf(choices);
  for (const c of [...ready.filter((x) => x.pays !== 'key'), ...ready.filter((x) => x.pays === 'key')]) {
    const m = modelsFor(c, 'auto', true) ?? modelsFor(c, 'thrifty', true) ?? modelsFor(c, 'best', true);
    if (m) return m;
  }
  return null;
}

const same = (a: ModelRef, b: ModelRef): boolean => a.model === b.model && a.via === b.via;
export const refKey = (r: ModelRef): string => `${r.via} ${r.model}`;

/** A model's name on the screen: Claude's models as people know them ("claude-code/claude-haiku-5-5" is Claude Haiku 5.5),
 *  every other one by the Hub's own rule. */
export function modelName(spec: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{6,})?$/.exec(spec.slice(spec.lastIndexOf('/') + 1));
  if (!m) return providers.modelNameOf(spec, null, spec);
  const [, family = '', big = '', small] = m;
  return `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)} ${big}${small ? `.${small}` : ''}`;
}

/** The two rows of Settings, as the Feed's models stand, whatever setup they came from. */
export interface ModelRows {
  small: ModelRef;
  model: ModelRef;
  /** The small one writes the drafts too, and the model only repairs. */
  onlyRepairs: boolean;
  /** A third model that repairs, beside the one that makes the drafts. */
  repairs: ModelRef | null;
}
export function rowsOf({ questions, work, repair }: Models): ModelRows {
  const apart = repair !== null && !same(repair, work) ? repair : null;
  return apart && same(work, questions) ? { small: questions, model: apart, onlyRepairs: true, repairs: null } : { small: questions, model: work, onlyRepairs: false, repairs: apart };
}

/** A model picked in one row. From then on the small model asks, and the other one makes the drafts and repairs them. The row
 *  that was not touched keeps the model it shows: under Automatic that one can be the model that only repaired, and it makes
 *  the drafts now, which the words beside the row then say. Where the agent named nobody to repair (null) nobody is named here
 *  either, for that would begin work the agent did not list. */
export const pickModel = (now: Models, row: 'small' | 'model', ref: ModelRef): Models =>
  (row === 'small' ? { ...now, setup: 'own', questions: ref, work: rowsOf(now).model } : { ...now, setup: 'own', work: ref, repair: now.repair && ref });
