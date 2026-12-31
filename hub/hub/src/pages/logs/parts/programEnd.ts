// How a program ended, in the words of the Programs page: only what the daemon says, never a guess at why.
import type { ProgramEnd } from '../controller';
import { shortClock, type T } from './words';

/** One sentence about a program that needs a look; null while it runs, was stopped on purpose or finished well. */
export function endWords(t: T, end: ProgramEnd | null | undefined): string | null {
  if (!end) return null;
  const at = end.at === null ? '' : shortClock(end.at);
  if (end.state === 'failed' || end.state === 'fatal') return at ? t('prog.end.startAt', { time: at }) : t('prog.end.start');
  if (end.state === 'restarting') return t('prog.end.restarting');
  if (end.state !== 'ended' || end.exit === null) return null;
  return at ? t('prog.end.codeAt', { n: String(end.exit), time: at }) : t('prog.end.code', { n: String(end.exit) });
}
