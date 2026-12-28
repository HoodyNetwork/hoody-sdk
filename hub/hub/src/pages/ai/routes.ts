// Every request the AI models page may send, declared once with core's defineRoute (the page's
// allow-list). Agent routes go to the computer's agent; the terminal routes (@core's plan) go to a
// Hoody Kit program on the computer (index 0 reads, a setup terminal's own host sends).
import { botsListRoute, defineRoute, plan, providers } from '@core';

const PAGE = ['page', 'limit'] as const;
const P = '/providers/:pid';

export const routes = {
  // The provider and model routes are @core's, and so are a plan's sign-in and its switch; the page adds its own.
  ...providers.providerRoutes,
  ...plan.planRoutes,
  customCreate: defineRoute({ method: 'POST', path: '/providers', scope: 'agent', realm: 'none', body: ['id', 'model_prefix', 'display_name', 'wire_format', 'base_url', 'models'], idem: true }),
  customPatch: defineRoute({ method: 'PATCH', path: P, scope: 'agent', realm: 'none', body: ['display_name', 'wire_format', 'base_url', 'models'] }),
  customDelete: defineRoute({ method: 'DELETE', path: P, scope: 'agent', realm: 'none' }),
  usage: defineRoute({ method: 'GET', path: '/usage/by-model', scope: 'agent', realm: 'none', query: ['since'] }),
  jev: defineRoute({ method: 'GET', path: '/jev/settings', scope: 'agent', realm: 'opt' }),
  jevPut: defineRoute({ method: 'PUT', path: '/jev/settings', scope: 'agent', realm: 'opt', body: ['enabled', 'model'] }),
  jevModels: defineRoute({ method: 'GET', path: '/jev/models', scope: 'agent', realm: 'none' }),
  agents: defineRoute({ method: 'GET', path: '/agents', scope: 'agent', realm: 'realm', query: PAGE }),
  agentModel: defineRoute({ method: 'PATCH', path: '/agents/:name/model', scope: 'agent', realm: 'realm', body: ['model'] }),
  agentEffort: defineRoute({ method: 'PATCH', path: '/agents/:name/effort', scope: 'agent', realm: 'realm', body: ['effort'] }),
  // One model by its spec, whose parts are path segments of their own: "openai/gpt-5", or a gateway's "openrouter/openai/gpt-5".
  modelOfTwo: defineRoute({ method: 'GET', path: '/models/:provider/:model', scope: 'agent', realm: 'none' }),
  modelOfThree: defineRoute({ method: 'GET', path: '/models/:provider/:maker/:model', scope: 'agent', realm: 'none' }),
  acpDefault: defineRoute({ method: 'GET', path: '/acp/default', scope: 'agent', realm: 'realm' }),
  acpDefaultPut: defineRoute({ method: 'PUT', path: '/acp/default', scope: 'agent', realm: 'realm', body: ['delegated_agent'] }),
  acpModelPut: defineRoute({ method: 'PUT', path: '/acp/agents/:agent/model', scope: 'agent', realm: 'realm', body: ['model', 'effort'] }),
  bots: botsListRoute,
} as const;
