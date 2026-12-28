// What the dashboard agent's session (agentSession.ts) takes from the Hub: the agent's capability, the models a chat can run
// with, the computer's newest designer chat and its record, and a design as a card. Loaded with the panel's live half only.
import {
  accountPref, agent, api, chatListRoutes, computerHandle, computersList, computersPageOf, defineRoute, isRealmOrGlobal, providers, queryClient, sessionsOf, versionRoute,
  type AccountPref, type Ctx, type Route,
} from '@core';
import { activeConversations, type StartAt } from '../../agent/conversationsActive';
import { catalogueLevels } from '../../agent/useChatThinking';
import { hubLanguage } from '../../lang';
import { connectionsFromBindings, type OwnConnections } from '../v3/connections';
import type { Place } from '../v3/draft';
import type { OwnEntry } from '../v3/tiles';
import { HUB_DESIGNER, HUB_DESIGNER_CAP, type DraftOfSession } from './agentDrafts';
import type { AgentDeps, NewestChat, Shown } from './agentSession';
import { refusalKeyOf } from './codes';
import type { Reading } from './loop';
import type { ConformNote, Line, ModelChoice } from './session';
import type { V3Proposal } from './v3adapter';
import type { CoreSeams } from './wiring.live';

/** The card's document of an agent's design: the read document, where it is shown and what stands behind its own data. */
export interface PlacedProposal { readonly proposal: V3Proposal; readonly place: Place; readonly connections: OwnConnections }
export const isPlaced = (v: unknown): v is PlacedProposal => typeof v === 'object' && v !== null && 'proposal' in v;

/** The reader and the words of a card (wiring.live.ts). */
export interface CardWords {
  read(text: string): Reading<V3Proposal>;
  summarize(p: V3Proposal): { name: string; reason: string; summary: readonly Line[] };
  conform(p: V3Proposal, place: Place): readonly ConformNote[];
}

/** One design of the agent as a card. It passes the Hub's own reader first, like any design that is previewed or kept. */
export function showDesign(d: DraftOfSession, words: CardWords): Shown {
  const r = words.read(JSON.stringify(d.document));
  if (!r.ok) return { ok: false, detail: { key: refusalKeyOf(r.code), vars: { path: r.path || '/' } } };
  const proposal = r.doc;
  const own = ((proposal.doc as { own?: unknown }).own ?? []) as readonly OwnEntry[];
  const doc: PlacedProposal = { proposal, place: d.place, connections: connectionsFromBindings(own, d.bindings) };
  const { name, reason, summary } = words.summarize(proposal);
  // Beside Home a design changes neither the menu nor the frame, so the card does not count them up.
  const lines = d.place === 'home' ? summary : summary.filter((l) => l.key.startsWith('summary.look'));
  return { ok: true, card: { doc, name, reason, summary: [{ key: `place.${d.place}` }, ...lines], notes: words.conform(proposal, d.place) } };
}

/** The one realm a chat of this computer starts in: the one at the top, else the computer's own; null when it has several. */
export function realmFor(shown: string, row: unknown): string | null {
  if (isRealmOrGlobal(shown)) return shown;
  const ids = (row as { realm_ids?: unknown } | undefined)?.realm_ids;
  if (!Array.isArray(ids) || !ids.every(isRealmOrGlobal)) return null;
  return ids.length === 0 ? 'global' : ids.length === 1 ? (ids[0] as string) : null;
}

/** The computer's row in the shell's own list, read from the cache and never fetched. */
function rowOf(id: string): Record<string, unknown> | undefined {
  try {
    const raw = queryClient.getQueryData(computersList.key(undefined));
    const rows: unknown = raw === undefined ? [] : computersPageOf(raw).rows;
    return Array.isArray(rows) ? rows.find((r: unknown): r is Record<string, unknown> => typeof r === 'object' && r !== null && (r as { id?: unknown }).id === id) : undefined;
  } catch {
    return undefined;
  }
}

function where(ctx: Ctx, name: string): StartAt | null {
  const t = ctx.target;
  if (!t) return null;
  const { id, server_name: server } = t.container;
  const realm = realmFor(ctx.realm, rowOf(id));
  return realm === null ? null : { computer: { project: t.project.id, id, name, ...(server ? { server } : {}) }, realm };
}

const target = (at: StartAt) => ({ project: { id: at.computer.project }, container: { id: at.computer.id, ...(at.computer.server ? { server_name: at.computer.server } : {}) } });

type RunsWith = 'hoody' | 'claude' | 'antigravity';
/** What New chat remembers of the person's own pick (hub_ai_new_v1): what runs the chat; null when they picked nothing. */
export function pickedBefore(raw: unknown): RunsWith | null {
  const p = (typeof raw === 'object' && raw !== null ? raw : {}) as { runsWith?: unknown; approvals?: unknown };
  if (p.approvals !== 'default' && p.approvals !== 'strict') return null;
  return p.runsWith === 'hoody' || p.runsWith === 'claude' || p.runsWith === 'antigravity' ? p.runsWith : null;
}
let newChatPick: AccountPref<RunsWith | null> | null = null;
let defaultRoute: Route | null = null;

/** A product's name, the same in every language; '' is Claude Code's own default model. */
const claudeName = (model: string): string => (model === '' ? 'Claude Code' : `Claude Code: ${model}`);

