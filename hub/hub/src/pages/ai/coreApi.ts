// The real Api: the provider calls come from @core's providers, and every other call is one declared route
// sent the same way, through core's api() (admission, realm rules, change outcomes, secret scrubbing). Never
// rejects: an answer is {ok, body} or {ok:false, err} with a normalised Outcome. Reads are always fresh (core
// keeps no cache here); a change is sent once.
import { capture, download, outcomeOf, providers, type CallInput, type Route } from '@core';
import { GONE, type Api, type TermApi, type TermOwned } from './api';
import type { Settled } from './types';
import { routes } from './routes';

// Index 0 of the terminal routes: the computer's own terminal program, read from without a setup terminal.
const IDX = 0;
// The provider reads and changes (and the settling call) are @core's providers.
const { call } = providers;

/** The terminal's output read: its last RAW_TAIL lines, at most RAW_BYTES (a longer answer is not read). */
export const RAW_TAIL = 400;
export const RAW_BYTES = 1 << 20;

/** The terminal's own byte output as text. The terminal answers bytes, not JSON, so the read goes through core's
 *  download leg (the same admission, a byte bound) and settles like every other call: never rejects, stale is GONE. */
/** A raw read that did not answer, as a settled refusal. A context that ended is stale whether the read had left or
 *  not (core files one that had not as not sent, with `stale` set): the link watch stops on it. */
export function rawFailure(e: unknown): Settled<string> {
  const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
  const kind = outcomeOf(e, false);
  if (kind === 'stale' || x.stale === true) return { ok: false, err: GONE };
  return { ok: false, err: { kind, code: typeof x.code === 'string' ? x.code.toLowerCase() : '', status: typeof x.status === 'number' ? x.status : 0, retryAfter: null, details: {} } };
}

async function rawText(route: Route, input: CallInput): Promise<Settled<string>> {
  try {
    const d = await download(route, { ...(input as CallInput<never>), maxBytes: RAW_BYTES });
    return { ok: true, body: await new Blob(d.parts).text() };
  } catch (e) {
    return rawFailure(e);
  }
}

const realmOf = (realm: string | null): { realm?: string } => (realm === null ? {} : { realm });

export function coreApi(): Api {
  const read = (route: Route, input: CallInput = {}) => call(route, input, false);
  const write = (route: Route, input: CallInput = {}) => call(route, input, true);
  const at = (o: TermOwned) => ({ index: o.n });
  // The terminal calls. With `target` each goes to that computer; without, to the one core shows when it is sent.
  const term = (target?: CallInput['target']): TermApi => {
    const on = (input: CallInput): CallInput => (target ? { ...input, target } : input);
    return {
      termCaps: () => read(routes.termCaps, on({ index: IDX })),
      termSessions: () => read(routes.termSessions, on({ index: IDX })),
      termCreate: (n, user) => write(routes.termCreate, on({ index: n, query: { terminal_id: n }, body: { terminal_id: n, exclusive: true, user, wait_until_display: false } })),
      termWait: (o) => write(routes.termWait, on({ ...at(o), body: { mode: 'stable', debounce_ms: 500, timeout_ms: 8000 } })),
      termWrite: (o, input, enter = true) => write(routes.termWrite, on({ ...at(o), body: { input, enter } })),
      termRaw: (o, signal) => rawText(routes.termRaw, on({ ...at(o), query: { terminal_id: o.n, format: 'text', tail: RAW_TAIL }, ...(signal ? { signal } : {}) })),
      termDelete: (o) => write(routes.termDelete, on({ ...at(o), params: { n: o.n }, query: { incarnation: o.inc } })),
    };
  };
  return {
    ...providers.providersApi(),
    agents: (realm) => read(routes.agents, { realm }),
    bots: (realm) => read(routes.bots, { realm }),
    acp: (realm) => read(routes.acp, { realm }),
    acpDefault: (realm) => read(routes.acpDefault, { realm }),
    jev: (realm) => read(routes.jev, realmOf(realm)),
    jevModels: () => read(routes.jevModels),

    customCreate: (body, idem) => write(routes.customCreate, { body, idem }),
    customPatch: (pid, body) => write(routes.customPatch, { params: { pid }, body }),
    customDelete: (pid) => write(routes.customDelete, { params: { pid } }),
    agentModel: (realm, agent, model) => write(routes.agentModel, { params: { name: agent }, body: { model }, realm }),
    acpEnabled: (realm, enabled) => write(routes.acpEnabled, { body: { enabled }, realm }),
    acpAgyEnabled: (realm, enabled) => write(routes.acpAgyEnabled, { body: { enabled }, realm }),
    acpDefaultPut: (realm, agent) => write(routes.acpDefaultPut, { body: { delegated_agent: agent }, realm }),
    jevPut: (realm, _guard, body) => write(routes.jevPut, { body, ...realmOf(realm) }),

    ...term(),
    termOn: (target) => term(target ?? capture().target),
  };
}
