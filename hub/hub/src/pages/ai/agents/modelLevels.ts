// The thinking levels one model takes, for the page of an agent that is set to it: one small read of that model on the agent's
// computer (GET /models/<provider>/<model>), never the whole list of models. The spec's parts are separate path segments (a route
// parameter never holds a slash); a gateway's model has three ("openrouter/openai/gpt-5"). And how that page names a level.
import { agent, coreSource, isRecord, type Target } from '@core';
import { useLevelName, useStrings } from '@kit';
import { routes } from '../routes';
import { AGENT_EFFORTS, type AgentEffort } from './effortHold';
import strings from './strings.en.json';

/** A level the page offers: every one the agent takes but "adaptive", which only a file sets. */
export type Level = Exclude<AgentEffort, 'adaptive'>;
export const isLevel = (v: string): v is Level => v !== 'adaptive' && (AGENT_EFFORTS as readonly string[]).includes(v);

/** What an agent's file holds, by its name: a level as everywhere ('' the model's own setting), "adaptive", and any other word as it
 *  is written there. */
export function useEffortName(): (effort: string) => string {
  const t = useStrings(strings);
  const levelName = useLevelName();
  return (e) => (isLevel(e) ? levelName(e) : e === 'adaptive' ? t('effort.adaptive') : e);
}

/** What is known: the levels, lowest first (none: the model takes no level), null when this computer's agent does not say (an older
 *  one, a model it does not list, a read that failed), undefined while it is read. */
export type ModelLevels = readonly agent.Effort[] | null | undefined;

interface Of { target: Target; params: Readonly<Record<string, string>> }

/** The levels in that read's answer. */
export function levelsOf(raw: unknown): readonly agent.Effort[] | null {
  const model = isRecord(raw) && isRecord(raw.model) ? raw.model : null;
  const said = model && Array.isArray(model.efforts) ? (model.efforts as readonly unknown[]) : null;
  return said ? agent.EFFORTS.filter((e) => said.includes(e)) : null;
}

const source = coreSource('ai-model-levels', {
  reads: {
    two: { route: routes.modelOfTwo, input: (of?: Of) => of ?? {}, select: levelsOf },
    three: { route: routes.modelOfThree, input: (of?: Of) => of ?? {}, select: levelsOf },
  },
});

/** The levels of the model `spec` on `target` ('' or no computer: nothing is read and nothing is known). */
export function useModelLevels(target: Target | null, spec: string): ModelLevels {
  const [provider = '', second = '', third, ...more] = spec.split('/');
  const params: Of['params'] = third === undefined ? { provider, model: second } : { provider, maker: second, model: third };
  const of = target !== null && more.length === 0 && Object.values(params).every((x) => x !== '') ? { target, params } : undefined;
  const q = source.useQuery<readonly agent.Effort[] | null, Of | undefined>(third === undefined ? 'two' : 'three', of, { enabled: of !== undefined });
  if (!of || q.error) return null;
  return q.data;
}
