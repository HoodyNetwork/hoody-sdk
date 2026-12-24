// A workflow run's line in words, for the conversation (source.ts, web and terminal) and the dock's column (Column.tsx): the sentence and
// the link to the run (none when the run has no id a link can carry).
import { cleanAlertText } from '@core';
import { realm as shownRealm, target as shownTarget } from '@core/ctx';
import { makeT } from '@kit';
import { duration } from './columnText';
import { flowHref, inReach, runHref, runWords, type RunView } from './run';
import strings from './run.strings.en.json';

const t = makeT(strings);

/** The chat is on another computer than the one shown (its id): the runs page shows the shown one's runs and its address names no
 *  computer, so such a chat says its run without a link. Reads the shown computer alone, never the sign-in: a chat drawn before the
 *  session's store is loaded still draws. */
export function runsElsewhere(computer: string | undefined): boolean {
  const shown = shownTarget()?.container.id;
  return !!computer && !!shown && shown !== computer;
}

interface Line { text: string; link?: { label: string; href: string } }

/** A workflow the agent saved in this chat, with the way to its page. `realm`: the chat's; `shown`: the one at the top. */
export function flowLine(name: string, realm?: string, shown = shownRealm()): Line {
  return { text: t('flow.saved', { name: cleanAlertText(name, 120) }), ...(inReach(realm, shown) ? { link: { label: t('flow.open'), href: flowHref(name, realm) } } : {}) };
}

/** A run that goes on, for the working row under the chat; '' when none runs or it has no name. The step's name stands in the run's line. */
export function runningWords(run: RunView | undefined): string {
  if (run?.state !== 'running' || !run.name) return '';
  const w = runWords(run);
  return w.key === 'run.stepOf' ? t('run.nowOf', { name: w.name, n: w.n, total: w.total }) : t('run.now', { name: run.name });
}

export function runLine(run: RunView, realm?: string, shown = shownRealm()): Line {
  const w = runWords(run);
  const href = inReach(realm, shown) ? runHref(run.id, realm) : '';
  let text: string;
  switch (w.key) {
    case 'run.on': text = t('run.on', { name: w.name }); break;
    case 'run.step': text = t('run.step', { name: w.name, step: w.step }); break;
    case 'run.stepOf': text = t('run.stepOf', { name: w.name, step: w.step, n: w.n, total: w.total }); break;
    case 'run.completed': text = t('run.completed', { name: w.name }); break;
    case 'run.failed': text = t('run.failed', { name: w.name }); break;
    case 'run.cancelled': text = t('run.cancelled', { name: w.name }); break;
    case 'run.ended': text = t('run.ended', { name: w.name }); break;
    case 'run.completedIn': text = t('run.completedIn', { name: w.name, time: duration(w.ms) }); break;
    case 'run.failedAfter': text = t('run.failedAfter', { name: w.name, time: duration(w.ms) }); break;
    case 'run.cancelledAfter': text = t('run.cancelledAfter', { name: w.name, time: duration(w.ms) }); break;
  }
  return { text, ...(href ? { link: { label: t('run.open'), href } } : {}) };
}
