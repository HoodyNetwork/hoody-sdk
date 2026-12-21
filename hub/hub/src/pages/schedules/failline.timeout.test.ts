// Vitest: a run that timed out with its error kept is one History can open, and the failed-run line names it (one rule
// for both, opensOutput): the kit keeps a timeout's error as the run's output, which was received and then reachable
// from neither place. A timeout with no output stays closed, as an ok run does.
import { describe, expect, it } from 'vitest';
import type { HistoryRun } from './data';
import { newestFailed, opensOutput } from './parts/failLine';

const run = (result: HistoryRun['result'], output?: string): HistoryRun => ({ id: `r-${result}`, at: 1, result, ...(output !== undefined ? { output } : {}) });

describe('a timed-out run with output', () => {
  it('is the run the failed-run line names when it is the newest', () => {
    expect(newestFailed([run('timeout', 'Timed out after 30 s'), run('ok')])?.result).toBe('timeout');
  });
  it('without output, it names nothing (there is nothing to open)', () => {
    expect(newestFailed([run('timeout'), run('ok')])).toBeNull();
  });
  it('output of only blanks is no output: nothing to name, and History does not open a blank row', () => {
    expect(newestFailed([run('timeout', ' \n\t \r\n'), run('ok')])).toBeNull();
    expect(opensOutput(run('timeout', '   '))).toBe(false);
    expect(opensOutput(run('timeout', '  Timed out after 30 s '))).toBe(true);
  });
});
