// New chat's choices: what the person picks before the first message, the words each choice shows and the choice
// remembered for next time. Pure: no React, no requests.
//
// - Agent: Work on this computer (`general`), Just chat (`chat`) or another agent of the computer's list. Product-owned
//   agents (NEVER below) are never offered. What an agent can do is derived from its
//   effective tools (agents/tools.ts reachOf over GET /agents and GET /tools), never fixed text; a `chat` someone
//   changed says so.
// - Until the person picks an agent themselves, a new chat starts on the agent the computer's agent reports as its
//   configured default (General as shipped): it works on this computer.
// - Folder: home ('') or an absolute folder, fixed once the chat starts.
// - Approvals: Default or Strict. Runs with: a Hoody model (or one paid with a key), or a model of the person's own Claude or
//   Google plan. It follows from the one model picked, and it stays what was picked: a plan that cannot answer yet is said
//   (kit planStands), never swapped for a Hoody model here or anywhere: only the person does that ("Use Hoody Free this time").
// - Antigravity: its model is '' (Antigravity's own default) or `antigravity/<id>`, one of the models the computer's agent
//   lists for it (GET /acp/agents `antigravity.models`); nothing else is offered. How hard it thinks is '' (its own default,
//   nothing sent) or one of the efforts the agent lists (`antigravity.efforts`), sent as the create's thinking effort.
// - The model: a provider/model spec for Hoody models (default hoody-ai/hoody-free, never an Anthropic fallback); for Claude
//   `claude-code/<id>` from the computer's own list (claudeModelFor), '' only while the computer names none.
// - Remembered per account: the agent the person picked (none until they pick), approvals, runs with, and the picked model of a
//   plan (it comes back as exactly that model); never the folder or a Hoody model.
import { agent, plan, providers } from '@core';
import { utf8Bytes } from '@core/pure';
import { pathSplit } from '@kit/pure';
import type { StartAuto, StartOpts } from '@kit';
import type { AgentRow } from '../agents/logic';
import { changedChat, reachOf, type CatalogTool, type Reach } from '../agents/tools';
import type { Antigravity, ClaudeCode } from '../types';

export type AgentPick = { kind: 'chat' } | { kind: 'general' } | { kind: 'other'; name: string };
export type Approvals = 'default' | 'strict';
export type RunsWith = 'hoody' | 'claude' | 'antigravity';

export interface Choices {
  agent: AgentPick;
  /** '' = the home folder; else an absolute path; null = a typed path that is not a valid folder yet (nothing chosen). */
  folder: string | null;
  approvals: Approvals;
  runsWith: RunsWith;
  /** Hoody models: a provider/model spec. Claude Code: '' (its default) or a claude-code model spec. */
  model: string;
  /** Antigravity: how hard it thinks, one of the efforts the computer's agent lists for it; '' or absent: its own default
   *  (nothing is sent). Ignored for the other backends. */
  effort?: agent.AgyEffort | '';
  /** A Hoody model or Claude: how hard it thinks in this chat, one of the levels that model takes; '' or absent: its own setting
   *  (nothing is sent). Ignored for Antigravity. */
  level?: agent.Effort | '';
  /** Automatic review on for this chat (Options); absent or false: the chat agent's own setting applies. Not remembered. */
  autoReview?: boolean;
  /** The model that reviews; '' or absent: the agent picks one. */
  reviewer?: string;
}

export const JUST_CHAT = 'chat';
export const GENERAL = 'general';
/** Agents New chat never offers: Hoody owns them and starts them itself. */
export const NEVER: ReadonlySet<string> = new Set(['bot', 'script-writer', 'github-installer', 'hub-designer']);

/** The account's saved value that holds it. */
export const PREF_KEY = 'hub_ai_new_v1';

/** What the person remembers between visits (stored per account, as this JSON); the folder and a Hoody model are not kept. */
export interface Remembered {
  /** The stored shape's mark: a Just chat stored under it is the person's own pick (see parseRemembered). */
  v: 2;
  /** The agent the person picked themselves; null while they have picked none (the computer's default agent applies). */
  agent: AgentPick | null;
  approvals: Approvals;
  runsWith: RunsWith;
  /** The picked model of the plan `runsWith` names (`claude-code/<id>`, `antigravity/<id>`); absent: none was picked. */
  model?: string;
  /** Only read: what an earlier Hub kept for each computer. The last choice is the Hub's now (kit lastModel). */
  on?: readonly PickedOn[];
  /** Read only, never stored: a Just chat kept from before picks were marked was not kept as a pick (the page says so). */
  chatDropped?: true;
}

