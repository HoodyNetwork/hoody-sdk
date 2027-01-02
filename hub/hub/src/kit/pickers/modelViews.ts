// What one evidence holds for one caller's models, as data: the rows of the one model list, the words for a model or a provider, and
// the setup a provider needs. Pure: readiness comes from the evidence (readinessOf).
import { agent, plan, providers } from '@core';
import type { PickBase } from './modelPickLogic';
import { planConnected, planRead, planSignedOut } from './planName';

type Evidence = providers.Evidence;
type Catalogue = providers.Catalogue;
type JudgeRules = providers.JudgeRules;

interface ModelRow {
  spec: string;
  label: string;
  /** The provider id ('fusion' for ensembles, 'claude-code' for Claude Code rows). */
  provider: string;
  ready: 'ready' | 'unknown' | 'needs_key';
}

/** A model the caller knows itself while the catalogue cannot be read. */
export interface FallbackRow {
  spec: string;
  label: string;
}

export interface ViewOptions {
  rules: JudgeRules;
  purpose: providers.Purpose;
  /** The caller's value: a spec, or '' (the Agent's default when `rules.inherit`). */
  value: string;
  /** The caller's generic word for a provider without a public label. */
  providerWord: string;
  /** The neutral name of a model with no name to show. */
  modelWord: string;
}

const isFusion = (spec: string) => providers.prefixOf(spec) === 'fusion';

type SentenceWord = 'mc.anyModel' | 'mc.model' | 'mc.thisModel';
/** A model's name inside a sentence: the row's word for a hidden name would read wrong there; a real name stays as it is. */
export const midSentence = (t: (k: SentenceWord) => string, label: string): string => (label === t('mc.anyModel') ? t('mc.model') : label);
/** The same, opening a sentence. */
export const startSentence = (t: (k: SentenceWord) => string, label: string): string => (label === t('mc.anyModel') ? t('mc.thisModel') : label);

/** A model's name for a person: the one rule, providers.modelNameOf. A plan's model has one also where nobody is signed in and the agent
 *  names none of them. `word` is the neutral name when nothing can be shown. */
export function modelLabel(cat: Catalogue | null, spec: string, word: string): string {
  return plan.planModelName(spec) || providers.modelNameOf(spec, cat, word);
}

/** A provider's public label, or the caller's generic word. */
export function providerLabel(cat: Catalogue, id: string, word: string): string {
  const p = cat.byId[id];
  if (!p || p.label === null) return word;
  return providers.publicName(p.label, p.id) || word;
}

/** The caller-eligible catalogue rows (gone and ineligible ones left out), with their readiness. */
function eligibleRows(ev: Evidence, o: ViewOptions): ModelRow[] {
  if (ev.catalogue.state !== 'ok') return [];
  const cat = ev.catalogue.value.cat;
  const out: ModelRow[] = [];
  for (const m of cat.models) {
    if (!o.rules.eligible(m.spec, ev)) continue;
    const ready = providers.readinessOf(ev, m.spec);
    if (ready === 'gone') continue;
    const fusion = isFusion(m.spec);
    const p = fusion ? undefined : cat.byPrefix[providers.prefixOf(m.spec)];
    out.push({ spec: m.spec, label: modelLabel(cat, m.spec, o.modelWord), provider: fusion ? 'fusion' : (p?.id ?? providers.prefixOf(m.spec)), ready });
  }
  return out;
}

/** Claude's models from an ok read, when the caller's rules take them. None until the person is signed in: Claude is then its button
 *  over the list, never a list of models that each say they need something. */
function claudeRows(ev: Evidence, o: ViewOptions): ModelRow[] {
  if (!ev.claude || ev.claude.state !== 'ok' || !planConnected(planRead(ev, 'claude'))) return [];
  const set = ev.claude.value;
  // Named by the one rule for a plan's models (core/plan/models.ts): no alias beside its full name, unless it is in use.
  const named = set.models.length > 0 ? plan.planRows('claude', set.models, '').all : [];
  const held = set.models.find((m) => agent.claudeSpec(m.id) === o.value);
  const labels = new Map(named.map((r) => [r.spec, r.label]));
  if (held && !labels.has(o.value)) labels.set(o.value, plan.claudeName(held.id, held.label));
  const out: ModelRow[] = [];
  for (const spec of [agent.claudeSpec(''), ...labels.keys()]) {
    if (!o.rules.eligible(spec, ev)) continue;
    const ready = providers.readinessOf(ev, spec);
    if (ready !== 'gone') out.push({ spec, label: labels.get(spec) ?? '', provider: agent.CLAUDE, ready });
  }
  return out;
}

/** A plan's card in the window that connects a provider, for a place that takes its models: what the computer says of the sign-in.
 *  'unavailable': this computer's agent has no such plan (its card leads to the API key). 'setup': it has, and the plan's program is not
 *  there yet (the sign-in says what to do). null: the place does not take it. */
