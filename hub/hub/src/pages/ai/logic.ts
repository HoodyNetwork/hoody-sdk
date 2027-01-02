// Pure rules of the AI models page. Raw agent answers in, plain values out: no React, no I/O, no clock.
//
// The catalogue projection (readiness, 'gone', Hoody AI's names) lives in @core's providers
// and is re-exported here; this file passes it the page's words for a provider or model with no name to show.
//
// Truth rules kept here:
//   - defaults carry no pin provenance: `model` is the row's value ("" when omitted), `effective` is the
//     chain a session uses. The only model ever suggested is Hoody Free.
//   - Hoody AI is named by the Hub (core providers): its provider line reads as the Hub's own words, and a model
//     or spend line under it shows a name or id only in Hoody's own form, else the generic word; every other
//     provider is named as the agent names it.
import { plan, providers } from '@core';
import { makeT, rollupOf } from '@kit/pure';
import type { StringVars } from '@kit';
import strings from './strings.en.json';
import type { Catalogue, Checker, ClaudeCode, ClaudeState, Defaults, Model, Obj, Pay, Settled } from './types';

export const t = makeT(strings);
/** The same lookup for a key held in a variable (words and card tables choose keys at run time). */
export const tk = (key: string, vars?: StringVars): string => t(key as never, vars);

const { HOODY_NAME, XAI, GROK_NAME } = providers;
export const { FREE, DECIDE, HOODY, REALM_RE, SPEC_RE, own, obj, str, prefixOf, rows, CAPS, parseVersion, cap, catalogue, providerState, classify, labelOf, probeSet } =
  providers;
export type CatalogueInput = providers.CatalogueInput;

const UNKNOWN = 'unknown';

function strOr(s: unknown): string | null {
  return str(s) ? s : null;
}

/** The generic word when there is no name to show. */
function generic(kind: 'provider' | 'model'): string {
  return kind === 'model' ? t('name.model') : t('name.provider');
}
const pageNames = (): providers.Names => ({ model: generic('model'), provider: generic('provider') });

/** A raw id (a provider id, a spec) in Advanced, as core providers shows it; an empty result reads "The AI provider". */
export function idText(x: unknown): string {
  return providers.idText(x, pageNames());
}

/** A model where only its spec is at hand, by the Hub's one rule for names (core modelNameOf); its id stands in Advanced. */
export const nameOfSpec = (spec: string): string =>
  spec === providers.FREE ? providers.FREE_NAME : plan.planModelName(spec) || providers.modelNameOf(spec, null, generic('model'));

/**
 * The models in the picker's order: the effective default (when it qualifies), Hoody Free, then ready
 * rows by account and name, then unknown, then not connected, then ensembles (bots only). 'explain' keeps
 * only ready, non-ensemble rows that accept an output cap.
 */
export function list(cat: Catalogue, purpose: string, defaultSpec: string | null): Model[] {
  return providers.list(cat, purpose, defaultSpec, pageNames());
}

// ── defaults ─────────────────────────────────────────────────────────────────────────────

/**
 * The agents' rows → the AI helper's and the Bots' defaults. `others` are rows with their own model that
 * differs from the helper's effective one (Advanced: "uses its own model").
 */
export function defaults(agentRows: readonly unknown[]): Defaults {
  let cfg: Obj | null = null;
  let bot: Obj | null = null;
  for (const r of agentRows) {
    if (!obj(r) || !str(r.name)) continue;
    if (r.is_configured_default === true && !cfg) cfg = r;
    if (r.name === 'bot') bot = r;
  }
  const hm = cfg && typeof cfg.model === 'string' ? cfg.model : '';
  const bm = bot && typeof bot.model === 'string' ? bot.model : '';
  const out: Defaults = {
    helper: { agent: cfg ? String(cfg.name) : '', model: hm, effective: hm || FREE },
    bots: { model: bm, effective: bm || FREE },
    others: [],
  };
  for (const a of agentRows) {
    if (obj(a) && str(a.name) && a !== cfg && a !== bot && str(a.model) && a.model !== out.helper.effective) out.others.push({ agent: a.name, model: a.model });
  }
  return out;
}

/** The only model ever suggested: Hoody Free, when listed and ready. */
export function suggest(models: readonly Model[]): string | null {
  for (const m of models) if (m.spec === FREE && m.ready === 'ready') return FREE;
  return null;
}

