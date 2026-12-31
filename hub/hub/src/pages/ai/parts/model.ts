// The page's one read model: every section's projection from the reads, each with its own load state so
// one failing read leaves the other sections drawn.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { capture, plan, providers, useCore, type Ctx, type Target } from '@core';
import { usePlanJob, usePlanStep, usePlanView } from '@kit';
import { parseAcpAgents } from '../acp';
import { agentsOf, type AgentRow } from '../agents/logic';
import { GONE } from '../api';
import { planDefaultOf, type PlanDefault } from '../planDefault';
import { askedAtOf, useAiApi, useBundleSource, useComputer, usePageReads, type Query } from '../data';
import {
  accountsOf, agyOf, botList, cap, CAPS, checkerOf, claudeHead, claudeOf, defaults, helperBackend, guarded, headline, list, ownModelBots, parseVersion, problemOf, realmOf, rows, usable,
  type Account,
} from '../logic';
import type { Antigravity, Catalogue, ClaudeCode, Checker, Defaults, Model, Obj, Outcome, Settled } from '../types';

export type Load = 'loading' | 'error' | 'ok';

/**
 * A page read as a settled answer. `acp` (GET /acp/agents): a 404 keeps the code `unknown_agent` only when that is the code
 * the agent itself sent (an agent with no Claude Code), which claudeOf reads as "not available on this computer". Every
 * other 404 there (a realm the agent's login does not serve answers `not_found`; a missing route has no code) stays a
 * plain failed read: Claude Code's state is then unknown with Try again, never "not available", and the connect drawer
 * keeps offering the Claude plan.
 */
export function settled(q: Pick<Query, 'isPending' | 'error' | 'data'>, acp = false): Settled<unknown> | null {
  if (q.isPending) return null;
  if (q.error) {
    const e = q.error as { kind?: string; code?: unknown };
    const k = e.kind;
    const said = typeof e.code === 'string' ? e.code.toLowerCase() : '';
    const code = k === 'not_found' ? (acp && said === 'unknown_agent' ? 'unknown_agent' : 'not_found') : k === 'forbidden' ? 'forbidden' : '';
    return { ok: false, err: { kind: k === 'network' || k === 'server' ? 'pending' : 'failed', code, status: k === 'not_found' ? 404 : k === 'forbidden' ? 403 : 0, retryAfter: null, details: {} } };
  }
  return q.data === undefined ? { ok: false, err: GONE } : { ok: true, body: q.data };
}

/**
 * "Use your Claude plan" is offered beside Anthropic's API key (the connect drawer, and the model choosers of this page):
 * wherever the computer's agent answers for Claude Code. A read that failed still offers it (the plan step shows what the
 * read says), and so does one that has not answered yet, so a drawer opened by a link before that read lands opens on the
 * plan. Only an agent that says it has no Claude Code ('unavailable') takes it away. Without a computer or a realm
 * nothing is read (no Claude Code state at all), so nothing is offered.
 */
export function claudePlanOf(m: Pick<AiModel, 'computer' | 'realm' | 'claude' | 'loads'>): boolean {
  if (m.claude) return m.claude.state !== 'unavailable';
  return !!m.computer && m.realm !== null && m.loads.claude === 'loading';
}

const load = (...qs: Array<Query>): Load => (qs.some((q) => q.isPending) ? 'loading' : qs.some((q) => q.error) ? 'error' : 'ok');

export interface AiModel {
  computer: { id: string; name: string } | null;
  /** The computer the catalogue bundle reads (null: none). */
  target: Target | null;
  /** The bundle's snapshot and when it answered, or the failed run's outcome with no snapshot held (evidenceOfAi). `ended`: when its
   *  last run ended, answered or failed, for what is read again beside it. */
  bundle: { snap: providers.Snapshot | null; at: number; err: Outcome | null; refreshFailed: boolean; ended: number };
  /** The bundle's reader for one read bound to `ctx`: the model chooser reads through it (useModelCatalogue `reads`). */
  readerFor: (t: Target, ctx: Ctx) => providers.CatalogueReader;
  realm: string | null;
  /** The computer's realms as its record proves them (../data Computer); null: not told, never no realm. */
  realmIds: string[] | null;
  caps: Record<string, boolean>;
  cat: Catalogue | null;
  models: Model[];
  /** Every model a setting can name, ensembles included (the Bots' default may be one): names and tags only. */
  named: Model[];
  defaults: Defaults | null;
  accounts: Account[] | null;
  bots: Obj[] | null;
  claude: ClaudeCode | null;
  /** Antigravity on the computer, from the same GET /acp/agents read (agyOf); null while it loads or with no realm. */
  antigravity?: Antigravity | null;
  acpDefaultCap: boolean;
  /** The default agent's own stored model, where the agent says it (planDefault.ts); null or absent: it does not. */
  planDefault?: PlanDefault | null;
  /** The agent new chats start with, as its own page shows it; null or absent: none is set, or the list does not say. */
  helperAgent?: AgentRow | null;
  checker: Checker | null;
  checkerChoices: unknown;
  guarded: Record<string, number>;
  /** What it uses now, with the words given for the computer in it. */
  summary: ((computer: string) => string) | null;
  problem: ReturnType<typeof problemOf>;
  /** `version`: the read `caps` comes from (what the computer's agent can do); while it loads, `caps` is empty and says nothing. */
  loads: { catalogue: Load; defaults: Load; accounts: Load; claude: Load; checker: Load; bots: Load; version?: Load };
  firstLoad: boolean;
  reload: () => void;
}