/** The model last picked on one computer and how hard it thinks: both come from that computer's own list, so they are kept for it. */
export interface PickedOn {
  cid: string;
  runsWith: RunsWith;
  /** A Hoody model's or a plan's model as a start names it; '' = the plan alone. */
  model: string;
  /** Absent: the model's own setting. */
  level?: string;
}
/** The computers kept: the ones picked on last. */
const PICKED_MAX = 20;

function pickedOf(v: unknown): PickedOn | null {
  if (!obj(v) || typeof v.cid !== 'string' || !/^[0-9a-f]{24}$/.test(v.cid)) return null;
  const runsWith = v.runsWith === 'hoody' || v.runsWith === 'claude' || v.runsWith === 'antigravity' ? v.runsWith : null;
  if (!runsWith) return null;
  const spec = typeof v.model === 'string' ? v.model : '';
  // A Hoody model is a name of the computer's list: printable, and none of a plan's.
  const model = runsWith !== 'hoody' ? planModelIn(runsWith, spec) : /^[!-~]{1,200}$/.test(spec) && !plan.planModelOf(spec) ? spec : '';
  if (runsWith === 'hoody' && !model) return null;
  return { cid: v.cid, runsWith, model, ...(typeof v.level === 'string' && /^[a-z0-9_-]{1,24}$/.test(v.level) ? { level: v.level } : {}) };
}
const listOf = (v: unknown): { on?: readonly PickedOn[] } => {
  const on = Array.isArray(v) ? v.slice(0, PICKED_MAX).flatMap((x) => pickedOf(x) ?? []) : [];
  return on.length > 0 ? { on } : {};
};

export const pickedOn = (r: Remembered, cid: string): PickedOn | null => r.on?.find((x) => x.cid === cid) ?? null;

/** What is remembered, as it stands on one computer: its own last pick there, else `r` itself. */
export function onComputer(r: Remembered, cid: string): Remembered {
  const k = pickedOn(r, cid);
  if (!k) return r;
  const { model: _, ...rest } = r;
  return { ...rest, runsWith: k.runsWith, ...(k.runsWith !== 'hoody' && k.model ? { model: k.model } : {}) };
}

/** The Hub's one last choice (kit lastModel) as New chat starts on it: what runs it follows from the model. */
export const pickedLast = (cid: string, last: { spec: string; level?: string }): PickedOn | null =>
  pickedOf({ cid, runsWith: plan.planModelOf(last.spec)?.member ?? 'hoody', model: last.spec, level: last.level });

export const FIRST: Remembered = Object.freeze({ v: 2, agent: null, approvals: 'default', runsWith: 'hoody' });

const NAME = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * The stored preference, checked: anything malformed is the first run (no agent picked, Default, Hoody models).
 * A value without the `v: 2` mark is from when Just chat was also what a first run showed: its Just chat cannot be told
 * from "never picked", so it is not kept as a pick (`chatDropped`); General or a named agent there was always a pick
 * and stays one.
 */
export function parseRemembered(raw: unknown): Remembered {
  if (!obj(raw)) return FIRST;
  const marked = raw.v === 2;
  if (raw.v !== undefined && !marked) return FIRST;
  const a = raw.agent;
  let agent: AgentPick | null;
  let chatDropped = false;
  if (marked && (a === null || a === undefined)) agent = null;
  else if (obj(a) && a.kind === 'chat') {
    agent = marked ? { kind: 'chat' } : null;
    chatDropped = !marked;
  } else if (obj(a) && a.kind === 'general') agent = { kind: 'general' };
  else if (obj(a) && a.kind === 'other' && typeof a.name === 'string' && NAME.test(a.name) && !NEVER.has(a.name) && a.name !== JUST_CHAT && a.name !== GENERAL) agent = { kind: 'other', name: a.name };
  else return FIRST;
  const approvals = raw.approvals === 'strict' ? 'strict' : raw.approvals === 'default' ? 'default' : null;
  const runsWith = raw.runsWith === 'claude' ? 'claude' : raw.runsWith === 'antigravity' ? 'antigravity' : raw.runsWith === 'hoody' ? 'hoody' : null;
  if (!approvals || !runsWith) return FIRST;
  const model = planModelIn(runsWith, raw.model);
  return { v: 2, agent, approvals, runsWith, ...(model ? { model } : {}), ...listOf(raw.on), ...(chatDropped ? { chatDropped: true as const } : {}) };
}

