// An agent's card in the terminal: none is ever opened there (Thing.term.tsx), so what is said on it is never drawn.
import type * as Web from './agentThing';

export type { AgentFacts } from './agentThing';

const bare = ((a) => ({ kind: 'agent', name: a.name })) satisfies ReturnType<typeof Web.useAgentThing>;

/** Terminal useAgentThing: the name alone. */
export const useAgentThing: typeof Web.useAgentThing = () => bare;
