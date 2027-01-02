// The real ProvidersApi: every call is one declared route sent
// through core's api() (admission, realm rules, change outcomes, secret scrubbing). Never rejects: an answer is
// {ok, body} or {ok:false, err} with a normalised Outcome.
// A change is sent once.
import { api, outcomeOf } from '../api';
import { capture, type Ctx, type Target } from '../ctx';
import type { CallInput, Route } from '../routes';
import { GONE, type ProvidersApi } from './api';
import { obj } from './catalogue';
import { readCatalogue, type CatalogueReader } from './read';
import { catalogueAnswered, changingModels, invalidateModels, modelReadFloor, sharedCatalogue, sharedModels, sharedReady } from './shared';
import { nestedModel, providerRoutes as routes } from './routes';
import type { Outcome, Settled } from './types';

function normalise(e: unknown, change: boolean): Outcome {
  const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
  const kind = outcomeOf(e, change);
  const d = obj(x.details) ? x.details : {};
  const details: Outcome['details'] = {};
  for (const k of ['field', 'reason', 'definition', 'job_id'] as const) if (typeof d[k] === 'string') details[k] = d[k] as string;
  if (Array.isArray(d.efforts)) details.efforts = d.efforts.filter((e): e is string => typeof e === 'string');
  return {
    kind,
    code: typeof x.code === 'string' ? x.code.toLowerCase() : '',
    status: typeof x.status === 'number' ? x.status : 0,
    retryAfter: typeof x.retryAfter === 'number' ? x.retryAfter : null,
    details,
  };
}

// Core keeps a secret call's code only when the route lists it: on the key and sign-in routes a refusal the route
// does not list is named by its status alone. Only a definite refusal (kind 'failed') is named: a sent change's 503 is
// an unknown outcome (pending) whatever its body says, so no 503 is mapped (it would never apply, and "could not save"
// would claim more than is known).
const SECRET_STATUS: Record<string, Record<number, string>> = {
  'PUT /providers/:pid/auth/api-key': { 422: 'api_key_refused', 409: 'definition_changed' },
  'POST /providers/:pid/auth/oauth': { 409: 'oauth_in_progress' },
};

/** One declared route, settled. `change` marks a write: a lost answer is pending, never failed. */
export async function call<R>(route: Route<R, never> | Route, input: CallInput<never> | CallInput = {}, change = false): Promise<Settled<unknown>> {
  try {
    const body = await api(route as Route, input as CallInput);
    return { ok: true, body: body ?? {} };
  } catch (e) {
    const err = normalise(e, change);
    const by = SECRET_STATUS[`${(route as Route).method} ${(route as Route).path}`]?.[err.status];
    if (by && !err.code && err.kind === 'failed') err.code = by;
    return { ok: false, err: err.kind === 'stale' ? GONE : err };
  }
}

/** `target`: the computer every call of this Api goes to (default: the context's at each call). `bound`: a context
 *  every call is sent under (core's api() sends nothing once it is dead) and an abort signal for every call. */
