// usePlanNaming: a plan was chosen by its plain name ("Gemini") and can answer, and the person picks one of its models. An agent
// may name none yet: Google's models are first asked for after the sign-in, and stand in a later read. So the computer is read
// again for a while; until then nothing is chosen, saved or sent. When it still names none the list says so, and the person's
// next press on the plan's own row takes the model the plan chooses itself. No press, no model.
import { useEffect, useRef, useState } from 'react';
import { useNow } from '../useNow';
import { planAwaitsPick } from './planName';
import { scopeKey, type ModelCatalogue } from './useModelCatalogue';

/** How often the computer is read again for the models' names, and for how long. */
export const PLAN_NAMING = { everyMs: 2000, forMs: 20_000 };

/** `named`: its models stand in the list. `reading`: asked for again. `none`: it names none. */
export type PlanNaming = 'named' | 'reading' | 'none';

/** What a list says of a plan chosen by its plain name, in its caller's words. */
export const planPick = (name: string, naming: PlanNaming | null): { name: string; say: 'pick' | 'reading' | 'noneNamed' } | undefined =>
  (naming === null ? undefined : { name, say: naming === 'named' ? 'pick' : naming === 'reading' ? 'reading' : 'noneNamed' });

/** `spec`: the plan alone, while a model of it is to be picked, else null. `on`: the plan can answer. Null: nothing to say. */
export function usePlanNaming(mc: Pick<ModelCatalogue, 'evidence' | 'scope' | 'retry'>, spec: string | null, on: boolean): PlanNaming | null {
  const waits = spec !== null && on;
  const named = waits && planAwaitsPick(mc.evidence, spec);
  const key = waits && !named ? `${scopeKey(mc.scope)}|${spec}` : '';
  // The one that was read for long enough; signed out and in again, it is read for as long again.
  const [over, setOver] = useState('');
  if (spec !== null && !on && over !== '') setOver('');
  const retry = useRef(mc.retry);
  useEffect(() => { retry.current = mc.retry; });
  const reading = key !== '' && over !== key;
  const now = useNow(reading, PLAN_NAMING.everyMs);
  // What is read for since when, and when it was last read again.
  const turn = useRef({ key: '', since: 0, last: 0 });
  useEffect(() => {
    if (!reading) {
      turn.current = { key: '', since: 0, last: 0 };
      return;
    }
    const at = turn.current;
    if (at.key !== key) turn.current = { key, since: now, last: now };
    // The clock's first tick comes at once: it is no second read.
    else if (now - at.last < PLAN_NAMING.everyMs / 2) return;
    else if (now - at.since >= PLAN_NAMING.forMs) return setOver(key);
    else at.last = now;
    retry.current();
  }, [reading, key, now]);
  return named ? 'named' : key === '' ? null : reading ? 'reading' : 'none';
}