export function planEntry(ev: Evidence, member: plan.PlanMember, rules: JudgeRules): 'signedIn' | 'signedOut' | 'setup' | 'unknown' | 'checking' | 'unavailable' | null {
  if (!ev.claude || !rules.eligible(plan.planSpec(member, ''), ev)) return null;
  if (ev.claude.state === 'loading') return 'checking';
  const read = planRead(ev, member);
  if (read?.state === 'absent') return read.missing ? 'setup' : 'unavailable';
  if (planConnected(read)) return 'signedIn';
  return planSignedOut(read) ? 'signedOut' : 'unknown';
}

/** How a provider is paid (null: not known; never guessed). */
export function pay(cat: Catalogue, id: string): Exclude<providers.Pay, 'unknown' | 'ai_credit'> | null {
  const p = providers.providerState(cat, cat.byId[id]).pay;
  return p === 'included' || p === 'own_key' || p === 'plan' ? p : null;
}

/** The catalogue id of the provider whose setup also offers the Claude plan (claudePlan.ts). */
export const PLAN_PROVIDER = 'anthropic';

/**
 * The setup a provider needs, as a word key (old agents: no method claim). `claudePlan` (the choosers' `hasClaudePlan`): the computer's agent lists
 * Claude Code (claudePlan.ts planOffered, the caller's read): Anthropic's key then reads 'claude', the Claude plan or an
 * API key. The plan is Claude Code's own sign-in, never one of the provider's methods, so the catalogue cannot say it.
 */
export function howOf(cat: Catalogue, id: string, claudePlan = false): 'key' | 'claude' | 'chatgpt' | 'grok' | 'openrouter' | 'endpoint' | 'ai' {
  const p = cat.byId[id];
  if (!p || !p.status || !Array.isArray(p.status.methods)) return 'ai';
  const m = p.status.methods;
  if (p.custom) return 'endpoint';
  if (id === 'openrouter' && m.includes('signin')) return 'openrouter';
  if (id === 'openai' && m.includes('signin')) return 'chatgpt';
  if (id === providers.XAI && m.includes('signin')) return 'grok';
  if (!m.includes('api_key')) return 'ai';
  return claudePlan && id === PLAN_PROVIDER ? 'claude' : 'key';
}

/** The words the rows need that the catalogue does not hold. */
export interface PickWords {
  ensembles: string;
  claude: string;
  claudeDefault: string;
  google: string;
}

/**
 * Every row the caller may pick from one evidence, once each (modelPickLogic's PickBase): the eligible catalogue rows
 * (gone and ineligible left out) in the agent's order, then the plans' rows when the caller's rules take them.
 * Readiness is the evidence's (readinessOf), never re-judged.
 */
export function pickBaseOf(ev: Evidence, o: ViewOptions, words: PickWords): PickBase[] {
  const cat = ev.catalogue.state === 'ok' ? ev.catalogue.value.cat : null;
  const out: PickBase[] = [];
  for (const r of eligibleRows(ev, o)) {
    const fusion = r.provider === 'fusion';
    out.push({ spec: r.spec, label: r.label, providerId: r.provider, providerLabel: fusion ? words.ensembles : cat ? providerLabel(cat, r.provider, o.providerWord) : o.providerWord, ready: r.ready, source: fusion ? 'fusion' : 'provider', recommended: r.spec === providers.FREE });
  }
  for (const r of claudeRows(ev, o)) out.push({ spec: r.spec, label: r.label || words.claudeDefault, providerId: agent.CLAUDE, providerLabel: words.claude, ready: r.ready, source: 'claude_code', recommended: false });
  // Every model of Google's plan once it is connected (a form's short list has only its first few). Not for an agent's own model:
  // those rules know no Google plan. While the agent names none, the one row is the plan itself, as in the short list.
  const google = o.purpose === 'agent' ? null : planRead(ev, agent.AGY);
  if (planConnected(google)) for (const r of plan.planRows(agent.AGY, google?.models, 'Gemini').all) {
    const ready = providers.readinessOf(ev, r.spec);
    if (ready !== 'gone' && o.rules.eligible(r.spec, ev)) out.push({ spec: r.spec, label: r.label, providerId: agent.AGY, providerLabel: words.google, ready, source: 'google_plan', recommended: false });
  }
  return out;
}

/** How long ago an answer came, in the chooser's words ("less than a minute", "5 min", "2 h"). */
export function ageText(t: (key: 'age.now' | 'age.min' | 'age.hour', values?: { count: number }) => string, ms: number): string {
  const min = Math.floor(ms / 60000);
  if (min < 1) return t('age.now');
  if (min < 60) return t('age.min', { count: min });
  return t('age.hour', { count: Math.floor(min / 60) });
}
