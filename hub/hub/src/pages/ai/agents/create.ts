import { defineRoute, isRecord, type LiveChange, type Target } from '@core';

export interface AgentDraft {
  name: string;
  description: string;
  instructions: string;
  model: string;
  /** How hard that model thinks; '' is its own setting. */
  effort: string;
  tools: string;
}

export const agentNameValid = (name: string): boolean => /^[a-z0-9][a-z0-9_-]{0,127}$/.test(name);

export function agentCreateBody(draft: AgentDraft) {
  const description = draft.description.trim();
  const model = draft.model.trim();
  const tools = [...new Set(draft.tools.split(/[,\s、，،]+/).filter(Boolean))];
  return {
    name: draft.name.trim(),
    frontmatter: {
      ...(description ? { description } : {}),
      ...(model ? { model } : {}),
      ...(model && draft.effort ? { effort: draft.effort } : {}),
      ...(tools.length ? { tools } : {}),
    },
    system_prompt: draft.instructions.trim(),
  };
}

export interface AgentCreate {
  target: Target;
  realm: string;
  name: string;
  body?: ReturnType<typeof agentCreateBody>;
}

export const AGENT_CREATE_LOCK = 'agent.create';

export const agentCreateRoute = defineRoute({
  method: 'POST',
  path: '/agents',
  scope: 'agent',
  realm: 'realm',
  body: ['name', 'frontmatter', 'system_prompt'],
});

export function agentCreated(raw: unknown, name: string): boolean {
  return isRecord(raw) && raw.status === 'ok' && typeof raw.path === 'string' &&
    raw.path.startsWith('/') && raw.path.endsWith(`/${name}.md`) &&
    !('error' in raw) && (raw.is_error === undefined || raw.is_error === false);
}

export const agentCreateChange: LiveChange<AgentCreate> = {
  route: agentCreateRoute,
  input: ({ target, realm, body }) => ({ target, realm, body }),
  reads: ['list'],
  lock: AGENT_CREATE_LOCK,
  explicitRealm: true,
  lockKey: ({ target }) => ({ computer: target.container.id }),
  identity: ({ target, realm, name }) => ({ computer: target.container.id, realm, name }),
  settles: (raw, { name }) => agentCreated(raw, name),
};
