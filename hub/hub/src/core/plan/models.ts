// A plan's models are models like any other. This is the ONE place that knows how a picked model reaches the agent: a spec
// (`claude-code/claude-opus-5-6`, `antigravity/gemini-3-pro`, or an ordinary catalogue spec) on one side, and on the
// other what a Bot is made with: `backend`, the delegated agent and its model id. Every list draws its rows from here,
// so no page builds the pair (backend, model) itself. Nothing here lists models of its own: they come from the agent
// (GET /acp/agents: `claude_code` and `antigravity`); an agent that names none offers the plan's default model alone.
import { claudeModelOf, claudeSpec } from '../agent/claude';
import { agyLiveModelOf, agyLiveSpec } from '../agent/live';
import { leadModels, rankModels } from '../providers/rank';
import { AGY, type PlanMember } from './read';

/** What a Bot's conversation runs on, as the create and settings bodies say it. */
export interface PlanLead {
  backend: 'llm' | 'acp';
  /** The plan's model id ('' = its default) on 'acp'; '' on 'llm' (the catalogue spec is the Bot's own `model`). */
  model: string;
  /** On 'acp': absent for Claude, 'antigravity' for Google. */
  agent?: 'antigravity';
}

/** Only these two agents restrict which plans can run their tools. */
export function startBlock(agent: string, spec: string, writerClaude: boolean): 'claude' | 'google' | null {
  if (agent !== 'script-writer' && agent !== 'github-installer') return null;
  const member = planModelOf(spec)?.member;
  if (member === AGY) return 'google';
  return member === 'claude' && (agent === 'github-installer' || !writerClaude) ? 'claude' : null;
}

/** One row of a plan in a model list. */
export interface PlanRow {
  readonly spec: string;
  readonly label: string;
  readonly member: PlanMember;
}

/** The plan and model id a spec names, or null for an ordinary model. */
export function planModelOf(spec: string): { member: PlanMember; model: string } | null {
  const c = claudeModelOf(spec);
  if (c !== null) return { member: 'claude', model: c };
  const g = agyLiveModelOf(spec);
  return g !== null ? { member: AGY, model: g } : null;
}

/** The spec of a plan's model ('' = its default). */
export const planSpec = (member: PlanMember, model: string): string => (member === AGY ? agyLiveSpec(model) : claudeSpec(model));

/** The spec a Bot's stored choice is: its plan's model, or `model` (the ordinary spec) when it runs on none. */
export const specOfLead = (lead: PlanLead, model: string): string => (lead.backend === 'acp' ? planSpec(lead.agent === AGY ? AGY : 'claude', lead.model.trim()) : model);

/** What picking `spec` means for a Bot. */
export function leadOfSpec(spec: string): PlanLead {
  const p = planModelOf(spec);
  return p ? { backend: 'acp', model: p.model, ...(p.member === AGY ? { agent: 'antigravity' as const } : {}) } : { backend: 'llm', model: '' };
}

