// How far a computer is that somebody waits for, in the few steps that a person is told (kit/states/ComputerWait draws them).
import type { RestartView } from '@core';

/** The three steps in their order, then the ways it can end. */
export const WAIT_STEPS = ['reach', 'restart', 'programs'] as const;
export type WaitStep = (typeof WAIT_STEPS)[number] | 'done' | 'notSent' | 'slow' | 'refused';
export const waitGoesOn = (step: WaitStep): step is (typeof WAIT_STEPS)[number] => (WAIT_STEPS as readonly string[]).includes(step);

export interface Waiting {
  readonly step: WaitStep;
  /** When it was pressed here; null: nobody here knows since when, and no seconds are shown. */
  readonly since: number | null;
  /** When it was sent: what takes long is counted from here. The page may be left from here on, too. */
  readonly sentAt: number | null;
  /** The computer's id: where several are waited for, and where another form of the same wait takes the place of this one. */
  readonly of?: string;
  /** A start of a computer that was off: there is nothing to reach and nothing to restart, so no steps are listed. */
  readonly starts?: true;
  /** It is known to run the newest version: the good end may say "up to date". */
  readonly current?: boolean;
  /** The steps that are behind it, where that does not follow from the step itself. */
  readonly passed?: number;
  /** The sentence of another end than the step's own. */
  readonly says?: WaitLine;
  /** It does not wait for the computer, which answers: something else has to end first. `queue` says so when that takes long, in place
   *  of "isn't answering". */
  readonly queued?: true;
  readonly queue?: string;
  /** A sentence of its own in place of the step's (somebody else's change, no right to restart). */
  readonly line?: string;
  /** The sentences of its own that can come: the room for them is there from the start. */
  readonly lines?: readonly string[];
}

export interface WaitFacts {
  readonly since: number | null;
  /** When the request left; null while it still waits for its turn. */
  readonly sentAt: number | null;
  /** It is proven that the computer is on again (core restartServed). */
  readonly served: boolean;
  readonly current: boolean;
  /** What was asked for is a start (core restartStarts); the ends don't say it themselves. */
  readonly starts?: boolean;
}

/** Null: nothing is waited for, and nothing ended that has to be told. */
export function waitingOf(view: RestartView, { since, sentAt, served, current, starts: start = false }: WaitFacts): Waiting | null {
  const starts = start || ((view.at === 'working' || view.at === 'ready') && view.op === 'start') ? { starts: true as const } : {};
  const over = { since: null, sentAt: null, ...starts };
  switch (view.at) {
    case 'working': {
      // Pressed here and not gone out: it can still be taken back, whatever core does for it.
      const queued = since !== null && sentAt === null && (view.doing === 'restarting' || view.doing === 'starting' || view.doing === 'checking');
      const waits = queued || view.doing === 'looking' || view.doing === 'waiting' || view.doing === 'busy';
      if (waits && !starts.starts) return { step: 'reach', since, sentAt: null, ...(queued ? { queued } : {}) };
      // "starting" of core says only that the agent is down, and "checking" that it is asked again: that it is on is a fact of its own.
      return { step: served ? 'programs' : 'restart', since, sentAt, ...starts };
    }
    // One that only had to be reached, or that could do by then what it should, was not restarted: that step gets no tick.
    case 'ready': return { ...over, step: 'done', current, ...(served && !view.current ? {} : { passed: 1 }) };
    // What became of somebody else's change is not known: "was not restarted" would say too much.
    case 'notSent': return view.other ? { ...over, step: 'slow', says: 'notSent', passed: 0 } : { ...over, step: 'notSent', passed: 0 };
    case 'slow': return { ...over, step: 'slow', passed: served ? 2 : 1 };
    case 'refused': return { ...over, step: 'refused', passed: 1 };
    default: return null;
  }
}

/** How many steps have their tick. */
export const waitPassed = ({ step, passed }: Waiting): number => passed ?? (step === 'done' ? WAIT_STEPS.length : Math.max(0, (WAIT_STEPS as readonly string[]).indexOf(step)));

/** After so many seconds the sentence changes: once when it is longer than usual, once when it is long. */
export const WAIT_LONG_S = 20;
export const WAIT_LONGER_S = 60;
export type WaitLine = 'reach' | 'reach20' | 'reach60' | 'usual' | 'restart20' | 'restart60' | 'switchedOn' | 'programs' | 'done' | 'notSent' | 'slow' | 'refused';

/** The sentence under the steps. `waited`: seconds since the press; `gone`: seconds since it was sent. */
export function waitLine({ step, starts, says }: Waiting, waited: number | null, gone: number | null): WaitLine {
  const late = (s: number | null): '' | '20' | '60' => (s === null || s < WAIT_LONG_S ? '' : s < WAIT_LONGER_S ? '20' : '60');
  if (says) return says;
  if (step === 'reach') return `reach${late(waited)}`;
  if (step !== 'restart' && step !== 'programs') return step;
  const l = late(gone);
  // "Still restarting" would be untrue of one that is on again, or that was off.
  if (l) return l === '60' && step === 'restart' && !starts ? 'restart60' : 'restart20';
  return step === 'programs' ? 'programs' : starts ? 'switchedOn' : 'usual';
}

/** The sentence as it is said: the place's own, or the step's. "You can cancel" only where one can (`cancels`). */
export function lineOf(wait: Waiting, waited: number | null, gone: number | null, cancels: boolean, say: (key: `line.${WaitLine}`) => string): string {
  const key = waitLine(wait, cancels || waited === null ? waited : Math.min(waited, WAIT_LONGER_S - 1), gone);
  return wait.line ?? (wait.queue !== undefined && (key === 'reach20' || key === 'reach60') ? wait.queue : say(`line.${key}`));
}

/** Every sentence that can come while the piece stands: the room for the longest is there from the start. */
export const WAIT_LINES: readonly WaitLine[] = ['reach', 'reach20', 'reach60', 'usual', 'restart20', 'restart60', 'switchedOn', 'programs', 'done', 'notSent', 'slow', 'refused'];
