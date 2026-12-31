import type { StepView } from './source';

/** How a step's recorded text reads: a command is carried as `$ …`, one started in the background as `[bg] $ …`. */
export function stepText(summary: string | undefined): { text: string; command: boolean; background: boolean } {
  const raw = summary ?? '';
  const m = /^(\[bg\] )?\$ /.exec(raw);
  return { text: m ? raw.slice(m[0].length) : raw, command: !!m, background: !!m?.[1] };
}

/** How a step went, as a word (SessionView.strings). */
export const STEP_WORD: Record<StepView['state'], `sv.step.${StepView['state']}`> = {
  running: 'sv.step.running', ok: 'sv.step.ok', failed: 'sv.step.failed', unknown: 'sv.step.unknown', waits: 'sv.step.waits',
  notDone: 'sv.step.notDone', denied: 'sv.step.denied', notDecided: 'sv.step.notDecided',
};
