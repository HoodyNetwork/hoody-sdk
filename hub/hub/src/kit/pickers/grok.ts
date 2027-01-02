// What the Hub says of a Grok sign-in, in one place: the words of each refusal by xAI and the ways on beside it, for a chat (ask/),
// a Bot (pages/bots) and the AI page. It never says that a plan pays: xAI decides what it accepts and how it counts.
import { providers } from '@core';
import { makeT, type Translate } from '../strings';
import type { CodeStepKey } from './CodeStep';
import strings from './Grok.strings.en.json';

/** The address xAI itself names for a person's usage. */
export const GROK_USAGE = 'https://grok.com/?_s=usage';

// Built on use, not at load: kit modules do nothing when imported (kit/kitpure.conformance.test.ts).
export const grokWords: Translate<typeof strings> = (key, vars) => makeT(strings)(key, vars);

/** What the code step (CodeStep) says in Grok's own words; null: as for every other provider. */
export const grokStep = (key: CodeStepKey): string | null =>
  (key === 'gpt.gives' ? grokWords('sign') : key === 'gpt.noLink' ? grokWords('noLink') : key === 'gpt.minutes' ? grokWords('minutes') : null);
/** Why its sign-in ended, where the agent names the reason. */
export const grokEnd = (why: providers.JobError): string | undefined =>
  (why === 'denied' ? grokWords('denied') : why === 'code_not_enabled' ? grokWords('off') : undefined);
/** Signed in, but the computer was not seen to use it. */
export const grokUnused = (): { title: string; body: string } => ({ title: grokWords('done'), body: grokWords('signUnused') });

/** A way on after a refusal: another model, xAI's API key (the person's own choice, never taken by itself), xAI's page of the usage,
 *  a new sign-in, or the choice between the plan and the key made again. */
export type GrokWay = 'model' | 'key' | 'usage' | 'sign' | 'choose';
const WAYS: Readonly<Record<providers.GrokReason, readonly GrokWay[]>> = {
  no_plan: ['model', 'key'],
  free_used: ['model', 'key'],
  used_up: ['usage', 'model'],
  no_credit: ['usage', 'model'],
  signed_out: ['sign'],
  other_computer: ['sign'],
  not_allowed: ['model'],
  // The sign-in is kept: the same message can go again, which every failure offers by itself.
  xai_down: [],
  choice_unreadable: ['choose'],
};

/** After these the same message can go again: xAI did not answer, or the person signed in or chose again since. Any other refusal
 *  comes back as it was. */
const AGAIN: ReadonlySet<providers.GrokReason> = new Set(['xai_down', 'signed_out', 'other_computer', 'choice_unreadable']);

/** One refusal in words, with its ways on, and whether the same message can go again; null for a code that is not xAI's. */
export function grokRefusal(code: unknown): { text: string; ways: readonly { way: GrokWay; label: string }[]; again: boolean } | null {
  const reason = providers.grokReasonOf(code);
  if (!reason) return null;
  return { text: grokWords(`no.${reason}`), ways: WAYS[reason].map((way) => ({ way, label: grokWords(`do.${way}`) })), again: AGAIN.has(reason) };
}
