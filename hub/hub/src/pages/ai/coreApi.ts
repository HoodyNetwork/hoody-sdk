// The real Api: the provider calls come from @core's providers, the terminal calls from @core's plan, and every other call
// is one declared route sent the same way, through core's api() (admission, realm rules, change outcomes, secret
// scrubbing). Never rejects: an answer is {ok, body} or {ok:false, err} with a normalised Outcome. Reads are always fresh
// (core keeps no cache here); a change is sent once.
import { capture, plan, providers, type CallInput, type Route } from '@core';
import type { Api } from './api';
import { routes } from './routes';

// The provider reads and changes (and the settling call) are @core's providers.
const { call } = providers;

/** The terminal's output read (core/plan/terminal.ts): its last RAW_TAIL lines, at most RAW_BYTES. */
export const { RAW_BYTES, RAW_TAIL, rawFailure } = plan;

const realmOf = (realm: string | null): { realm?: string } => (realm === null ? {} : { realm });

export function coreApi(): Api {
  const read = (route: Route, input: CallInput = {}) => call(route, input, false);
  const write = (route: Route, input: CallInput = {}) => call(route, input, true);
  // The choosers' kept lists hold a custom provider's models, too.
  const change = (route: Route, input: CallInput) => providers.changingModels(capture(), () => write(route, input));
  return {
    ...providers.providersApi(),
    stepOn: (ctx) => providers.providersApi(ctx.target ?? undefined, { ctx }),
    agents: (realm) => read(routes.agents, { realm }),
    bots: (realm) => read(routes.bots, { realm }),
    acp: (realm) => read(routes.acp, { realm }),
    acpDefault: (realm) => read(routes.acpDefault, { realm }),
    jev: (realm) => read(routes.jev, realmOf(realm)),
    jevModels: () => read(routes.jevModels),

    customCreate: (body, idem) => change(routes.customCreate, { body, idem }),
    customPatch: (pid, body) => change(routes.customPatch, { params: { pid }, body }),
    customDelete: (pid) => change(routes.customDelete, { params: { pid } }),
    agentModel: (realm, agent, model) => write(routes.agentModel, { params: { name: agent }, body: { model }, realm }),
    acpEnabled: (realm, enabled) => write(routes.acpEnabled, { body: { enabled }, realm }),
    acpAgyEnabled: (realm, enabled) => write(routes.acpAgyEnabled, { body: { enabled }, realm }),
    acpDefaultPut: (realm, agent) => write(routes.acpDefaultPut, { body: { delegated_agent: agent }, realm }),
    acpModelPut: (realm, agent, model, effort) => write(routes.acpModelPut, { params: { agent }, body: { model, effort }, realm }),
    jevPut: (realm, _guard, body) => write(routes.jevPut, { body, ...realmOf(realm) }),

    ...plan.termApi(),
    termOn: plan.termOn,
  };
}
