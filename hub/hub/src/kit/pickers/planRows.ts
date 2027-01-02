// The short list a form shows in place of a picker: Hoody Free, then Claude, Gemini and ChatGPT. The same evidence and the same
// readiness as the one picker (modelViews, modelPickLogic): this only picks the few rows that stand in the form; the picker has
// them all. Pure.
//
// Rules:
//   - each of the three is ONE row under its plain name until it is connected: pressing it opens what it needs, right under it
//     (the person's sign-in, or the field for their key). Connected, it is its models by their own names;
//   - how it connects is what this computer's agent can really do: Claude's plan (through Claude Code), Google's account
//     (through Antigravity; a program that is missing is installed by the sign-in itself), the ChatGPT sign-in; where it can only
//     take a key, the key;
//   - all three always stand there, in this order: Claude, Gemini and ChatGPT are equal choices, and a person sees at once that
//     each is possible. No row leads nowhere: one that cannot be connected now (still being read, not read, an agent that can
//     neither sign in nor take a key for it, or names no model of it) carries `why`: a press says that and chooses nothing yet.
//     Before anything is read that holds for all three alike, and the list remembers the press by whose row it is (`of`): the read
//     says what it stands for. A plan whose own read failed beside a list of models that was read keeps its row:
//     pressing it says what is wrong;
//   - a plan's row not connected yet is the plan alone, never a model nobody picked: once it is connected its models stand there
//     and none is chosen (planAwaitsPick). A model of it that was chosen stands in that one row by its name, never beside it. A
//     provider's plain row connects the account without picking a model;
//   - the model in use that is not among them (picked in "More models") is added, so what is chosen always shows.
import { agent, plan, providers } from '@core';
import type { IconName } from '../icons';
import { howOf } from './modelViews';
import { planAwaitsPick, planConnected, planName, planRead, planSignedOut } from './planName';

type Evidence = providers.Evidence;

/** Where a row's answers are paid from; `signClaude` and `signGoogle`: from the person's plan once they are signed in, so the row says that. */
export type RowMark = 'free' | 'claude' | 'signClaude' | 'antigravity' | 'signGoogle' | 'chatgpt' | 'key' | 'none';
const SIGN = { claude: 'signClaude', antigravity: 'signGoogle' } as const satisfies Record<plan.PlanMember, RowMark>;

/** What connects a provider's own row, right under it (kit RowSetup). */
export interface RowConnect {
  readonly provider: string;
  /** The provider's own sign-in (ChatGPT's, Grok's), or its key. */
  readonly how: 'signin' | 'key';
  /** The row is the provider's, under its plain name: connected, the person picks one of its models. Else the row is a model. */
  readonly any: boolean;
}

/** Why a row can be neither used nor connected now: what the computer offers is being read, could not be read, only the plan's
 *  program is not on the computer (`missing`), or its agent does not offer it. */
export type RowWhy = 'reading' | 'unread' | 'missing' | 'none';

export interface FormRow {
  /** The model; with `why` or `connect.any` no model (`openai/`), only the row's own id: it is never chosen. */
  readonly spec: string;
  readonly label: string;
  readonly icon: IconName;
  readonly mark: RowMark;
  /** Can answer now; `needs`: it is connected first; `unknown`: not read, or it could not be told. */
  readonly state: 'ready' | 'needs' | 'unknown';
  /** Only on a provider's row that is not connected yet (a plan's row is signed in by PlanSignIn). */
  readonly connect?: RowConnect;
  /** A press on it says this and chooses nothing. */
  readonly why?: RowWhy;
  readonly whyText?: string;
  /** Whose row it is: Claude's, Gemini's or ChatGPT's. */
  readonly of?: RowOf;
}

/** One of the three. `press`: what its plain name stands for by now, for a press made before the computer was read; null while that is
 *  not known, and where its models stand there to pick from. */
export interface RowOf {
  readonly provider: string;
  readonly name: string;
  readonly press: string | null;
}

interface Member {
  readonly plan: plan.PlanMember | null;
  readonly provider: string;
  /** Its name before it is connected (a brand: never translated); `keyed`: where only a key connects it. */
  readonly name: string;
  readonly keyed: string;
  readonly icon: IconName;
}
const MEMBERS: readonly Member[] = [
  { plan: 'claude', provider: 'anthropic', name: 'Claude', keyed: 'Claude', icon: 'claude' },
  { plan: agent.AGY, provider: 'google', name: 'Gemini', keyed: 'Gemini', icon: 'gemini' },
  { plan: null, provider: 'openai', name: 'ChatGPT', keyed: 'OpenAI', icon: 'openai' },
];

const stateOf = (ev: Evidence | null, spec: string): FormRow['state'] => {
  if (!ev) return 'unknown';
  const r = providers.readinessOf(ev, spec);
  return r === 'ready' ? 'ready' : r === 'needs_key' ? 'needs' : 'unknown';
};