/** A stored or picked model of the plan `runsWith` names, or '' when it is not one of that plan's (a bare plan names no model). */
function planModelIn(runsWith: RunsWith, v: unknown): string {
  const p = typeof v === 'string' ? plan.planModelOf(v) : null;
  return p && p.member === runsWith && p.model !== '' ? (v as string) : '';
}

/** The stored shape of a choice (plain JSON, what parseRemembered reads): the picked agent (null: none picked),
 *  approvals, runs with and a plan's picked model; never the folder or a Hoody model. */
export function rememberedOf(c: { agent: AgentPick | null; approvals: Approvals; runsWith: RunsWith; model?: string; on?: readonly PickedOn[] }): Remembered {
  const agent: AgentPick | null = c.agent === null ? null : c.agent.kind === 'other' ? { kind: 'other', name: c.agent.name } : { kind: c.agent.kind };
  const model = planModelIn(c.runsWith, c.model);
  return { v: 2, agent, approvals: c.approvals, runsWith: c.runsWith, ...(model ? { model } : {}), ...listOf(c.on) };
}

/** The person's picks on the page, field by field: only what they changed. A pick of `runsWith` brings its own `model`. */
export type Picks = Partial<Pick<Remembered, 'agent' | 'approvals' | 'runsWith' | 'model'>>;

/** `prev` with the picks over it, field by field: a field the person did not pick keeps `prev`'s value, so a pick made
 *  while the saved choices still open never overwrites the others once they open (Strict stays Strict). A first run's
 *  Runs with is `firstRunsWith` (the realm's preselect, which any pick keeps). Always a stored-shape value (no `chatDropped`). */
export function withPicks(prev: Remembered, picks: Picks, firstRunsWith: RunsWith = prev.runsWith): Remembered {
  return rememberedOf({
    agent: 'agent' in picks ? (picks.agent ?? null) : prev.agent,
    approvals: picks.approvals ?? prev.approvals,
    runsWith: picks.runsWith ?? (prev === FIRST ? firstRunsWith : prev.runsWith),
    // A model belongs to its own plan: a pick of another plan, or of a Hoody model, brings its own.
    model: picks.runsWith !== undefined ? picks.model : prev.model,
    on: prev.on,
  });
}

export function agentName(p: AgentPick): string {
  return p.kind === 'chat' ? JUST_CHAT : p.kind === 'general' ? GENERAL : p.name;
}

/** The agents offered beside General and Just chat: the computer's agents less those two and those Hoody owns. */
export function otherAgents(rows: readonly AgentRow[]): AgentRow[] {
  return rows.filter((r) => r.name !== JUST_CHAT && r.name !== GENERAL && !r.productOwned && !NEVER.has(r.name));
}

/**
 * The agent a new chat starts on while the person has picked none: the one the computer's agent reports as its
 * configured default (General as shipped), when New chat offers it. General when the list is not read, marks none,
 * marks more than one, or marks an agent New chat never offers (product-owned).
 */
export function defaultAgent(rows: readonly AgentRow[] | undefined): AgentPick {
  const marked = (rows ?? []).filter((r) => r.isDefault);
  const d = marked.length === 1 ? marked[0] : undefined;
  if (!d || !rows || d.name === GENERAL) return { kind: 'general' };
  if (d.name === JUST_CHAT) return { kind: 'chat' };
  return otherAgents(rows).some((r) => r.name === d.name) ? { kind: 'other', name: d.name } : { kind: 'general' };
}

/** The agent picker's groups, in order: the two usual ways to start, then where an agent comes from. */
export const PICK_GROUPS = ['start', 'builtin', 'yours', 'folder', 'other'] as const;
export type PickGroup = (typeof PICK_GROUPS)[number];

/** One agent as the picker lists it. */
export interface PickRow {
  /** The agent's name on the computer: the row's id. */
  name: string;
  pick: AgentPick;
  description: string;
  group: PickGroup;
  /** How far its tools reach; null while that is not known (the agents or the tool catalogue are unread). */
  reach: Reach | null;
  /** A `chat` whose file is the person's own. */
  changed: boolean;
  /** A file of the person's own. */
  yours: boolean;
  /** '' = it uses the chat's model. */
  model: string;
  /** The computer's configured default agent. */
  isDefault: boolean;
}

const pickGroup = (r: AgentRow): PickGroup => {
  if (r.name === GENERAL || r.name === JUST_CHAT) return 'start';
  if (r.provenance === 'user') return 'yours';
  if (r.provenance === 'project') return 'folder';
  return r.provenance === null ? 'other' : 'builtin';
};

