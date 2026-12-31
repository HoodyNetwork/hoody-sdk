// The evidence a model choice is judged against: one read of the computer's catalogue
// (providers, models, the ready list, and an older agent's credential probes), and the Claude Code read when the
// caller offers it, each a part that is loading, failed (settled) or ok, under one seq and one scope.
// Additive: catalogue() in call.ts stays while its other users remain.
import type { ClaudeSet } from '../agent/types';
import type { Ctx } from '../ctx';
import type { ProvidersApi } from './api';
import { catalogue, obj, probeSet, publicName } from './catalogue';
import type { AuthBody, Catalogue, Outcome, Settled } from './types';

/** Where evidence belongs: it is never shown or judged under another scope. */
export interface Scope {
  account: string;
  realm: string;
  /** `${project}|${container}|${server_name}`: the target the reads went to. */
  computer: string;
  gen: number;
  /** A random id per page load, so a stored gen never matches after a reload. */
  boot: string;
}

export interface Snapshot {
  at?: number;
  /** Providers with the rows available for this read. */
  cat: Catalogue;
  /** The ready read: ok (trusted), failed (an agent that reports status; ready withheld), legacy (no status: not trusted). */
  ready: 'ok' | 'failed' | 'legacy';
  /** With `ready: 'failed'`: that read's rejection, so a caller can show its details. */
  readyErr?: Outcome;
  /** The catalogue's identity for the search index: provider ids, prefixes and public labels, model specs and public labels. */
  sig: string;
}

export type Part<T> = { state: 'loading' } | { state: 'failed'; err: Outcome } | { state: 'ok'; value: T };

export interface Evidence {
  seq: number;
  scope: Scope;
  at: number;
  /** When its read began (epoch ms): what happened after that it may not know. Absent where the caller made it from other reads. */
  from?: number;
  /** failed = the providers or models read failed (settled), never "loading". */
  catalogue: Part<Snapshot>;
  /** Only when the caller offers Claude Code. */
  claude: Part<ClaudeSet> | null;
}

const randomId = (): string => {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
};
/** This page load's id (Scope.boot). */
export const BOOT = randomId();

/** The scope of a read that starts now, from its captured context (core/ctx.ts capture). */
export function scopeOf(ctx: Ctx, boot = BOOT): Scope {
  const t = ctx.target;
  return {
    account: ctx.account ?? '',
    realm: ctx.realm,
    computer: t ? `${t.project.id}|${t.container.id}|${t.container.server_name ?? ''}` : '',
    gen: ctx.gen,
    boot,
  };
}

/** Compares the scopes of two provider reads. */
export function sameScope(a: Scope | null | undefined, b: Scope | null | undefined): boolean {
  return !!a && !!b && a.account === b.account && a.realm === b.realm && a.computer === b.computer && a.gen === b.gen && a.boot === b.boot;
}

/** FNV-1a over the indexed fields, in catalogue order: a rename or a different set of rows changes it. */
export function catalogueSig(cat: Catalogue): string {
  let h = 0x811c9dc5;
  const add = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x1f;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  for (const id of Object.keys(cat.byId)) {
    const p = cat.byId[id]!;
    add(p.id);
    add(p.prefix);
    add(p.label === null ? '' : publicName(p.label, p.id));
  }
  for (const m of cat.models) {
    add(m.spec);
    add(publicName(m.display_name, m.spec));
  }
  return `${cat.models.length}:${h.toString(16)}`;
}

export type CatalogueReader = Pick<ProvidersApi, 'providers' | 'auth' | 'model'> & Required<Pick<ProvidersApi, 'models'>> & {
  shared?: (wanted: readonly string[], floor: number) => Promise<Part<Snapshot>>;
  /** With `shared`: whether /providers has answered in the read that is out. */
  answered?: () => boolean;
};

/** The AI page also needs every unconnected model. An older agent cannot filter by readiness. */
export async function readCatalogue(api: CatalogueReader, wanted: readonly string[] = [], mode: number | 'full' = 0): Promise<Part<Snapshot>> {
  if (mode !== 'full' && api.shared) return api.shared(wanted, mode);
  const [p, r, all] = await Promise.all([api.providers(), api.models({ ready: true }), mode === 'full' ? api.models() : undefined]);
  if (!p.ok) return { state: 'failed', err: p.err };
  if (all && !all.ok) return { state: 'failed', err: all.err };
  const ready = r.ok ? r.body : undefined;
  const base = catalogue({ providers: p.body, models: all ? all.body : ready, ready });
  if (base.am1) {
    if (!all) {
      base.gone = new Set();
      base.more = (provider, fresh) => api.models(provider ? { provider } : {}, fresh);
      // A new pair also checks missing models again.
      const single = api.model;
      if (single) {
        const singles = new Map<string, Promise<Settled<unknown>>>();
        base.model = (spec) => {
          const answer = singles.get(spec) ?? single(spec);
          singles.set(spec, answer);
          return answer;
        };
      }
    }
    return { state: 'ok', value: { cat: base, ...(r.ok ? { ready: 'ok' as const } : { ready: 'failed' as const, readyErr: r.err }), sig: catalogueSig(base) } };
  }
  const m = all ?? await api.models();
  if (!m.ok) return { state: 'failed', err: m.err };
  const legacy = catalogue({ providers: p.body, models: m.body });
  const auth: Record<string, AuthBody> = {};
  await Promise.all(
    probeSet(legacy, wanted).map(async (id) => {
      const a = await api.auth(id);
      if (a.ok && obj(a.body)) auth[id] = a.body as AuthBody;
    }),
  );
  const cat = { ...legacy, auth };
  return { state: 'ok', value: { cat, ready: 'legacy', sig: catalogueSig(cat) } };
}