/** A plan's rows, or null where this computer's agent has no such plan. Signed in and only not switched on is connected: the
 *  Hub switches it on by itself. */
function planPart(ev: Evidence | null, m: Member & { plan: plan.PlanMember }, chosen: string, runs: boolean): FormRow[] | null {
  const read = planRead(ev, m.plan);
  // Only its program is missing: the sign-in installs it on the way, so the row is the plan's, as for one that is signed out.
  const missing = runs && read?.state === 'absent' && read.missing === true;
  if ((read?.state === 'absent' && !missing) || (read === null && (m.plan !== 'claude' || (ev?.claude === null && ev.catalogue.state === 'ok')))) return null;
  // Nothing of the computer is read: Claude waits as the other two do (bareRow). One that is chosen already keeps its row.
  if (read === null && ev?.catalogue.state !== 'ok' && plan.planModelOf(chosen)?.member !== m.plan) return null;
  const rows = plan.planRows(m.plan, read?.models, m.name).short;
  const connected = planConnected(read);
  const row = (spec: string, label: string): FormRow => ({
    spec, label, icon: m.icon, mark: m.plan, state: stateOf(ev, spec),
    of: { provider: m.provider, name: m.name, press: connected ? plan.planSpec(m.plan, '') : spec },
  });
  if (connected) return rows.map((r) => row(r.spec, r.label));
  const own = plan.planModelOf(chosen)?.member === m.plan ? chosen : plan.planSpec(m.plan, '');
  const plain = plan.planStandIn(own);
  // Where the plan cannot run at all, signing in would not help: the row does not ask for it.
  return [{ ...row(own, plain ? m.name : planName(ev, own)), ...(runs && (missing || planSignedOut(read)) ? { mark: SIGN[m.plan] } : {}) }];
}

/** A provider's rows from the catalogue: its models once it is connected, else the one row that connects it. */
function providerPart(ev: Evidence | null, m: Member, word: string, chosen: string): FormRow[] {
  const cat = ev?.catalogue.state === 'ok' ? ev.catalogue.value.cat : null;
  const p = cat?.byId[m.provider];
  if (!cat || !p || p.custom) return [];
  const models = cat.models.filter((x) => cat.byPrefix[providers.prefixOf(x.spec)]?.id === m.provider);
  const { state, pay } = providers.providerState(cat, p);
  if (state === 'ready') {
    const mark: RowMark = pay === 'plan' && m.provider === 'openai' ? 'chatgpt' : 'key';
    const ready = models.filter((x) => stateOf(ev, x.spec) === 'ready');
    const shown = providers.leadModels(ready).map((x): FormRow => ({
      spec: x.spec, label: providers.modelNameOf(x.spec, cat, word), icon: m.icon, mark, state: 'ready',
    }));
    // One model alone is what its name stands for; of several the person picks. So does one that a key pays: before the read the
    // row spoke of the plan or the account, and nobody agreed to the key.
    const of: RowOf = { provider: m.provider, name: m.name, press: ready.length === 1 && mark !== 'key' ? ready[0]!.spec : null };
    return shown.map((r) => ({ ...r, of }));
  }
  const how = howOf(cat, m.provider);
  if (state !== 'needs_key' || p.count === 0 || (how !== 'key' && how !== 'chatgpt')) return [];
  const signin = how === 'chatgpt';
  const own = providers.SPEC_RE.test(chosen) && providers.prefixOf(chosen) === p.prefix ? chosen : null;
  const spec = own ?? `${m.provider}/`;
  return [{
    spec, label: own ? providers.modelNameOf(own, cat, word) : signin ? m.name : m.keyed, icon: m.icon, mark: signin ? 'chatgpt' : 'key', state: 'needs',
    connect: { provider: m.provider, how: signin ? 'signin' : 'key', any: own === null },
    of: { provider: m.provider, name: m.name, press: spec },
  }];
}

/** The row of one that can be neither used nor connected now, with why. `plans: false`: only a key could connect Claude or Gemini. */
function bareRow(ev: Evidence | null, m: Member, plans: boolean): FormRow {
  const read = ev?.catalogue ?? null;
  const cat = read?.state === 'ok' ? read.value.cat : null;
  const p = cat?.byId[m.provider];
  // The plans' own read failed: whether this computer has Google's is then not known, and "doesn't offer it" would be a guess.
  const planUnread = m.plan !== null && plans && ev?.claude?.state === 'failed';
  const programMissing = m.plan !== null && plans && planRead(ev, m.plan)?.missing === true;
  const said = cat && p && !p.custom ? providers.providerState(cat, p).state : null;
  // Connected, and none of its models came with the ready ones (that list failed, or left them out): it is offered, so read again.
  const modelsUnread = said === 'ready' && p?.count !== 0;
  const why: RowWhy = read === null || read.state === 'loading' ? 'reading'
    : cat === null || planUnread || said === 'unknown' || modelsUnread ? 'unread'
    : programMissing ? 'missing' : 'none';
  return {
    spec: `${m.provider}/`, label: m.name, icon: m.icon, mark: m.plan === null ? 'chatgpt' : plans ? m.plan : 'key', state: 'unknown', why,
    of: { provider: m.provider, name: m.name, press: null },
  };
}