/**
 * The picker's rows: General and Just chat first (when the computer lists them), then every other agent New chat
 * offers, by name. Product-owned agents are never listed. `reach` is null whenever the tool catalogue is not the whole
 * catalogue (unread, failed or partial): nothing about what an agent can do is guessed.
 */
export function pickRows(rows: readonly AgentRow[], cat: readonly CatalogTool[] | null | undefined): PickRow[] {
  const row = (r: AgentRow): PickRow => ({
    name: r.name,
    pick: r.name === GENERAL ? { kind: 'general' } : r.name === JUST_CHAT ? { kind: 'chat' } : { kind: 'other', name: r.name },
    description: r.description,
    group: pickGroup(r),
    reach: cat ? reachOf(r, cat) : null,
    changed: changedChat(r),
    yours: r.yours,
    model: r.model,
    isDefault: r.isDefault,
  });
  const start = [GENERAL, JUST_CHAT].flatMap((n) => rows.filter((r) => r.name === n && !r.productOwned));
  return [...start, ...otherAgents(rows)].map(row);
}

/** What the picker's filter matches a row on: its reach, and `yours` for the person's own agents. */
export function pickFilterValues(r: PickRow): string[] {
  return [...(r.reach ? [r.reach] : []), ...(r.yours ? ['yours'] : [])];
}

/**
 * The line under an agent choice. `reach` follows the agent's effective tools; `loading` while the agents or the tool
 * catalogue are still being read; `unread` when either read failed (no line is guessed); `missing` when the computer
 * lists no such agent. `changed` marks a `chat` whose file is the person's own.
 */
export type AgentLine =
  | { kind: 'reach'; reach: Reach; changed: boolean }
  | { kind: 'loading' }
  | { kind: 'unread' }
  | { kind: 'missing' };

export function agentLine(name: string, rows: readonly AgentRow[] | undefined, cat: readonly CatalogTool[] | null | undefined, read: { failed: boolean }): AgentLine {
  if (read.failed) return { kind: 'unread' };
  if (rows === undefined || cat === undefined) return { kind: 'loading' };
  // A catalogue answer that is not the whole catalogue (null) cannot prove a list is read-only.
  if (cat === null) return { kind: 'unread' };
  const row = rows.find((r) => r.name === name);
  if (!row) return { kind: 'missing' };
  return { kind: 'reach', reach: reachOf(row, cat), changed: changedChat(row) };
}

/** Claude Code can run a chat on this computer: installed, signed in, turned on and startable. */
export function claudeReady(c: ClaudeCode | null): boolean {
  return !!c && c.state === 'signed_in' && c.enabled && c.startable;
}

/** Which plan answers a choice; null: a Hoody model or one paid with a key. */
export const memberOf = (r: RunsWith): plan.PlanMember | null => (r === 'hoody' ? null : r);

/** The Claude model a chat starts on while the person has picked none, from the computer's own list (core planStart, New Bot's too);
 *  '' (Claude's own choice) while it names none. */
export const claudeStart = (models: readonly { id: string; label: string }[] | null): string => plan.planStart('claude', models);

/** The Claude model a start names: the person's pick while the computer lists it (or has not listed any yet), else claudeStart. */
export function claudeModelFor(pick: string, models: readonly { id: string; label: string }[] | null): string {
  const id = pick === '' ? null : agent.claudeModelOf(pick);
  if (id && (!models || models.length === 0 || models.some((m) => m.id === id))) return pick;
  return claudeStart(models);
}

/** Whether a plan's model picked by its name is not among the ones the computer names now. Not known while it names none; a
 *  plain name ("opus") stands for whatever the computer has. */
export function planModelGone(pick: string, models: readonly { id: string }[] | null | undefined): boolean {
  if (!models || models.length === 0 || plan.planStandIn(pick)) return false;
  const id = plan.planModelOf(pick)?.model ?? '';
  return id !== '' && !models.some((m) => m.id === id);
}

/** Antigravity's effort as a start takes it: one the computer's agent lists for it, else '' (its own default). */
export function agyEffortOf(effort: string, agy: Antigravity | null): agent.AgyEffort | '' {
  return agy?.info?.efforts.find((e) => e === effort) ?? '';
}

