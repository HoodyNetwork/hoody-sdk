// What a person reads when the agent refuses a thinking level because the model does not have it (400 unsupported_setting): the levels it
// does have. One sentence for every place that saves one: a chat, an agent, a Bot and its helpers, a Feed, the automatic review.
import { agent, isRecord } from '@core';
import { byLocale } from '../lang';
import { makeT } from '../strings';
import strings from './ThinkLevel.strings.en.json';

// Made at the first use: a kit module does nothing when it is loaded.
let listFmt: (() => Intl.ListFormat) | undefined;
const listed = (words: readonly string[]): string => (listFmt ??= byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' })))().format(words);

/** The sentence for a level the model does not have; `efforts`: those it takes, where the agent named them. */
export function levelRefused({ efforts }: { readonly efforts?: readonly string[] }): string {
  const t = makeT(strings);
  if (!efforts) return t('tl.refused');
  const takes = agent.levelsIn(efforts);
  return takes.length === 0 ? t('tl.refusedNone') : t('tl.refusedTakes', { levels: listed(takes.map((l) => t(`tl.${l}`))) });
}

/** The same for a refusal by its code and details; undefined when it is not about a level. */
export function levelRefusal(code: string | undefined, details: { readonly field?: unknown; readonly efforts?: unknown } | null | undefined): string | undefined {
  const takes = agent.refusedLevel(code, details);
  return takes === undefined ? undefined : levelRefused(takes ? { efforts: takes } : {});
}

/** The same for the error a change ended with. */
export const levelRefusalOf = (e: unknown): string | undefined =>
  (isRecord(e) && typeof e.code === 'string' ? levelRefusal(e.code, isRecord(e.details) ? e.details : null) : undefined);
