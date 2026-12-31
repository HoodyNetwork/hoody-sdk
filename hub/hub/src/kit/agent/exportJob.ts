import { finishWork } from './export/work';
import type { Part } from './export/choose';
import { countSteps, outputSteps, type Batch, type Choice } from './exportOutput';

export type Job = { count: Part } | { choice: Choice; copy: boolean };
function work(batch: Batch, job: Job) {
  return 'count' in job ? countSteps(batch, job.count) : outputSteps(batch, job.choice, job.copy);
}

type Result = number | { name: string; data: string | Uint8Array };
export const run = (batch: Batch, job: Job) => finishWork<Result>(work(batch, job));

export function localWriter(batch: Batch, signal: AbortSignal) {
  return async (job: Job): Promise<Result> => {
    const steps = work(batch, job);
    for (;;) {
      const until = performance.now() + 10;
      do {
        signal.throwIfAborted();
        const next = steps.next();
        if (next.done) return next.value;
      } while (performance.now() < until);
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
  };
}
