// A model of the person's own plan, Claude's or Google's, as the realm's default model (Settings → Default model): which one new chats
// start on, and how hard it thinks. The agent stores it in two settings, the model that plan starts with (PUT /acp/agents/claude/model or
// …/antigravity/model, Google's name there) and the agent new chats use (PUT /acp/default), and
// GET /acp/default reads both back. An older agent leaves `model` out: then nothing here is offered, and the section's own
// "Use Claude" stays the way. A change is held and checked again with the section's others (claudeHold.ts).
import { agent, plan } from '@core';
import { isStale, isUnknown, type Api } from './api';
import { delegatedOf } from './acp';
import type { ToggleResult } from './flows-claude';
import type { Outcome, Settled } from './types';

/** What GET /acp/default says of the default agent's own model: '' is its own default. `member`: whose plan it is (Claude's while none
 *  is the default). `models` and `efforts`: what Claude offers here, `google` the same of Google (a model's levels: planLevels). */
export interface PlanDefault { member: plan.PlanMember; google: agent.GoogleSet; model: string; effort: string; models: readonly { id: string; label: string; efforts?: readonly agent.Effort[] }[]; efforts: readonly agent.Effort[] }

/** The stored model and effort, or null when the answer does not say them (an older agent, a failed read). */
export function planDefaultOf(def: Settled<unknown> | null, acp: Settled<unknown> | null): PlanDefault | null {
  if (!def || !def.ok) return null;
  const on = delegatedOf(def.body);
  if (on === null) return null;
  const { model, effort } = def.body as { model?: unknown; effort?: unknown };
  if (typeof model !== 'string' || typeof effort !== 'string') return null;
  const { models, efforts } = agent.claudeSetOf(acp);
  return { member: on === plan.AGY ? plan.AGY : 'claude', google: agent.googleSetOf(acp?.ok ? acp.body : null), model, effort, models, efforts };
}

/** The spec the default row shows while a plan is the default, else null. */
export const planSpecOf = (d: PlanDefault | null | undefined, on: boolean): string | null => (d && on ? plan.planSpec(d.member, d.model) : null);

/** The levels a plan's model takes; none for an ordinary one. */
export function planLevels(d: PlanDefault | null | undefined, spec: string): readonly agent.Effort[] {
  const p = plan.planModelOf(spec);
  return !p ? [] : p.member === plan.AGY ? d?.google.efforts ?? [] : agent.claudeLevels(d, p.model);
}

/** A plan's model by name for a person, or null for an ordinary one. */
export function planNameOf(spec: string, d: PlanDefault | null | undefined): string | null {
  const p = plan.planModelOf(spec);
  const from = p?.member === plan.AGY ? d?.google.models : d?.models;
  return p ? plan.planModelName(spec, from?.find((m) => m.id === p.model)?.label ?? '') : null;
}

/** What the change sends. `agent`: Google's plan (absent: Claude's). `on`: that plan is the default already, so only its model or its thinking level changes. The setting is
 *  written whole: the one that does not change goes along as it is stored. */
export interface PlanPick { v: string; on: boolean; effort: string; agent?: typeof plan.AGY }

/** `kept`: the plan is not the default and new chats still use what they used (the first answer was lost before anything in use
 *  changed, or the second setting was refused). */
export type PlanResult = ToggleResult | { state: 'kept'; err: Outcome };

/** Stores the plan's model, then makes that plan the default, then reads both back. The model goes first: while it is not the
 *  default, nothing in use changes by it. */
export async function setPlanDefault(api: Pick<Api, 'acpModelPut' | 'acpDefaultPut' | 'acpDefault'>, realm: string, c: PlanPick): Promise<PlanResult> {
  const who = c.agent ?? 'claude';
  const model = await api.acpModelPut(realm, who, c.v, c.effort);
  if (isStale(model)) return { state: 'stale' };
  if (!model.ok && !isUnknown(model)) return { state: 'failed', err: model.err };
  if (!c.on) {
    if (!model.ok) return { state: 'kept', err: model.err };
    const on = await api.acpDefaultPut(realm, who);
    if (isStale(on)) return { state: 'stale' };
    if (!on.ok && !isUnknown(on)) return { state: 'kept', err: on.err };
  }
  return confirmPlanDefault(api, realm, c);
}

/** Check again: one read, nothing sent. Saved only when the agent says this plan is the default, on this model with this level. */
export async function confirmPlanDefault(api: Pick<Api, 'acpDefault'>, realm: string, c: Pick<PlanPick, 'v' | 'effort' | 'agent'>): Promise<ToggleResult> {
  const back = await api.acpDefault(realm);
  if (isStale(back)) return { state: 'stale' };
  const now = back.ok && delegatedOf(back.body) === (c.agent ?? 'claude') ? planDefaultOf(back, null) : null;
  return now !== null && now.model === c.v && now.effort === c.effort ? { state: 'saved' } : { state: 'not_confirmed' };
}
