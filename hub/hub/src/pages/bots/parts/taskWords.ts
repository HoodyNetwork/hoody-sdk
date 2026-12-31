// A task's words, shared by the web and terminal task cells and the task view: its title as shown, the second line of its
// row (task.logic taskLineOf) and an elapsed time in words. Untrusted text (titles, summaries, reports) is put on one line with
// secrets hidden before it is shown.
import { runLine, runningWords, type RunView } from '@ask/io';
import type { Translate } from '@kit';
import type { Delegate } from '../data';
import { lineTool } from '../gateWhole';
import { plainLine, scrubSecrets } from '../logic';
import { elapsedOf, type BackgroundWords, type Elapsed, type StateWord, type StepWord, type TaskLine } from '../task.logic';
import type strings from '../strings.en.json';
import { reportLine, reportOf } from './taskReport.pure';

type T = Translate<typeof strings>;

/** A task's title: on one line, secrets hidden, "Untitled task" for none. Whole up to a length no title has: the place that shows it
 *  cuts it by its own width. */
export function taskTitle(task: Pick<Delegate, 'title'>, t: T): string {
  return plainLine(scrubSecrets(task.title), 400) || t('work.untitled');
}

const STEP_KEY: Record<StepWord, 'work.step.command' | 'work.step.read' | 'work.step.write' | 'work.step.web' | 'work.step.workflow' | 'work.step.other' | 'work.step.model'> = {
  command: 'work.step.command', read: 'work.step.read', write: 'work.step.write', web: 'work.step.web', workflow: 'work.step.workflow', other: 'work.step.other', model: 'work.step.model',
};

/** A task's state word's string (work.state.*), each key written out so the page's text checks can read it. */
export const STATE_KEY: Record<StateWord, `work.state.${StateWord}`> = {
  working: 'work.state.working', waiting: 'work.state.waiting', question: 'work.state.question', needsYou: 'work.state.needsYou',
  idle: 'work.state.idle', stopping: 'work.state.stopping', closed: 'work.state.closed',
};

/** Its work is over and its last report says that it failed. */
export const taskFailed = (d: Pick<Delegate, 'state' | 'lastReport'>): boolean =>
  (d.state === 'idle' || d.state === 'closed') && !!d.lastReport && reportOf(d.lastReport, { short: true }).state === 'failed';

/** An elapsed time in words ("4 min", "2 hr", "3 days", "Less than a minute"). */
export function elapsedWords(e: Elapsed, t: T): string {
  return e.unit === 'lessMinute' ? t('work.elapsed.lessMinute') : t(`work.elapsed.${e.unit}`, { count: e.count });
}

/** A workflow run in one line, as the chat says it ("Workflow nightly-check · step 2 of 3: test-step"). */
export const runWords = (run: RunView): string => plainLine(scrubSecrets(runLine(run).text), 200);

/** The step a task runs in words, with how long when that reads ("Running a command · 4 min"); a workflow it names, in the words of the
 *  chat's working row ("Running nightly-check, step 2 of 3 · 4 min"). */
export function stepWords(word: StepWord, since: string, t: T, now: number, run?: RunView): string {
  const step = (run && (plainLine(scrubSecrets(runningWords(run)), 200) || runWords(run))) || t(STEP_KEY[word]);
  const e = elapsedOf(since, now);
  return e ? t('work.step.elapsed', { step, elapsed: elapsedWords(e, t) }) : step;
}

/** The row's second line in words; '' when the task says nothing more. */
export function taskLineWords(line: TaskLine | null, t: T, now: number): string {
  if (!line) return '';
  if (line.kind === 'asks') {
    // A command is named, not begun: its first words say little, and its card has all of it.
    const summary = lineTool(line.summary) === 'bash' ? t('work.asksCommand') : plainLine(scrubSecrets(line.summary), 140);
    return line.more > 0 ? t('work.waitingMore', { summary, count: line.more }) : summary;
  }
  if (line.kind === 'report') return t('work.step.report', { report: reportLine(line.report, 140) });
  if (line.kind === 'run') return runWords(line.run);
  return stepWords(line.word, line.since, t, now, line.run);
}

/** The background line's words: the waiting part by what they wait on, then how many work
 *  ("1 task needs approval · 1 working", "2 tasks working"); the Bot's own count alone while the list is unread ("2 active
 *  tasks"). The dock line, its trigger's name, the header and the terminal line all say these. */
export function backgroundWords(w: BackgroundWords, t: T): string {
  if (w.kind === 'active') return t('bg.active', { count: w.count });
  const { working, waiting, wait } = w.bg;
  if (waiting === 0) return t('bg.working', { count: working });
  const asked = wait === 'approval' ? t('bg.approval', { count: waiting }) : wait === 'question' ? t('bg.question', { count: waiting }) : t('bg.waiting', { count: waiting });
  return working > 0 ? t('bg.both', { waiting: asked, count: working }) : asked;
}

/** A press that opens in place: the main button with no key that asks the browser for a new tab or window. */
export function plainPress(e: { button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
}
