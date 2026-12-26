// Whether the person has mended, in Settings, what a Feed stands still for. The agent does not look again by itself: it goes on
// when somebody says so, and that is offered only once the cause is gone. The sign-in that is there again is asked for where
// the line is made (Run.tsx useBackAgain), a time that is past in Lines.tsx.
import { useState } from 'react';
import { useModelChoices } from './data';
import { offers } from './models';
import { wasInVain } from './tried';
import type { Feed } from './types';

export function useMended(feed: Feed): boolean {
  const { problem, settings: { models, limit, limitUsd }, today } = feed;
  const code = problem?.code;
  const { data } = useModelChoices(code === 'feed_model_missing');
  // What can mend it, as it stood when the problem was first seen here. The agent does not say which model or which limit it
  // stopped at, so only a change tells. After a reload nothing is known of a change before it; the line then asks for one again.
  const set = JSON.stringify([models && [models.questions, models.work, models.repair], ...(code === 'daily_limit' ? [limit, limitUsd] : [])]);
  const key = problem ? `${problem.code} ${problem.until ?? ''} ${problem.at}` : '';
  const [first, setFirst] = useState({ key, set });
  if (first.key !== key) setFirst({ key, set });
  if (!problem || first.key !== key) return false;
  if (code === 'used_up') return first.set !== set;
  // Without a limit there is none to keep, whatever the model costs.
  if (code === 'daily_limit') return today.limitUsd === null || first.set !== set;
  if (code === 'feed_model_missing') return !wasInVain(feed) && models !== null && offers(data ?? [], models.questions) && offers(data ?? [], models.work);
  return false;
}
