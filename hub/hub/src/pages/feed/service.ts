// Which AI service a Feed stands still for, where the page knows it: to say "Claude is used up" and not only "Your AI service".
import { useEffect } from 'react';
import { useModelChoices } from './data';
import { choiceFor, onlyVia } from './models';
import { noteRan, stoppedAtThese } from './tried';
import type { Feed, ModelChoice, Via } from './types';

/** null: not known. The agent names no service, so a guess is never made: every model of the Feed has to run on one sign-in, and the
 *  page has to know that it is this one. It knows that when it saw the Feed run on these very models before it stopped. Of a sign-in
 *  that is missing the agent's own list can say it as well: `choices`, where they were read. */
export function serviceOf(feed: Feed, choices: readonly ModelChoice[] | undefined, isBack: boolean): Exclude<Via, 'key'> | null {
  const { problem, settings: { models } } = feed;
  const via = models && onlyVia(models);
  if (!problem || !via) return null;
  if (stoppedAtThese(feed)) return via;
  if (problem.code !== 'signed_out' || !choices) return null;
  // Ready and refused all the same: the list does not say then which one is meant.
  const choice = choiceFor(choices, models.questions);
  return choice !== null && choice.ready === isBack ? via : null;
}

/** `isBack`: the line is about to say that the sign-in is there again. */
export function useService(feed: Feed, isBack: boolean): Exclude<Via, 'key'> | null {
  useEffect(() => { noteRan(feed); });
  const { data } = useModelChoices(feed.problem?.code === 'signed_out');
  return serviceOf(feed, data, isBack);
}