/** What the agent of this computer runs new chats with, as New chat asks it (null when it does not say), and whether it takes a
 *  thinking level with a chat. */
async function computerSays(ctx: Ctx, at: StartAt): Promise<{ runs: ReturnType<typeof agent.delegatedOf>; takesLevel: boolean }> {
  defaultRoute ??= defineRoute({ method: 'GET', path: '/acp/default', scope: 'agent', realm: 'realm' });
  let takesLevel = false;
  try {
    const caps = providers.parseVersion(await api(versionRoute, { ctx, target: target(at) }));
    takesLevel = providers.cap(caps, providers.CAPS.sessionEffort);
    const runs = providers.cap(caps, providers.CAPS.acpDefault) ? agent.delegatedOf(await api(defaultRoute, { ctx, target: target(at), realm: at.realm })) : null;
    return { runs, takesLevel };
  } catch {
    return { runs: null, takesLevel };
  }
}

/** The models a chat on this computer can run with: those that are ready, then Claude Code's when it is signed in there.
 *  `usual` marks the one New chat would take here: the person's own pick there, else the computer's default, else the free
 *  model. Antigravity does not run this agent: it is not offered, and as a pick it counts as none. */
export async function chatModels(ctx: Ctx, signal: AbortSignal, at: StartAt | null): Promise<readonly ModelChoice[]> {
  if (!ctx.target) return [];
  const [bundle, acp, says] = await Promise.all([
    providers.readBundle(providers.boundReader({ ctx, signal })),
    at ? agent.agentApi(target(at), at.realm).acp() : null,
    at ? computerSays(ctx, at) : null,
  ]);
  const levels = (of: readonly agent.Effort[]) => (says?.takesLevel && of.length > 0 ? { levels: of } : {});
  const names: providers.Names = { model: providers.FREE_NAME, provider: 'Hoody AI' };
  const own = providers.list(bundle.snap.cat, 'default', null, names).filter((m) => m.ready === 'ready').map((m): ModelChoice => ({ spec: m.spec, label: m.label, price: null, ...levels(catalogueLevels(bundle.snap.cat, m.spec)) }));
  const claude = agent.claudeSetOf(acp);
  const signedIn = acp?.ok === true && agent.acpRows(acp.body)?.find((r) => r.name === 'claude')?.logged_in === 'logged_in';
  const all = claude.state !== 'ready' || !signedIn ? own
    : [...own, ...[{ id: '', label: '' }, ...claude.models].map((m): ModelChoice => ({ spec: agent.claudeSpec(m.id), label: claudeName(m.label), price: null, ...levels(agent.claudeLevels(claude, m.id)) }))];
  newChatPick ??= accountPref('hub_ai_new_v1', pickedBefore);
  const pick = newChatPick.peek().value;
  const wanted = pick === null || pick === 'antigravity' ? says?.runs ?? null : pick;
  const usual = wanted === 'claude' && all.length > own.length ? agent.claudeSpec('') : providers.FREE;
  return all.map((m) => (m.spec === usual ? { ...m, usual: true as const } : m));
}

async function newest(at: StartAt, ctx: Ctx): Promise<NewestChat | null> {
  const raw = await api(chatListRoutes.sessions, { ctx, target: target(at), realm: at.realm, query: { limit: 50, page: 1, order: 'last_active' } });
  const row = sessionsOf(raw).sessions.find((s) => s.agent === HUB_DESIGNER && s.state !== 'closed');
  if (!row) return null;
  const has = agent.settingsOf(row.id, await agent.agentApi(target(at), at.realm).session(row.id), null);
  return { sid: row.id, spec: has?.model ?? null, level: has?.effort ?? null };
}

export function agentDeps(core: CoreSeams, words: CardWords): AgentDeps<Ctx> {
  const at = (ctx: Ctx): StartAt | null => where(ctx, core.nowComputer()?.name ?? '');
  return {
    captureCtx: core.captureCtx,
    alive: core.alive,
    identityEpoch: core.identityEpoch,
    watch: core.watch,
    nowComputer: core.nowComputer,
    where: at,
    account: (ctx) => ctx.account ?? '',
    handle: (a) => computerHandle(a.computer),
    provider: activeConversations,
    capable: async (ctx) => providers.cap(providers.parseVersion(await api(versionRoute, { ctx, target: ctx.target })), HUB_DESIGNER_CAP),
    models: (ctx, signal) => chatModels(ctx, signal, at(ctx)),
    // A start takes Claude's model as its whole spec, like New chat's; '' is Claude Code's own default.
    runsWith: (spec) => {
      const claude = agent.claudeModelOf(spec);
      return claude === null ? { model: spec } : { claude: { model: claude === '' ? '' : spec } };
    },
    newest: (ctx, a) => newest(a, ctx),
    setLevel: async (a, sid, level) => (await agent.saveField(agent.agentApi(target(a), a.realm), sid, { field: 'effort', value: level })).state === 'saved',
    record: async (_ctx, a, sid) => {
      const r = await agent.sessionApi(target(a)).turns(sid, a.realm);
      return r.ok ? r.body : null;
    },
    language: hubLanguage,
    show: (d) => showDesign(d, words),
    wait: (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
  };
}
