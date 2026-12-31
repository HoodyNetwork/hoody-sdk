// What the agent said of a person's plan in the evidence a model list holds, and the name of a plan's model from it. Pure.
import { plan, type providers } from '@core';

type Evidence = providers.Evidence;

export interface PlanRead {
  readonly state: 'ready' | 'setup' | 'unknown' | 'absent';
  readonly login?: 'in' | 'out';
  readonly models: readonly { id: string; label: string }[];
  /** With `absent`: only the plan's program is missing there; the agent knows the plan. */
  readonly missing?: true;
}

/** What the agent says of a plan; null while it is not read, or the read failed. */
export function planRead(ev: Evidence | null, member: plan.PlanMember): PlanRead | null {
  if (ev?.claude?.state !== 'ok') return null;
  return member === 'claude' ? ev.claude.value : (ev.claude.value.google ?? { state: 'absent', models: [] });
}

/** This computer's agent has no such plan at all, so only a key connects its provider. A plan whose program is missing is there: its
 *  sign-in installs it. */
export const planLacks = (ev: Evidence | null, member: plan.PlanMember): boolean => {
  const read = planRead(ev, member);
  return read?.state === 'absent' && read.missing !== true;
};

/** The plan answers here, or the person is signed in to it and only its switch is off (the Hub switches it on by itself). */
export const planConnected = (read: PlanRead | null): boolean => read !== null && (read.state === 'ready' || read.login === 'in');

/** The agent answered, and the person is not signed in to the plan here; never while that is not known. */
export const planSignedOut = (read: PlanRead | null): boolean =>
  read !== null && read.state !== 'absent' && !planConnected(read) && !(read.state === 'unknown' && read.login === undefined);

/** The model a plan not connected yet stands for in a list: the one in use, else the first of its short list, else its own default. */
export const planFirst = (ev: Evidence | null, member: plan.PlanMember, value: string): string =>
  plan.planModelOf(value)?.member === member ? value : (plan.planRows(member, planRead(ev, member)?.models, '').short[0]?.spec ?? plan.planSpec(member, ''));

/** Whether `spec` is a plan alone ("Claude" was pressed, no model of it) that is connected and names its models: the list then
 *  shows those with none chosen, and the person picks. */
export function planAwaitsPick(ev: Evidence | null, spec: string): boolean {
  const p = plan.planModelOf(spec);
  if (p === null || p.model !== '') return false;
  const read = planRead(ev, p.member);
  return planConnected(read) && plan.planRows(p.member, read?.models, '').short.some((r) => r.spec !== spec);
}

/** The real model behind one chosen under its plan's plain name, by what the agent names now (core plan.planPick); null while
 *  there is nothing to change. */
export function planSettled(ev: Evidence | null, spec: string): string | null {
  const p = plan.planModelOf(spec);
  const to = p ? plan.planPick(spec, planRead(ev, p.member)?.models) : spec;
  return to === spec ? null : to;
}

/** A plan model's name for a person ('' for an ordinary model): the name its row carries, else what its id spells. */
export function planName(ev: Evidence | null, spec: string): string {
  const p = plan.planModelOf(spec);
  return plan.planModelName(spec, p ? (planRead(ev, p.member)?.models.find((m) => m.id === p.model)?.label ?? '') : '');
}