export function providersApi(target?: Target, bound: { ctx?: Ctx; signal?: AbortSignal } = {}): ProvidersApi & CatalogueReader {
  const on = (input: CallInput): CallInput => ({
    ...input,
    ...(target ? { target } : {}),
    ...(bound.ctx ? { ctx: bound.ctx } : {}),
    ...(bound.signal ? { signal: bound.signal } : {}),
  });
  const read = (route: Route, input: CallInput = {}) => call(route, on(input), false);
  const context = (): Ctx => bound.ctx ? (target ? { ...bound.ctx, target } : bound.ctx) : capture(target);
  const write = (route: Route, input: CallInput = {}) => call(route, on(input), true);
  const change = (route: Route, input: CallInput) => changingModels(context(), () => write(route, input));
  const jobResult = async (route: Route, input: CallInput, cancel = false) => {
    const ctx = context();
    const result = await (cancel ? write : read)(route, input);
    if (!result.ok) invalidateModels(ctx);
    else if (obj(result.body) && result.body.state === 'complete') invalidateModels(ctx, input.params?.pid === 'openai' && (route === routes.oauthPoll || route === routes.oauthCancel));
    return result;
  };
  const readerFor = (get: typeof read): CatalogueReader => ({
    providers: () => get(routes.providers),
    auth: (pid) => get(routes.auth, { params: { pid } }),
    models: (query = {}) => {
      if (!query.ready || query.provider || bound.signal?.aborted) return get(routes.models, { query });
      const ctx = context();
      return sharedReady(ctx, () => call(routes.models, { target, ctx, query })) ?? get(routes.models, { query });
    },
    model: (spec) => {
      const parts = spec.split('/');
      const [provider, second, third] = parts;
      if (parts.length > 3 && spec.length <= 265) {
        const { route, params } = nestedModel(parts);
        return get(route, { params });
      }
      if (!provider || !second || parts.length > 3) return Promise.resolve({ ok: false, err: GONE });
      return third === undefined
        ? get(routes.modelOfTwo, { params: { provider, model: second } })
        : get(routes.modelOfThree, { params: { provider, maker: second, model: third } });
    },
  });
  const reader: CatalogueReader = {
    ...readerFor(read),
    shared: async (wanted, floor) => {
      const ctx = context();
      const stale = { state: 'failed', err: GONE } as const;
      if (bound.signal?.aborted) return stale;
      // Cancelling one reader must not cancel the other readers' requests.
      const part = await sharedCatalogue(ctx, floor, (answered) => {
        const api = readerFor((route, input) => call(route, { ...input, target, ctx }));
        return readCatalogue({
          ...api,
          providers: () => api.providers().finally(answered),
          models: (q, fresh) => q?.ready ? api.models(q) : sharedModels(ctx, q?.provider ?? '', () => api.models(q), fresh),
        }, wanted);
      });
      return bound.signal?.aborted ? stale : part;
    },
    answered: () => catalogueAnswered(context()),
  };
  return {
    ...reader,
    version: () => read(routes.version),
    provider: (pid) => read(routes.provider, { params: { pid } }),
    catalogue: async (wanted = [], fresh = false) => {
      const part = await readCatalogue(reader, wanted, fresh ? modelReadFloor() : 0);
      if (part.state !== 'ok') return { ok: false, err: part.state === 'failed' ? part.err : GONE };
      const snap = part.value;
      if (snap.ready === 'failed') return { ok: false, err: snap.readyErr ?? GONE };
      return { ok: true, body: snap.cat };
    },
    oauthPoll: (job, pid) => jobResult(routes.oauthPoll, { params: { pid, job } }),
    pkcePoll: (pid, job) => jobResult(routes.pkcePoll, { params: { pid, job } }),

    keyPut: async (pid, body) => {
      const r = await change(routes.keyPut, { params: { pid }, body });
      body.api_key = '';
      return r;
    },
    keyDelete: (pid) => change(routes.keyDelete, { params: { pid } }),
    authTest: (pid) => write(routes.authTest, { params: { pid } }),
    authDefault: (which, pid) => change(routes.authDefault, { params: { pid }, body: { default: which } }),
    oauthStart: (_another, idem, pid) => write(routes.oauthStart, { params: { pid }, body: { method: 'device_code' }, idem }),
    oauthCancel: (job, pid) => jobResult(routes.oauthCancel, { params: { pid, job } }, true),
    signOut: (pid) => change(routes.signOut, { params: { pid } }),
    pkceStart: (pid, idem) => write(routes.pkceStart, { params: { pid }, body: {}, idem }),
    pkceCode: async (pid, job, body) => {
      try {
        return await change(routes.pkceCode, { params: { pid, job }, body });
      } finally {
        body.code = '';
      }
    },
    pkceCancel: (pid, job) => jobResult(routes.pkceCancel, { params: { pid, job } }, true),
  };
}
