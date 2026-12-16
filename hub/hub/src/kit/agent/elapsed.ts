// elapsed: a running time in the conversation's words, as the step rows and the working bar write theirs (seconds, then minutes
// and seconds, then hours and minutes). One place, read by the working bar and the review strip.
import { useStrings } from '../strings';
import strings from './SessionView.strings.en.json';

/** A running time as the step rows write theirs: seconds, then minutes and seconds, then hours and minutes. */
export function useElapsedWords(): (ms: number) => string {
  const t = useStrings(strings);
  return (ms) => {
    const sec = Math.max(0, Math.floor(ms / 1000));
    if (sec < 60) return t('sv.work.secs', { n: sec });
    const m = Math.floor(sec / 60);
    return m < 60 ? t('sv.work.mins', { m, s: sec % 60 }) : t('sv.work.hours', { h: Math.floor(m / 60), m: m % 60 });
  };
}
