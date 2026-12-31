// What a computer says about its models, as the one model list takes it (ModelPick's `models` and `plans`). Pure.
//   - Every model the place's own rules allow is a row, also one whose provider isn't connected: it leads to the sign-in.
//   - What the computer didn't say stays out: no level, price or connection is assumed.
import { plan, providers } from '@core';
import { modelLevels } from '../agent/useChatThinking';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import { pickRows } from '../pickers/modelPickLogic';
import { pay, pickBaseOf, type PickWords } from '../pickers/modelViews';
import { planConnected, planLacks, planRead, planSignedOut } from '../pickers/planName';
import { makerOf, type ModelMaker } from './modelList.pure';
import type { ModelPlan, PickModel } from './ModelPick';

type Evidence = providers.Evidence;

export interface EvidenceWords extends PickWords {
  /** A provider or a model without a name of its own. */
  provider: string;
  model: string;
  /** Under a plan's model where only a key works; without it such models are left out. */
  byKey?: (name: string) => string;
}

/** The provider a key is kept for. */
export const KEY_PROVIDER: Readonly<Record<ModelMaker, string>> = { claude: 'anthropic', openai: 'openai', google: 'google' };
/** What the computer says of that key or sign-in. One that it doesn't name at all has none. */
const keyOf = (cat: providers.Catalogue, id: ModelMaker) => {
  const p = cat.byId[KEY_PROVIDER[id]];
  return p ? providers.providerState(cat, p).state : 'needs_key';
};

export interface FromEvidence {
  rules: providers.JudgeRules;
  purpose: providers.Purpose;
  value: string;
  /** The levels this place can send; without it a model's levels are left out (the place has none to set). */
  levels?: readonly string[] | 'own' | undefined;
  /** The place keeps a family's bare name as a choice ("Always the newest"), as a chat does. A Bot is saved with a version. */
  families?: boolean | undefined;
}

/** A model's thinking levels, as far as the place can send them. Hoody Free has none. */
export const levelsOf = (ev: Evidence | null, spec: string, levels: readonly string[] | 'own'): ThinkingLevel[] =>
  spec === providers.FREE ? [] : modelLevels(ev, spec).filter((l): l is Exclude<typeof l, ''> => levels === 'own' || levels.includes(l)) as ThinkingLevel[];

/** The rows of a computer that was read; undefined while it wasn't. Its list of providers couldn't be read: the models of the plans, which
 *  it says in a read of their own, are there all the same. */