/** Any model's name for a person: the ONE function behind a Bot's model wherever it is named (lists, cards, header, details). */
export function modelName(ev: Evidence | null, spec: string, word: string): string {
  // Its row has this name in every list; without the catalogue (still loading) its id would show first.
  if (spec === providers.FREE) return providers.FREE_NAME;
  return planName(ev, spec) || providers.modelNameOf(spec, ev?.catalogue.state === 'ok' ? ev.catalogue.value.cat : null, word);
}

/** The model of `provider` to use once it is connected: `spec` when it is ready, else the first ready one; null while none is. */
export function readyOf(ev: Evidence | null, provider: string, spec: string): string | null {
  if (!ev || ev.catalogue.state !== 'ok') return null;
  const cat = ev.catalogue.value.cat;
  if (cat.byPrefix[providers.prefixOf(spec)]?.id === provider && providers.readinessOf(ev, spec) === 'ready') return spec;
  const ready = cat.models.filter((m) => cat.byPrefix[providers.prefixOf(m.spec)]?.id === provider && providers.readinessOf(ev, m.spec) === 'ready');
  return providers.leadModels(ready)[0]?.spec ?? null;
}

/** The rows of the form's list. `chosen`: the spec in use; `word`: the neutral name of a model with none; `plans: false`: the
 *  computer cannot run this on a plan at all, so Claude and Gemini are offered by key alone; `saved`: the chosen one is what is
 *  saved already, so it goes by its own name though it is not connected now. */
export function formRows(ev: Evidence | null, o: { chosen: string; word: string; free: string; plans?: boolean; saved?: boolean }): FormRow[] {
  const cat = ev?.catalogue.state === 'ok' ? ev.catalogue.value.cat : null;
  const out: FormRow[] = [{ spec: providers.FREE, label: o.free, icon: 'logo', mark: 'free', state: stateOf(ev, providers.FREE) }];
  // A plan's model chosen before (on another computer) keeps its one row where the plan cannot run: what is wrong stands there.
  const held = plan.planModelOf(o.chosen)?.member ?? null;
  const saved = o.saved === true;
  for (const m of MEMBERS) {
    const rows = (m.plan !== null && (o.plans !== false || m.plan === held) ? planPart(ev, { ...m, plan: m.plan }, o.chosen, o.plans !== false) : null) ?? providerPart(ev, m, o.word, o.chosen);
    // A model of it that is in use stands for it (added below), never beside a second row.
    out.push(...(rows.length > 0 || o.chosen.startsWith(`${m.provider}/`) ? rows : [bareRow(ev, m, o.plans !== false)]));
  }
  // The plan alone is pressed: its models stand in the list, and it is no row beside them. One that is saved is what is in use.
  // Keep the setup step mounted until it has handed back a ready model.
  const pending = MEMBERS.find((m) => o.chosen === `${m.provider}/`);
  if (pending && !out.some((r) => r.spec === o.chosen)) {
    out.push({ spec: o.chosen, label: pending.name, icon: pending.icon, mark: 'none', state: 'unknown', why: 'reading' });
  }
  if (o.chosen !== '' && !out.some((r) => r.spec === o.chosen) && (saved || !planAwaitsPick(ev, o.chosen))) {
    const p = plan.planModelOf(o.chosen);
    const pid = !p && cat ? cat.byPrefix[providers.prefixOf(o.chosen)] : undefined;
    const said = cat && pid ? providers.providerState(cat, pid) : null;
    const how = cat && pid && said?.state === 'needs_key' ? howOf(cat, pid.id) : null;
    out.push({
      spec: o.chosen, label: modelName(ev, o.chosen, o.word), icon: MEMBERS.find((m) => (p ? m.plan === p.member : m.provider === pid?.id))?.icon ?? 'ai',
      mark: p ? p.member : pid?.id === 'openai' && said?.pay === 'plan' ? 'chatgpt' : said?.pay === 'own_key' ? 'key' : said?.pay === 'included' ? 'free' : 'none', state: stateOf(ev, o.chosen),
      ...(pid && (how === 'key' || how === 'chatgpt' || how === 'grok') ? { connect: { provider: pid.id, how: how === 'key' ? ('key' as const) : ('signin' as const), any: false } } : {}),
    });
  }
  return out;
}