/** Antigravity's model as a start names it: '' (its own default) or `antigravity/<id>` for an id the agent lists. */
export const AGY_PREFIX = 'antigravity/';
export function agySpec(id: string): string {
  return id ? `${AGY_PREFIX}${id}` : '';
}
/** The id of an Antigravity spec, or null when it is not one of Antigravity's listed models ('' is its default). */
export function agyModelOf(spec: string, agy: Antigravity | null): string | null {
  if (spec === '') return '';
  if (!spec.startsWith(AGY_PREFIX)) return null;
  const id = spec.slice(AGY_PREFIX.length);
  return agy?.info?.models?.some((m) => m.id === id) ? id : null;
}

/** Runs with before the person picks: a stored pick is theirs; on a first run the realm's default backend (GET /acp/default)
 *  preselects Claude Code or Antigravity; otherwise Hoody models. */
export function preselectOf(saved: Remembered, preferClaude: boolean | null, preferAgy: boolean | null): RunsWith {
  if (saved !== FIRST) return saved.runsWith;
  return preferClaude ? 'claude' : preferAgy ? 'antigravity' : saved.runsWith;
}

/** The model a backend starts with before anything was picked: Hoody models → the free Hoody model; a plan → none yet (''),
 *  which claudeModelFor turns into a model of the computer's list. */
export function defaultModel(r: RunsWith): string {
  return r === 'hoody' ? providers.FREE : '';
}

/** A folder New chat can name: absolute, valid text, no control character, at most 4096 bytes of UTF-8. */
export function folderOk(path: string): boolean {
  if (!path.startsWith('/')) return false;
  if (/[\u0000-\u001f\u007f]/.test(path)) return false;
  if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(path)) return false;
  return utf8Bytes(path) <= 4096;
}

/** A typed folder (the folder field's text: relative to the home folder, or an absolute path as typed) as the absolute folder
 *  it names, or null while it names none: nothing typed, a relative path while the home folder is unknown, a path that leaves the home folder by name ("~" first, or "..":
 *  the kit's pathSplit rule), or one folderOk refuses. A trailing "/" (a picked folder) is dropped. An absolute path is taken
 *  as typed and never listed (the agent's own folder checks still apply). */
export function typedFolder(text: string, home: string | null): string | null {
  if (text === '') return null;
  const abs = text.startsWith('/') ? text : home && pathSplit(text) !== 'outside' ? `${home.replace(/\/+$/u, '')}/${text}` : null;
  if (abs === null) return null;
  const path = abs.replace(/\/+$/u, '') || '/';
  return folderOk(path) ? path : null;
}

/** The folders offered: those chats ran in on this computer, valid, without duplicates, home excluded, in order. */
export function folderChoices(folders: readonly string[]): string[] {
  const out: string[] = [];
  for (const f of folders) if (folderOk(f) && !out.includes(f)) out.push(f);
  return out;
}

/** A folder's short name for the Options summary: its last part. */
export function folderName(path: string): string {
  const parts = path.split('/').filter(Boolean);
  return parts.length ? (parts[parts.length - 1] as string) : '/';
}

/** No model is ready on the computer: a trusted ready list that names none (a failed or untrusted read proves nothing). */
export function noModelReady(ev: providers.Evidence | null): boolean {
  if (!ev || ev.catalogue.state !== 'ok') return false;
  const cat = ev.catalogue.value.cat;
  return providers.readyTrusted(cat) && !!cat.readySpecs && Object.keys(cat.readySpecs).length === 0;
}

/** What the start is handed: the agent, Hoody's model or Claude Code with its model, the folder (absent: home) and
 *  Strict. Null while nothing can start: a typed folder that is not a folder yet, or Hoody models without a model. */
export function startOptsOf(c: Choices): StartOpts | null {
  if (c.folder === null || (c.folder !== '' && !folderOk(c.folder))) return null;
  if (c.runsWith === 'hoody' && !c.model) return null;
  return {
    agent: agentName(c.agent),
    ...(c.runsWith === 'claude' ? { claude: { model: c.model } } : c.runsWith === 'antigravity' ? { antigravity: { model: c.model, ...(c.effort ? { effort: c.effort } : {}) } } : { model: c.model }),
    ...(c.level && c.runsWith !== 'antigravity' ? { effort: c.level } : {}),
    ...(c.folder ? { cwd: c.folder } : {}),
    strict: c.approvals === 'strict',
    ...(c.autoReview === true ? { autoReview: true as const, ...(c.reviewer ? { reviewer: c.reviewer } : {}) } : {}),
  };
}

/** What a chat started now does about approvals, as the page says it before Send. `strict`: it asks every time. For Default,
 *  what the start itself does before the first message (the starter's `auto`): `everything`: Allow everything is switched on, so
 *  actions run without asking; `asks`: it asks when an action needs the person; `unknown`: the agent has not said yet. */