/** A signal that never aborts: the chooser's reads end with their visit (useModelCatalogue drops a stale answer). */
const NEVER = new AbortController().signal;

/**
 * The page's catalogue bundle as the model picker's evidence (evidenceOfAi), for the Connect directory: no
 * second read. The scope is today's for the bundle's computer; null while the bundle has not answered or with no
 * computer.
 */
export function evidenceOfAi(m: Pick<AiModel, 'target' | 'bundle'>): providers.Evidence | null {
  if (!m.target) return null;
  const { snap, at, err } = m.bundle;
  const scope = providers.scopeOf(capture(m.target));
  if (snap) return { seq: at, scope, at, catalogue: { state: 'ok', value: snap }, claude: null };
  if (err) return { seq: at, scope, at, catalogue: { state: 'failed', err }, claude: null };
  return null;
}

export function useAiModel(): AiModel {
  const r = usePageReads();
  const comp = useComputer();
  const api = useAiApi();
  // The catalogue is one bundle per computer (core's useCatalogueBundle: providers, models, the ready list and the
  // probes from one run); the page reads only the bundle.
  // Each run reads its own computer (the key's), never whichever is current when a read starts.
  const src = useBundleSource(api, comp.data?.id ?? null);
  const bundle = providers.useCatalogueBundle(src.computer, src.readerFor);
  const shown = bundle.data ?? null;
  const core = useCore();
  const readerFor = src.readerFor;
  // Reload asks the reads of the latest render, each behind its own gate (a read held back stays held back), and
  // the catalogue bundle again.
  const latest = useRef({ r, comp, bundle });
  useEffect(() => {
    latest.current = { r, comp, bundle };
  });
  const reload = useCallback(() => {
    for (const q of Object.values(latest.current.r)) void q.refetch();
    if (latest.current.comp.data) void latest.current.bundle.refetch();
    void latest.current.comp.refetch();
  }, []);
  // A plan that was signed in to here a moment ago: the page's own answer may not know of it yet, and says "sign in" no more.
  const planRealm = comp.data ? realmOf(comp.data.realmIds ?? null, comp.data.selectedRealm ?? null) : null;
  const claudeHere = usePlanHere('claude', planRealm === null ? null : src.computer, planRealm ?? '', r.acp);
  const agyHere = usePlanHere('antigravity', planRealm === null ? null : src.computer, planRealm ?? '', r.acp);
  const doneAt = Math.max(claudeHere ?? 0, agyHere ?? 0);
  const readFor = useRef(doneAt);
  useEffect(() => {
    if (doneAt > readFor.current) reload();
    readFor.current = doneAt;
  }, [doneAt, reload]);
  return useMemo<AiModel>(() => {
    const caps = parseVersion(r.version.data);
    // Not told (no computer, or a record that proves no realm list) stays null: realmOf never reads it as Global.
    const realmIds = comp.data?.realmIds ?? null;
    const realm = realmOf(realmIds, comp.data?.selectedRealm ?? null);
    const cat = shown ? shown.snap.cat : null;
    // The catalogue: loading until this computer's bundle answers; a failed run shows its error unless an earlier
    // bundle of the computer is held (the evidence stays, with its age).
    const catState: Load = cat ? 'ok' : bundle.isError ? 'error' : 'loading';
    const catLoad = (...qs: Query[]): Load => (catState !== 'ok' ? catState : load(...qs));
    const models = cat ? list(cat, 'worker', null) : [];
    const named = cat ? list(cat, 'bot', null) : [];
    const agentRows = r.agents.data ? rows(r.agents.data, 'agents') : null;
    const d = agentRows ? defaults(agentRows) : null;
    const botRowsAll = r.bots.data ? botList(r.bots.data) : null;
    const acpDefaultCap = cap(caps, CAPS.acpDefault);
    const here = !!comp.data && realm !== null;
    const claudeSaid = !here || r.acp.isPending ? null : claudeOf(settled(r.acp, true), acpDefaultCap ? settled(r.acpDefault) : null);
    const claude = claudeSaid && claudeHere !== null ? plan.signedInHere(claudeSaid) : claudeSaid;
    const agySaid = !here || r.acp.isPending ? null : agyOf(settled(r.acp, true), acpDefaultCap ? settled(r.acpDefault) : null);
    const antigravity = agySaid && agyHere !== null ? plan.signedInHere(agySaid) : agySaid;
    const checker = !here || r.jev.isPending ? null : checkerOf(settled(r.jev), { realm, realmSettings: cap(caps, CAPS.jevRealm) });
    const u = d ? usable(d, cat, claude, antigravity) : null;
    const computer = comp.data ? { id: comp.data.id, name: comp.data.name } : null;
    const accounts = cat && shown ? accountsOf(models, shown.providers) : null;
    const failed = bundle.error instanceof providers.CatalogueFailed ? bundle.error.err : bundle.isError ? GONE : null;
    return {
      computer,
      target: src.computer,
      // A held snapshot keeps its own time (its age shows); a later failed refresh is marked, never dropped.
      bundle: { snap: shown ? shown.snap : null, at: shown ? bundle.dataUpdatedAt : bundle.errorUpdatedAt, err: shown ? null : failed, refreshFailed: !!shown && bundle.isError, ended: Math.max(bundle.dataUpdatedAt, bundle.errorUpdatedAt) },
      readerFor: (_t: Target, ctx: Ctx) => readerFor({ ctx, signal: NEVER }),
      realm,
      realmIds,
      caps,
      cat,
      models,
      named,
      defaults: d,
      accounts,
      bots: botRowsAll,
      claude,
      antigravity,
      acpDefaultCap,
      planDefault: here && acpDefaultCap ? planDefaultOf(settled(r.acpDefault), settled(r.acp, true)) : null,
      helperAgent: here && r.agents.data ? agentsOf(r.agents.data)?.find((a) => a.isDefault) ?? null : null,
      checker,
      checkerChoices: r.jevModels.data ?? null,
      guarded: botRowsAll ? guarded(botRowsAll) : {},
      summary: d && cat ? (computer) => headline({ ...d, ...(claude ? { helperBackend: helperBackend(claude, antigravity) } : {}) }, models, computer, claudeHead(claude) === 'unready', claudeHead(antigravity) === 'unready', ownModelBots(d, botRowsAll)) : null,
      problem: u && d ? problemOf(u, d, models) : null,
      loads: {
        catalogue: catLoad(),
        defaults: catLoad(r.agents),
        accounts: catLoad(),
        // An answer the parser cannot read is an error with Retry (the section's load failure), never "unavailable".
        claude: r.acp.isSuccess && parseAcpAgents(r.acp.data) === null ? 'error' : load(r.acp),
        checker: load(r.jev),
        bots: load(r.bots),
        version: load(r.version),
      },
      firstLoad: comp.isPending || (!!comp.data && bundle.isPending) || r.agents.isPending,
      reload,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, bundle.isError, bundle.isPending, bundle.error, bundle.dataUpdatedAt, bundle.errorUpdatedAt, src.computer, readerFor, core.account, core.realm, core.gen, r.version.data, r.agents.data, r.bots.data, r.acp.data, r.acpDefault.data, r.jev.data, r.jevModels.data, comp.data, r.agents.status, r.bots.status, r.acp.status, r.jev.status, r.acpDefault.status, r.version.status,
    // A read that stops or starts waiting (the computer cleared or picked mid-load) keeps its data and status.
    comp.isPending, r.version.isPending,r.agents.isPending, r.bots.isPending, r.acp.isPending, r.jev.isPending, reload,
    // The errors settled() reads: a later failure of another kind (a 404 unknown_agent, then a 502) changes what is shown
    // while the status stays 'error' and the data stays as it was.
    r.acp.error, r.acpDefault.error, r.jev.error, claudeHere, agyHere]);
}

/** When the person signed in to this plan here (epoch ms), while that stands; null without one. The plans are read again until the page's
 *  own answer knows of it (kit usePlanStep), and one asked long enough after that says otherwise ends it (kit usePlanView). */
function usePlanHere(member: plan.PlanMember, target: Target | null, realm: string, acp: Query): number | null {
  const cc = target !== null && acp.data !== undefined && !acp.error ? plan.planOf({ ok: true, body: acp.data }, member) : null;
  const can = cc ? plan.planAnswers(cc) : null;
  const view = usePlanView(usePlanJob(member, target, realm), cc ? { from: askedAtOf(acp.data), can } : null);
  const here = view?.at === 'done' ? view.doneAt : null;
  usePlanStep({ member: here !== null && cc !== null && can === false ? member : null, view, known: false, models: true, read: () => void acp.refetch() });
  return here;
}