export interface UsableResult {
  ok: boolean | null;
  reason: 'ready' | 'needs_key' | 'model_gone' | 'unknown' | 'claude_code_not_ready' | 'agy_not_ready';
}
const USABLE: Record<string, UsableResult> = {
  ready: { ok: true, reason: 'ready' },
  needs_key: { ok: false, reason: 'needs_key' },
  gone: { ok: false, reason: 'model_gone' },
  unknown: { ok: null, reason: 'unknown' },
};
export function usableOf(cls: string): UsableResult {
  return USABLE[cls] ?? (USABLE.unknown as UsableResult);
}

/** Can the default answer? Claude Code or Antigravity, when selected for the Hub, decides on its own. */
export function usable(d: Defaults | null, cat: Catalogue | null, cc: ClaudeCode | null, agy: ClaudeCode | null = null): UsableResult & { spec: string | null } {
  if (!d) return { ok: null, reason: 'unknown', spec: null };
  if (cc && cc.selected === null) return { ok: null, reason: 'unknown', spec: null };
  if (cc && cc.selected) return { ok: cc.inUse, reason: cc.inUse ? 'ready' : 'claude_code_not_ready', spec: null };
  if (agy && agy.selected) return { ok: agy.inUse, reason: agy.inUse ? 'ready' : 'agy_not_ready', spec: null };
  const spec = d.helper.effective;
  return { ...usableOf(classify(spec, cat)), spec };
}

// ── the guardrail checker ────────────────────────────────────────────────────────────────

/** read: a settled read, or null when no request was made (a named realm on an old agent). */
export function checkerOf(read: Settled<unknown> | null, o: { realm: string | null; realmSettings: boolean }): Checker {
  const out: Checker = { enabled: null, model: null, label: null, usable: UNKNOWN, reason: 'read_failed', state: UNKNOWN };
  const set = (u: Checker['usable'], r: string, s: Checker['state']): Checker => {
    out.usable = u;
    out.reason = r;
    out.state = s;
    return out;
  };
  if (!o.realmSettings && o.realm !== 'global') return set(UNKNOWN, 'old_agent', UNKNOWN);
  if (!read || !read.ok || !obj(read.body)) return out;
  // Only `effective` says what the checker does: a reply without it (an agent from before per-realm settings, or a
  // partial reply) proves nothing and reads like a failed read.
  const e = read.body.effective;
  if (!obj(e)) return out;
  out.enabled = typeof e.enabled === 'boolean' ? e.enabled : null;
  out.model = strOr(e.model);
  if (e.enabled === false) return set('no', 'disabled', 'disabled');
  if (e.usable === true) return set('yes', 'ok', 'configured');
  if (e.usable === false) return e.key_ready === false ? set('no', 'no_model_key', 'unconfigured') : set('no', 'model_unavailable', 'unconfigured');
  return out;
}

/** Bots with guardrails whose check is not off, by realm. A row another agent process serves carries no settings and is not counted. */
export function guarded(botRows: readonly unknown[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of botRows) {
    if (!obj(b) || b.owned_elsewhere === true || !str(b.guardrails) || !b.guardrails.trim() || b.guardrail_check === 'off') continue;
    if (str(b.realm) && (b.realm === 'global' || REALM_RE.test(b.realm))) out[b.realm] = (out[b.realm] ?? 0) + 1;
  }
  return out;
}