const FULL = /^(?:claude-)([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?(?:\[[a-z0-9]+\])?$/;
const ALIAS = /^[a-z]+$/;
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** A Claude model's name for a person: the agent's own label, else the name its id spells (family and version, or the family
 *  alone where the id is an alias), else the id. */
export function claudeName(id: string, label = ''): string {
  if (label !== '' && label !== id) return label;
  const m = FULL.exec(id);
  if (m) return `Claude ${cap(m[1] as string)} ${m[2]}${m[3] ? `.${m[3]}` : ''}${/\[1m\]$/.test(id) ? ' (1M)' : ''}`;
  return ALIAS.test(id) ? `Claude ${cap(id)}` : id;
}

/** A plan's model by its spec, for a person ('' for an ordinary model): the ONE name of it in every list, card and header.
 *  `label`: the agent's own label of that id, where the caller has read it. */
export function planModelName(spec: string, label = ''): string {
  const p = planModelOf(spec);
  if (!p) return '';
  if (p.member === AGY) return label || p.model || 'Gemini';
  return p.model === '' ? 'Claude' : claudeName(p.model, label);
}

/** A model chosen under its plan's plain name ("Claude"): the plan's default, or an alias the agent named before the program
 *  was there. It stands for a real one until the agent names them (planPick). */
export function planStandIn(spec: string): boolean {
  const p = planModelOf(spec);
  return p !== null && (p.model === '' || (p.member === 'claude' && ALIAS.test(p.model)));
}

/** The model of a plan the Hub starts on while the person has picked none, from the models the agent names: for Claude the newest of
 *  the strongest family it has (the order below), else the first of the short list; '' while it names none. */
export function planStart(member: PlanMember, models: readonly { id: string; label: string }[] | null | undefined): string {
  if (!models || models.length === 0) return '';
  return startOf(member, candidates(member, models, ''));
}

function startOf(member: PlanMember, { short, all }: { short: PlanRow[]; all: PlanRow[] }): string {
  const family = (rows: readonly PlanRow[], f: string) => rows.find((r) => new RegExp(`[/-]${f}(?:-|$)`).test(r.spec));
  const best = member === 'claude' ? family(short, 'opus') ?? family(all, 'opus') ?? family(short, 'sonnet') ?? family(all, 'sonnet') : undefined;
  return (best ?? short[0])?.spec ?? '';
}

/** The model a stand-in is, by the models the agent names now: an alias is the newest of its family, the default is planStart. The
 *  spec itself while the agent names none of them. */
export function planPick(spec: string, models: readonly { id: string; label: string }[] | null | undefined): string {
  const p = planModelOf(spec);
  if (!p || !planStandIn(spec) || !models || models.length === 0) return spec;
  if (p.model === '') return planStart(p.member, models) || spec;
  return candidates(p.member, models, '').short.find((r) => familyOf(planModelOf(r.spec)?.model ?? '') === p.model)?.spec ?? spec;
}

const familyOf = (id: string): string | null => FULL.exec(id)?.[1] ?? (ALIAS.test(id) ? id : null);
const versionOf = (id: string): number => {
  const m = FULL.exec(id);
  return m ? Number(m[2]) * 100 + Number(m[3] ?? 0) : -1;
};

export function planRows(member: PlanMember, models: readonly { id: string; label: string }[] | null | undefined, name: string): { short: PlanRow[]; all: PlanRow[] } {
  const choices = candidates(member, models, name);
  const start = startOf(member, choices);
  // Ranking preserves input order on ties. Give the default the first place in a tie.
  const rows = choices.all.sort((a, b) => Number(b.spec === start) - Number(a.spec === start));
  return { short: leadModels(rows), all: rankModels(rows) };
}

// Startup and alias resolution use the agent's order independently of the display order.
function candidates(member: PlanMember, models: readonly { id: string; label: string }[] | null | undefined, name: string): { short: PlanRow[]; all: PlanRow[] } {
  const row = (m: { id: string; label: string }): PlanRow => ({ spec: planSpec(member, m.id), label: member === 'claude' ? claudeName(m.id, m.label) : m.label, member });
  const listed = models ?? [];
  if (listed.length === 0) {
    const only: PlanRow = { spec: planSpec(member, ''), label: name, member };
    return { short: [only], all: [only] };
  }
  if (member === AGY) return { short: [row(listed[0]!)], all: listed.map(row) };
  const full = new Set(listed.filter((m) => FULL.test(m.id)).map((m) => familyOf(m.id)));
  const kept = listed.filter((m) => !(ALIAS.test(m.id) && full.has(m.id)));
  const best = new Map<string, { id: string; label: string }>();
  for (const m of kept) {
    const f = familyOf(m.id) ?? m.id;
    const was = best.get(f);
    if (!was || versionOf(m.id) > versionOf(was.id)) best.set(f, m);
  }
  const short = kept.filter((m) => best.get(familyOf(m.id) ?? m.id) === m).slice(0, 4);
  return { short: short.map(row), all: kept.map(row) };
}