export function modelsFrom(ev: Evidence | null, o: FromEvidence, words: EvidenceWords): PickModel[] | undefined {
  if (!ev || (ev.catalogue.state !== 'ok' && ev.catalogue.state !== 'failed')) return undefined;
  const cat = ev.catalogue.state === 'ok' ? ev.catalogue.value.cat : null;
  const base = pickBaseOf(ev, { rules: o.rules, purpose: o.purpose, value: o.value, providerWord: words.provider, modelWord: words.model }, words);
  if (o.families && ev.claude?.state === 'ok' && base.some((m) => m.source === 'claude_code')) for (const m of ev.claude.value.models) {
    const spec = plan.planSpec('claude', m.id);
    if (/^[a-z]+$/.test(m.id) && !base.some((x) => x.spec === spec)) base.push({ spec, label: m.label, providerId: 'claude', providerLabel: words.claude, ready: 'ready', source: 'claude_code' });
  }
  // A plan that is signed in and can't be used at this place: its models stay in sight and say what works here instead.
  // The one in use is no such model: what is saved runs on that plan.
  const byKey = new Map<string, string>();
  const inUse = plan.planModelOf(o.value)?.member;
  if (cat && words.byKey) {
    const all = pickBaseOf(ev, { rules: { ...o.rules, eligible: () => true }, purpose: 'default', value: o.value, providerWord: words.provider, modelWord: words.model }, words);
    for (const m of all) {
      const p = plan.planModelOf(m.spec);
      const maker = p?.member === 'claude' ? 'claude' : 'google';
      if (!p?.model || p.member === inUse || base.some((x) => x.spec === m.spec) || base.some((x) => plan.planModelOf(x.spec)?.member === p.member) || keyOf(cat, maker) !== 'needs_key') continue;
      byKey.set(m.spec, words.byKey(maker === 'claude' ? 'Claude' : 'Google'));
      base.push(m);
    }
  }
  if (!cat && base.length === 0) return undefined;
  // The model that only checks decisions answers nobody: never offered.
  return pickRows(base.filter((m) => m.spec !== providers.DECIDE || m.spec === o.value), cat).map((r): PickModel => {
    const own = r.source === 'claude_code' || r.source === 'google_plan';
    const { levels } = o;
    return {
      spec: r.spec, label: r.spec === providers.FREE ? providers.FREE_NAME : r.label, providerId: r.providerId, providerLabel: r.providerLabel, ready: r.ready,
      source: r.source === 'google_plan' ? 'provider' : r.source, recommended: r.recommended ?? false,
      pay: own ? 'plan' : r.source === 'fusion' || !cat ? 'unknown' : pay(cat, r.providerId) ?? 'unknown',
      ...(byKey.has(r.spec) ? { disabledReason: byKey.get(r.spec)! } : {}),
      window: r.window, priceIn: r.priceIn, priceOut: r.priceOut, tools: r.tools,
      // A plan names no abilities, only the levels its models think at.
      can: [
        ...((r.reasoning ?? (r.spec !== providers.FREE && modelLevels(ev, r.spec).length > 0)) ? ['thinking' as const] : []),
        ...(r.images ? ['images' as const] : []), ...(r.tools ? ['tools' as const] : []),
      ],
      ...(levels ? { levels: levelsOf(ev, r.spec, levels) } : {}),
    };
  });
}

const MAKERS: readonly ModelMaker[] = ['claude', 'openai', 'google'];

/** Claude, OpenAI and Google as far as they are known: "Sign in" only where the computer says that it is missing. */
export function plansFrom(ev: Evidence | null, models: readonly PickModel[] | undefined, onConnect?: (id: ModelMaker) => void): ModelPlan[] {
  return MAKERS.map((id): ModelPlan => {
    const read = id === 'openai' ? null : planRead(ev, id === 'claude' ? 'claude' : 'antigravity');
    const key = ev?.catalogue.state === 'ok' ? keyOf(ev.catalogue.value.cat, id) : null;
    if (planConnected(read) || key === 'ready' || models?.some((m) => makerOf(m) === id && m.ready === 'ready')) return { id, connected: true };
    // Its key or a model of it couldn't be checked: whether it is connected isn't known, so no sign-in is asked for. A plan's own read
    // says that it is signed out, whatever became of the list of providers.
    const unsure = key === 'unknown' || (!planSignedOut(read) && models?.some((m) => makerOf(m) === id && m.ready === 'unknown') === true);
    const missing = !unsure && (planSignedOut(read) || (key !== null && (id === 'openai' || ev?.claude === null || read?.state === 'absent')));
    return { id, ...(!missing && id !== 'openai' && ev?.claude?.state === 'failed' ? { unread: true } : {}), ...(missing ? { connected: false, ...(onConnect ? { onConnect: () => onConnect(id) } : {}) } : {}) };
  });
}

/** The plan a provider's tile signs in to first; null: that provider is connected by its own sign-in or a key. */
export const planOfMaker = (id: string): plan.PlanMember | null => (id === 'claude' ? 'claude' : id === 'google' ? 'antigravity' : null);

/** What a press that needs a connection chooses where the page signs in to plans itself: the plan's model that was pressed, or the plan
 *  alone for its provider's button. null: a key or a provider's own sign-in, also where the computer's agent has no such plan. */
export function planPressed(ev: Evidence | null, provider?: string, spec?: string): string | null {
  const member = spec ? plan.planModelOf(spec)?.member : planOfMaker(provider ?? '');
  return member && !planLacks(ev, member) ? spec || plan.planSpec(member, '') : null;
}