export type ApprovalsStart = 'strict' | 'everything' | 'asks' | 'unknown';
export function approvalsStart(approvals: Approvals, auto: StartAuto | undefined): ApprovalsStart {
  if (approvals === 'strict') return 'strict';
  return auto === 'on' ? 'everything' : auto === 'off' || auto === 'none' ? 'asks' : 'unknown';
}

/** A picked agent as this page may use it: a named agent only while the agents read offers it (never a product-owned
 *  or missing one), else null (no pick: the computer's default agent applies); until that read answers it stays as
 *  picked (nothing can start meanwhile). */
export function reconcileAgent(pick: AgentPick, rows: readonly AgentRow[] | undefined): AgentPick | null {
  if (pick.kind !== 'other' || !rows) return pick;
  return otherAgents(rows).some((r) => r.name === pick.name) ? pick : null;
}

/**
 * The agent a New chat link names (`/ai/new?agent=<name>`, the agent page's "New chat with this agent"), against the
 * computer's list. `pick` is the agent to start on, or null when the link gives none (the usual agent applies, with
 * `missing`: the name is not an agent New chat offers here, gone or product-owned; `bad`: the text is no agent name).
 * While the list is unread a listed-looking name is kept (reconcileAgent), and nothing starts until it is read.
 */
export type LinkedAgent = { pick: AgentPick; note: null } | { pick: null; note: { kind: 'missing'; name: string } | { kind: 'bad' } };

export function linkedAgent(raw: string, rows: readonly AgentRow[] | undefined): LinkedAgent {
  if (!NAME.test(raw)) return { pick: null, note: { kind: 'bad' } };
  if (raw === JUST_CHAT) return { pick: { kind: 'chat' }, note: null };
  if (raw === GENERAL) return { pick: { kind: 'general' }, note: null };
  const pick: AgentPick = { kind: 'other', name: raw };
  if (NEVER.has(raw) || reconcileAgent(pick, rows) !== pick) return { pick: null, note: { kind: 'missing', name: raw } };
  return { pick, note: null };
}

/** What Runs with may say about Claude Code: proven ready, checking (no answer yet), unknown (the reads failed, or the
 *  agent could not tell), or proven not ready (needs setup). */
export type ClaudeView = 'ready' | 'checking' | 'unknown' | 'notReady';
const CLAUDE_UNKNOWN: ReadonlySet<ClaudeCode['state']> = new Set(['unknown', 'check_failed', 'sign_in_unknown']);
export function claudeView(c: ClaudeCode | null, failed: boolean): ClaudeView {
  if (claudeReady(c)) return 'ready';
  if (failed) return 'unknown';
  if (!c) return 'checking';
  return CLAUDE_UNKNOWN.has(c.state) ? 'unknown' : 'notReady';
}

/** What New chat's Runs with says of Antigravity (Claude Code's line comes first): not ready, or not readable while Claude
 *  Code's state was (a disabled segment always has its reason, and Check again); null when shown nothing. */
export function agyRunsNote(cv: ClaudeView, av: ClaudeView, shown: boolean): 'notReady' | 'unknown' | null {
  if (!shown) return null;
  if (av === 'notReady') return 'notReady';
  return av === 'unknown' && cv !== 'unknown' ? 'unknown' : null;
}

/** "No AI model is ready" holds only for Hoody models (Claude Code brings its own) and only on proof (noModelReady). */
export function noModelFor(runsWith: RunsWith, ev: providers.Evidence | null): boolean {
  return runsWith === 'hoody' && noModelReady(ev);
}

/** GET /sessions/cwds' folders: the whole list of valid absolute paths (folderOk), or null when any part is unreadable (never a
 *  shortened list, so a bad entry never reads as "no folders yet"). */
export function foldersOf(body: unknown): string[] | null {
  const c = obj(body) ? body.cwds : undefined;
  if (!Array.isArray(c)) return null;
  return c.every((x) => typeof x === 'string' && folderOk(x)) ? (c as string[]) : null;
}

/** GET /sessions/cwds' `home`: the folder a new session starts in when it names no folder (the same in every realm), or null
 *  when it is not known: an agent that does not report it (older), one that could not read it, or a value that is not an
 *  absolute path. Never '' (an empty folder is not the home folder). */
export function homeOf(body: unknown): string | null {
  const h = obj(body) ? body.home : undefined;
  return typeof h === 'string' && folderOk(h) ? h : null;
}
