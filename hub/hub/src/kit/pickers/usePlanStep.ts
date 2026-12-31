// usePlanStep: where the sign-in to a person's plan stands from the moment the code is sent until its models stand in the list. Once
// a sign-in is done here, nothing goes back to "Sign in". It is said in ONE place, the sign-in's own line (PlanSignIn): the row keeps
// its plain line and the button its plain word meanwhile.
//
// Contract:
//   - `signing`: the code is on its way or being checked, or the plan is being switched on.
//   - `updating`: the plan's program there is too old for a Bot and is being updated (core plan job, `update`).
//   - `models`: signed in, and the page's own read does not have the models yet. The computer is read again every PLAN_STEP.everyMs.
//     `slow`: the same for longer than usual. `late`: the reads still do not know of the sign-in: said, with "Look again" (`look`)
//     first and a new sign-in second. It is still read now and then, so the models come by themselves.
//   - `in`: signed in, and nothing is waited for (a model of it was chosen by its name).
//   - The sign-in itself is core's (plan job): a list that was closed and opened again finds it done, and starts here with `models`.
import type { plan } from '@core';
import { useEffect, useRef, useState } from 'react';
import { useNow } from '../useNow';

/** How often the computer is read again after a sign-in, when the line says that it takes longer, when it says that something is
 *  not right, how often it is read after that, and until when. */
export const PLAN_STEP = { everyMs: 2_000, slowMs: 10_000, lateMs: 45_000, lateEveryMs: 10_000, endMs: 5 * 60_000 };

export interface PlanStep {
  readonly at: 'updating' | 'signing' | 'in' | 'models' | 'slow' | 'late';
  /** Whose sign-in it is. */
  readonly member: plan.PlanMember;
  /** Look again: read now, and wait as long again. */
  look(): void;
}

export interface PlanStepInput {
  /** Whose plan is chosen; null: an ordinary model. */
  member: plan.PlanMember | null;
  view: plan.PlanView | null;
  /** The page's own read knows that the plan can answer. */
  known: boolean;
  /** The plan alone was chosen and its models are not in the list yet. */
  models: boolean;
  /** Reads the computer again. */
  read: () => void;
}

/** Null: no sign-in was made here, or there is nothing left to say of it. */
export function usePlanStep({ member, view, known, models, read }: PlanStepInput): PlanStep | null {
  const done = member !== null && view?.at === 'done';
  const signing = member !== null && ((view?.at === 'link' && (view.code === 'sending' || view.code === 'checking')) || (view?.at === 'working' && view.doing === 'finish'));
  const waits = done && (!known || models);
  /** One wait: another sign-in, or a press on "Look again", starts it anew. */
  const [round, setRound] = useState(0);
  const key = waits ? `${member}|${view?.doneAt ?? 0}|${round}` : '';
  const now = useNow(waits, 1_000);
  const [since, setSince] = useState({ key, at: now });
  // Not `now`: in the draw that turns the clock on it is still the time of the opening, and a sign-in just done would read as late.
  if (since.key !== key) setSince({ key, at: Date.now() });
  const past = since.key === key ? Math.max(0, now - since.at) : 0;
  const newest = useRef(read);
  useEffect(() => { newest.current = read; });
  // The sign-in panel may have closed by the time the job finishes.
  const last = useRef({ key: '', at: 0 });
  useEffect(() => {
    if (key === '' || known) return;
    if (last.current.key !== key) {
      last.current = { key, at: now };
      newest.current();
    }
    // Half a tick less, so that a clock that ticks a moment early does not make it wait one tick more.
    else if (past < PLAN_STEP.endMs && now - last.current.at >= (past < PLAN_STEP.lateMs ? PLAN_STEP.everyMs : PLAN_STEP.lateEveryMs) - 500) {
      last.current.at = now;
      newest.current();
    }
  }, [key, known, now, past]);
  const look = () => {
    setRound((n) => n + 1);
    if (known) newest.current();
  };
  if (member === null) return null;
  if (view?.at === 'working' && view.doing === 'update') return { at: 'updating', member, look };
  if (signing) return { at: 'signing', member, look };
  if (!waits) return null;
  if (!models) return { at: 'in', member, look };
  if (!known && past >= PLAN_STEP.lateMs) return { at: 'late', member, look };
  return { at: past >= PLAN_STEP.slowMs ? 'slow' : 'models', member, look };
}