export interface CheckerBanner {
  fix: boolean;
  off: boolean;
  kind: 'banner' | 'old';
}
/** A banner for a checker that cannot run. `fix` only where a write can reach that realm. */
export function checkerBanner(chk: Checker, realm: string, perRealm: boolean): CheckerBanner | null {
  if (chk.usable === 'no') return { kind: 'banner', fix: realm === 'global' || perRealm, off: chk.reason === 'disabled' };
  if (chk.reason === 'old_agent' && realm !== 'global') return { kind: 'old', fix: false, off: false };
  return null;
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

/** Models for a picker: the current one first, then by provider, then by name (never the catalogue's API order). */
export function orderModels<T extends { spec: string; label: string; providerLabel: string }>(models: readonly T[], current: string): T[] {
  return [...models].sort((a, b) => Number(b.spec === current) - Number(a.spec === current) || byName(a.providerLabel, b.providerLabel) || byName(a.label, b.label));
}

/** A selected account stays selected only while it is still listed; before the list is read, unknown is not "gone". */
export function presentOnly<T extends { id: string }>(selected: T | null, accounts: readonly { id: string }[] | null): T | null {
  if (!selected || !accounts) return selected;
  return accounts.some((a) => a.id === selected.id) ? selected : null;
}

/** Checker choices by name, Hoody's own (no key) first. */
export function orderChoices<T extends { spec: string; label: string }>(choices: readonly T[]): T[] {
  return [...choices].sort((a, b) => Number(b.spec === DECIDE) - Number(a.spec === DECIDE) || byName(a.label, b.label));
}

/** The checker models usable now: Hoody's needs no key, the others need theirs set. */
export function checkerChoices(body: unknown): Array<{ spec: string; label: string }> {
  const ms = obj(body) && Array.isArray(body.models) ? (body.models as unknown[]) : [];
  const out: Array<{ spec: string; label: string }> = [];
  for (const m of ms) {
    if (!obj(m) || !str(m.spec) || !(m.key_set === true || m.spec === DECIDE)) continue;
    out.push({ spec: m.spec, label: m.spec === DECIDE ? t('name.checker') : providers.publicName(m.display_name, m.spec) || t('name.customChecker') });
  }
  return out;
}

// ── Claude Code ──────────────────────────────────────────────────────────────────────────

/** The two plans' readings and the fixed commands: core's (core/plan/read.ts), the Bots page's and the sign-in's too. */
export const { agyOf, claudeLoginOf, claudeOf, COMMANDS } = plan;

/** What the headline may say of Claude Code: 'ready' (chosen and in use), 'unready' (chosen, not in use), null (not chosen,
 *  or the choice is unknown). */
export function claudeHead(c: ClaudeCode | null): 'ready' | 'unready' | null {
  if (!c || c.selected !== true) return null;
  return c.inUse ? 'ready' : 'unready';
}

/** hoody | claude_code | antigravity | unknown: what the helper runs on (the second argument: Antigravity's card, when the realm's default
 *  may be it). */
export function helperBackend(c: ClaudeCode, agy: ClaudeCode | null = null): 'hoody' | 'claude_code' | 'antigravity' | 'unknown' {
  if (c.selected === null) return UNKNOWN;
  if (!c.selected && agy?.selected) return agy.inUse ? 'antigravity' : agy.state === UNKNOWN ? UNKNOWN : 'hoody';
  if (!c.selected) return 'hoody';
  if (c.inUse) return 'claude_code';
  return c.state === UNKNOWN ? UNKNOWN : 'hoody';
}

export interface ClaudeCard {
  /** String key of the state line. */
  state: string;
  /** The reducer row's action. */
  act: 'check' | 'install' | 'update' | 'login' | null;
  /** String key of the selection line (Claude.tsx maps each one to a literal t() key). */
  sel: 'claude.inUse' | 'claude.notReady' | 'claude.off' | 'claude.cantStart' | 'claude.needUpdate' | null;
  selAct: 'use' | 'undo' | 'turnOn' | 'check' | null;
}
const CARD_ACT: Partial<Record<ClaudeState, ClaudeCard['act']>> = {
  unknown: 'check',
  check_failed: 'check',
  not_installed: 'install',
  outdated: 'update',
  signed_out: 'login',
  sign_in_unknown: 'login',
};
export function claudeCard(cc: ClaudeCode, o: { acpDefault: boolean }): ClaudeCard {
  const out: ClaudeCard = { state: `cc.${cc.state}`, act: CARD_ACT[cc.state] ?? null, sel: null, selAct: null };
  if (cc.state === 'signed_in' && cc.loginVerified) out.state = 'cc.signed_in_verified';
  if (cc.selected === true) {
    if (cc.inUse) {
      out.sel = 'claude.inUse';
      out.selAct = 'undo';
    } else if (cc.state !== 'signed_in') {
      out.sel = 'claude.notReady';
      out.selAct = 'undo';
    } else if (!cc.enabled) {
      out.sel = 'claude.off';
      out.selAct = 'turnOn';
    } else {
      out.sel = 'claude.cantStart';
      out.selAct = 'check';
    }
  } else if (cc.selected === false && cc.state === 'signed_in') {
    if (o.acpDefault) out.selAct = 'use';
    else out.sel = 'claude.needUpdate';
  }
  return out;
}

// ── realm of a computer ──────────────────────────────────────────────────────────────────

/**
 * The realm a per-realm read uses when none is named: the computer's only realm, 'global' when it
 * belongs to none, the Hub's selected realm when the computer is in it; null when that cannot be told.
 */
export function realmOf(realmIds: readonly string[] | null, selected: string | null): string | null {
  const ids = realmIds ? realmIds.filter((r) => REALM_RE.test(r)) : null;
  if (!ids) return selected && REALM_RE.test(selected) ? selected : null;
  if (ids.length === 0) return 'global';
  if (ids.length === 1) return ids[0] ?? null;
  return selected && ids.includes(selected) ? selected : null;
}

/**
 * The realms a computer's record proves it is in (its `realm_ids`), as realmOf takes them; null when the record proves
 * nothing: not an object, another computer's record than `id`, or a `realm_ids` that is missing, not a list, or holds
 * anything but realm ids. Not told is never read as "no realm" (that is Global): only an empty list proves none, and no
 * entry is dropped to make a list fit.
 */
export function membershipOf(record: unknown, id: string): string[] | null {
  if (!record || typeof record !== 'object') return null;
  const r = record as { id?: unknown; realm_ids?: unknown };
  if (r.id !== id || !Array.isArray(r.realm_ids)) return null;
  const out: string[] = [];
  for (const x of r.realm_ids as unknown[]) {
    if (typeof x !== 'string' || !REALM_RE.test(x)) return null;
    out.push(x);
  }
  return out;
}

// ── one model, in words ──────────────────────────────────────────────────────────────────

/** The one tag a model row carries: Not connected wins; none when unknown. */
export function tagOf(m: Pick<Model, 'ready' | 'pay'>): string {
  if (m.ready === 'needs_key') return t('tag.needs_key');
  if (m.pay === 'included') return t('tag.included');
  if (m.pay === 'own_key') return t('tag.own_key');
  if (m.pay === 'plan') return t('tag.plan');
  if (m.pay === 'ai_credit') return t('tag.ai_credit');
  return '';
}

/** Never a raw spec outside Advanced: a model the catalogue doesn't name reads "AI model". */
export function modelLabel(models: readonly Model[], spec: string): string {
  const m = models.find((x) => x.spec === spec);
  return m ? m.label : spec === FREE ? providers.FREE_NAME : t('name.model');
}

// ── connected accounts ───────────────────────────────────────────────────────────────────

export interface Account {
  id: string;
  prefix: string;
  label: string;
  ready: boolean;
  pay: Pay;
  custom: boolean;
  via: string | null;
  status: string | null;
  /** A person's own plan signed in on this computer (planAccounts): which one, and how it stands. */
  plan?: { member: 'claude' | 'antigravity'; state: 'ready' | 'setup' | 'outdated' | 'unknown' };
}

/**
 * One row per provider this computer can use: Hoody AI first, then the others by name. A provider counts
 * when the agent says it is ready, or (older agent) when one of its models reads ready; a custom endpoint
 * shows even without a working key, so it can be fixed or removed. null when neither read answered.
 */
export function accountsOf(models: readonly Model[] | null, providers: unknown): Account[] | null {
  const raw = providers ? rows(providers, 'providers') : null;
  if (!models && !raw) return null;
  const by: Record<string, Account> = {};
  for (const m of models ?? []) {
    if (m.source === 'fusion') continue;
    const a = (by[m.providerId] ??= { id: m.providerId, prefix: m.provider, label: m.providerLabel, ready: false, pay: UNKNOWN, custom: false, via: null, status: null });
    // An account is a provider line, not a model's readiness: on an agent without provider status no
    // model reads ready, but a row's pay is known exactly when its provider's state is ready (Hoody AI, or a
    // probe that said ready).
    if (m.ready === 'ready' || m.pay !== UNKNOWN) {
      a.ready = true;
      if (a.pay === UNKNOWN) a.pay = m.pay;
    }
  }
  for (const p of raw ?? []) {
    if (!obj(p) || !str(p.id)) continue;
    const a = (by[p.id] ??= {
      id: p.id,
      prefix: str(p.prefix) ? p.prefix.replace(/\/$/, '') : p.id,
      label: p.id === HOODY ? HOODY_NAME : p.id === XAI && p.custom !== true ? GROK_NAME : String(p.display_name ?? p.id),
      ready: false,
      pay: UNKNOWN,
      custom: false,
      via: null,
      status: null,
    });
    a.custom = p.custom === true;
    if (obj(p.status)) {
      a.status = strOr(p.status.state);
      a.via = strOr(p.status.via);
      a.ready = p.status.state === 'ready';
    }
  }
  const out = Object.values(by).filter((a) => a.ready || a.custom);
  out.sort((x, y) => (x.id === HOODY ? -1 : y.id === HOODY ? 1 : x.label.localeCompare(y.label, 'en', { numeric: true, sensitivity: 'base' })));
  return out;
}

/** The plan's row of the accounts table; null while nobody is signed in to it here, or while that is not known at all. */
function planAccount(member: 'claude' | 'antigravity', c: ClaudeCode | null | undefined): Account | null {
  if (!c) return null;
  const state = c.state === 'signed_in' ? (c.enabled && c.startable ? 'ready' : 'setup') : c.state === 'outdated' ? 'outdated' : c.state === 'sign_in_unknown' ? 'unknown' : null;
  if (!state) return null;
  const names = member === 'claude' ? { id: 'claude', prefix: 'claude-code', label: t('sec.claude') } : { id: 'antigravity', prefix: 'antigravity', label: t('now.agy') };
  return { ...names, ready: state === 'ready', pay: 'plan', custom: false, via: 'signin', status: null, plan: { member, state } };
}

/** The accounts table's rows: Hoody AI, the person's own plans signed in on this computer, then the other providers. The plans
 *  are not in the agent's provider list (accountsOf): they come from its own answer about them. */
export function withPlans(accounts: readonly Account[] | null, claude: ClaudeCode | null, agy: ClaudeCode | null | undefined): Account[] | null {
  if (!accounts) return null;
  const plans = [planAccount('claude', claude), planAccount('antigravity', agy)].filter((a): a is Account => a !== null);
  return [...accounts.filter((a) => a.id === HOODY), ...plans, ...accounts.filter((a) => a.id !== HOODY)];
}

const PAY_VIA: Record<string, string> = { included: 'included', own_key: 'stored_key', plan: 'signin' };

/** Grok on its own sign-in, not on a key. */
export const isGrok = (a: Account | undefined): boolean => a?.id === XAI && !a.custom && a.via === 'signin';

/** How the account connects, in words (key of strings). */
export function connectsKey(a: Account): string {
  const via = a.via ?? PAY_VIA[a.pay] ?? '';
  return ({ included: 'page.accIncluded', stored_key: 'page.accKey', external_key: 'page.accExternal', signin: 'page.accPlan' } as Record<string, string>)[via] ?? (a.ready ? 'page.accReady' : 'page.accKey');
}

/** The Bots (not served by another agent process) whose model is on this account. */
export function usedBy(a: Account, d: Defaults | null, bots: readonly unknown[] | null): number {
  let n = 0;
  for (const b of bots ?? []) {
    if (!obj(b) || b.owned_elsewhere === true) continue;
    // A Bot that runs on a person's own plan counts there, never on the default model's account.
    if (b.backend === 'acp') {
      if (a.plan && a.plan.member === (b.delegated_agent === 'antigravity' ? 'antigravity' : 'claude')) n++;
      continue;
    }
    const spec = str(b.model) ? b.model : d ? d.bots.effective : '';
    if (prefixOf(spec) === a.prefix) n++;
  }
  return n;
}

export type AccountAction = 'open' | 'replace' | 'test' | 'disconnect' | 'edit';
/** What a row's ⋯ menu offers: built-in accounts and sign-ins only what they can do. */
export function actionsFor(a: Account): AccountAction[] {
  const via = a.via ?? PAY_VIA[a.pay];
  if (a.plan) return ['open'];
  if (a.id === HOODY || via === 'included') return [];
  if (a.custom) return ['edit', 'replace', 'test', 'disconnect'];
  if (via === 'signin') return ['disconnect'];
  if (via === 'external_key') return ['test'];
  return ['replace', 'test', 'disconnect'];
}

export function disconnectWhat(a: Account): 'endpoint' | 'signin' | 'key' {
  return a.custom ? 'endpoint' : a.via === 'signin' || a.pay === 'plan' ? 'signin' : 'key';
}

/** The Bot list, or null when the answer isn't one. */
export function botList(body: unknown): Obj[] | null {
  const r = obj(body) ? (body.items ?? body.bots) : null;
  return Array.isArray(r) ? (r.filter(obj) as Obj[]) : null;
}
/** The Bot list for an impact claim: null when a row can't be read (a Bot another process serves shows no model). */
export function botRows(body: unknown): Obj[] | null {
  const r = botList(body);
  return r && !r.some((b) => b.owned_elsewhere) ? r : null;
}

// ── the default change: impact before saving ────────────────────────────────────────────

const NAMES_MAX = 5;
export function names(list: readonly string[]): string {
  const shown = list.slice(0, NAMES_MAX).join(', ');
  return list.length > NAMES_MAX ? t('page.andMore', { names: shown, n: list.length - NAMES_MAX }) : shown;
}

export type Part = 'helper' | 'bots' | 'both';

export interface Impact {
  /** Bots that follow the default, own model, per-task models; null when the Bot list could not be read. */
  follow: string[] | null;
  own: string[];
  task: string[];
  agents: string[];
  known: boolean;
}
export function impactOf(part: Part, d: Defaults, bots: Obj[] | null): Impact {
  const list = bots ?? [];
  const who = (f: (b: Obj) => boolean): string[] => list.filter(f).map((b) => String(b.name ?? b.id ?? ''));
  return {
    known: !!bots,
    follow: bots ? who((b) => !str(b.model)) : null,
    own: who((b) => str(b.model)),
    task: who((b) => obj(b.routing)),
    agents: part !== 'bots' ? d.others.map((a) => a.agent) : [],
  };
}

// ── "Now using": the one summary line and its problems ──────────────────────────────────

export type Problem =
  | { kind: 'needs_key'; providerId: string | null; provider: string; model: string }
  | { kind: 'model_gone' }
  | { kind: 'claude' }
  | { kind: 'agy' }
  | { kind: 'checker'; realm: string; fix: boolean; off: boolean; old: boolean };

export function problemOf(u: UsableResult, d: Defaults | null, models: readonly Model[]): Problem | null {
  if (!d) return null;
  if (u.reason === 'needs_key') {
    const m = models.find((x) => x.spec === d.helper.effective);
    return { kind: 'needs_key', providerId: m ? m.providerId : null, provider: m && m.providerLabel ? m.providerLabel : t('name.provider'), model: modelLabel(models, d.helper.effective) };
  }
  if (u.reason === 'model_gone') return { kind: 'model_gone' };
  if (u.reason === 'claude_code_not_ready') return { kind: 'claude' };
  if (u.reason === 'agy_not_ready') return { kind: 'agy' };
  return null;
}

/** How many Bots run on another model than the one Bots start with, or on a person's own plan; null: not known (the list was not read,
 *  or another agent process serves one of them and none that can be read differs). */
export function ownModelBots(d: Defaults, bots: readonly unknown[] | null): number | null {
  if (!bots) return null;
  const mine = bots.filter((b) => obj(b) && b.owned_elsewhere !== true) as Obj[];
  const n = mine.filter((b) => b.backend === 'acp' || (str(b.model) && b.model !== d.bots.effective)).length;
  return n === 0 && mine.length < bots.length ? null : n;
}

/** The subtitle: what this computer uses, in a plain sentence, and how many Bots differ (`own`, ownModelBots). "For everything" is said only
 *  where it is known that none does. `claudeUnready`: Claude Code is chosen for chats but is not in use (claudeHead): the headline says
 *  so and never that the computer chats with it, nor which agent answers meanwhile. */
export function headline(d: Defaults, models: readonly Model[], computer: string, claudeUnready = false, agyUnready = false, own: number | null = 0): string {
  const base = usualHead(d, models, computer, claudeUnready, agyUnready, own === 0);
  return own ? `${base} ${t('page.headOwn', { count: own })}` : base;
}

function usualHead(d: Defaults, models: readonly Model[], computer: string, claudeUnready: boolean, agyUnready: boolean, all: boolean): string {
  const model = modelLabel(models, d.helper.effective);
  // The two Claude Code headlines name only the Bots model ("runs Bots on …"): chats are Claude Code's.
  const bots = modelLabel(models, d.bots.effective);
  if (d.helperBackend === 'claude_code') return t('page.headClaude', { computer, model: bots });
  if (claudeUnready) return t('page.headClaudeUnready', { computer, model: bots });
  // Antigravity as the realm's default: chats are Antigravity's, as with Claude Code.
  if (d.helperBackend === 'antigravity') return t('page.headAgy', { computer, model: bots });
  if (agyUnready) return t('page.headAgyUnready', { computer, model: bots });
  if (d.helper.effective === d.bots.effective) return t(!all ? 'page.headUsual' : d.helper.effective === FREE ? 'page.headFree' : 'page.headModel', { computer, model });
  return t('page.headSplit', { computer, model, bots: modelLabel(models, d.bots.effective) });
}

/** How the default connects, in words: included, a key, a plan, or Claude Code. */
export function defaultVia(d: Defaults, models: readonly Model[]): string {
  if (d.helperBackend === 'claude_code') return t('page.claudePlan');
  if (d.helperBackend === 'antigravity') return t('page.agyPlan');
  const m = models.find((x) => x.spec === d.helper.effective);
  if (!m) return d.helper.effective === FREE ? t('page.accIncluded') : '';
  return ({ included: t('page.accIncluded'), own_key: t('page.accKey'), plan: t('page.accPlan'), ai_credit: t('tag.ai_credit'), unknown: '' } as Record<Pay, string>)[m.pay];
}

// ── spending ─────────────────────────────────────────────────────────────────────────────

export type Period = 'd7' | 'd30' | 'all';
const DAY = 86400;
const PERIOD_DAYS: Record<Period, number> = { d7: 7, d30: 30, all: 0 };

/** Unix seconds a period starts at, or null for all time. */
export function since(p: Period, nowMs: number): number | null {
  const d = PERIOD_DAYS[p];
  return d ? Math.floor(nowMs / 1000) - d * DAY : null;
}

/** A positive cost, "less than $0.01", or "No cost recorded" for zero or anything unreadable: never "$0.00" or "Free". */
export function money(n: unknown): string {
  if (typeof n !== 'number' || !(n > 0) || !isFinite(n)) return t('spend.none');
  return n < 0.01 ? t('spend.lt') : `$${n.toFixed(2)}`;
}

/** An uncatalogued spend line's model, by its spec: the part after the provider, for a Hoody AI line only when the id is in Hoody's own form. */
function lineModel(model: string, spec: string): string {
  return providers.publicId(spec) ? model.slice(model.indexOf('/') + 1) : '';
}

export interface SpendRow {
  id: string;
  label: string;
  provider: string;
  calls: number;
  rate: string;
  /** The cost as shown (money()); `costUsd` is its number (0 when none), the column's sort value. */
  cost: string;
  costUsd: number;
  other: boolean;
}
/**
 * The usage rollup → table rows, read through the kit's one rollup parser (`rollupOf`): null when the answer is not the
 * rollup or any row is malformed (a cost that is not a number is never shown as "No cost recorded" or left out of the
 * total). Catalogued rows first, in the agent's order; then "Other models", named by their spec without the provider prefix.
 */
export function spendTable(body: unknown, models: readonly Model[]): { rows: SpendRow[]; total: number } | null {
  const list = rollupOf(body);
  if (!list) return null;
  const by: Record<string, Model> = {};
  const prov: Record<string, string> = {};
  for (const m of models) {
    by[m.spec] = m;
    if (str(m.providerId) && !prov[m.providerId]) prov[m.providerId] = m.providerLabel;
  }
  const out: SpendRow[] = [];
  let total = 0;
  list.forEach((r, i) => {
    const model = r.model;
    let p = r.provider;
    const spec = model.indexOf('/') > 0 ? model : `${p}/${model}`;
    const m = by[spec];
    const cost = r.cost;
    p = p || spec.slice(0, spec.indexOf('/'));
    total += cost;
    out.push({
      id: `${i}:${spec}`,
      label: m ? m.label : lineModel(model, spec) || generic('model'),
      provider: m ? m.providerLabel : (str(prov[p]) ? prov[p] : '') || generic('provider'),
      calls: r.calls,
      rate: `${Math.round(r.successRate * 100)}%`,
      cost: money(cost),
      costUsd: cost,
      other: !m,
    });
  });
  out.sort((a, b) => Number(a.other) - Number(b.other));
  return { rows: out, total };
}

/** The account's AI credit: an amount only while the AI balance is live. */
export function creditAmount(b: unknown): number | null {
  const v = obj(b) && b.aiLive === true ? b.aiRemaining : null;
  const a = typeof v === 'number' ? v : typeof v === 'string' && /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
  return isFinite(a) && a >= 0 ? a : null;
}
export function creditText(b: unknown): string {
  const a = creditAmount(b);
  return a === null ? t('spend.creditUnknown') : t('spend.creditLeft', { amount: `$${a.toFixed(2)}` });
}
