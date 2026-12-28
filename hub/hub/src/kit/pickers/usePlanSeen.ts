// usePlanSeen: what a list of models draws of the person's own plans just after a sign-in. The sign-in is done here (core's plan job),
// and the page's newest read of the computer does not know of it yet: such a read says "sign in", and a list drawn from it would send
// the person back to a step they have just finished.
//
// Contract:
//   - `ev`: the same evidence, in which a plan that was signed in to here reads "not known" instead of "signed out" while the read
//     lags behind. For drawing only: what may be chosen, saved or sent is judged on the evidence itself.
//   - `lags`: the plans this holds for now. `done`: the plans whose sign-in here stands, whatever the read says.
//   - A read ends a sign-in only as core `planOver` has it (usePlanView), so signed out for real is shown again.
//   - `read` given: the computer is read again every PLAN_STEP.everyMs while a plan lags, as usePlanStep does it.
import { plan, providers, type Target } from '@core';
import { useMemo } from 'react';
import { planConnected, planRead } from './planName';
import { usePlanJob, usePlanView, type PlanSaw } from './PlanSignIn';
import { usePlanStep } from './usePlanStep';

type Evidence = providers.Evidence;
type By = Readonly<Record<plan.PlanMember, boolean>>;

/** What a read of the computer says of a plan, for usePlanView; null while it says nothing. `bot`: it is wanted for a Bot. */
export function planSaw(ev: Evidence | null, member: plan.PlanMember, bot = false): PlanSaw | null {
  if (ev?.claude?.state !== 'ok') return null;
  const r = providers.readinessOf(ev, plan.planSpec(member, ''));
  return { from: ev.from ?? ev.at, can: r === 'ready' ? true : r === 'needs_key' ? false : null, ...(bot && member === 'claude' ? { old: ev.claude.value.old === true } : {}) };
}

const unsaid = <T extends { state: string; login?: unknown }>(read: T): T => ({ ...read, state: 'unknown', login: undefined });

/** `realm` null: the page has none, so nothing is known of a sign-in. */
export function usePlanSeen(ev: Evidence | null, target: Target | null, realm: string | null, o: { bot?: boolean; read?: () => void } = {}): { ev: Evidence | null; lags: By; done: By } {
  const at = realm === null ? null : target;
  const bot = o.bot === true;
  const claude = usePlanView(usePlanJob('claude', at, realm ?? ''), planSaw(ev, 'claude', bot));
  const google = usePlanView(usePlanJob('antigravity', at, realm ?? ''), planSaw(ev, 'antigravity'));
  const doneClaude = claude?.at === 'done' && !(bot && claude.old === true);
  const doneGoogle = google?.at === 'done';
  const behind = (member: plan.PlanMember): boolean => {
    const read = planRead(ev, member);
    return read !== null && !planConnected(read);
  };
  const lagsClaude = doneClaude && behind('claude');
  const lagsGoogle = doneGoogle && behind('antigravity');
  const member = o.read === undefined ? null : lagsClaude ? 'claude' : lagsGoogle ? 'antigravity' : null;
  usePlanStep({ member, view: member === 'claude' ? claude : google, known: false, models: true, read: o.read ?? (() => undefined) });
  const shown = useMemo((): Evidence | null => {
    if (ev?.claude?.state !== 'ok' || (!lagsClaude && !lagsGoogle)) return ev;
    const { google: g, ...own } = ev.claude.value;
    const other = lagsGoogle && g ? unsaid(g) : g;
    return { ...ev, claude: { state: 'ok', value: { ...(lagsClaude ? unsaid(own) : own), ...(other ? { google: other } : {}) } } };
  }, [ev, lagsClaude, lagsGoogle]);
  return { ev: shown, lags: { claude: lagsClaude, antigravity: lagsGoogle }, done: { claude: doneClaude, antigravity: doneGoogle } };
}
