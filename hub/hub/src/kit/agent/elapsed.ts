// elapsed: a running time in the conversation's words, as the step rows and the working bar write theirs (seconds, then minutes
// and seconds, then hours and minutes, then days). One place, read by the activity line, the working bar and the review strip.
import { useStrings } from '../strings';
import strings from './SessionView.strings.en.json';

export { useRunNow } from '../useNow';

/** A running time as the step rows write theirs: seconds, then minutes and seconds, then hours and minutes, then days. */
export function useElapsedWords(): (ms: number) => string {
  const t = useStrings(strings);
  return (ms) => {
    const sec = Math.max(0, Math.floor(ms / 1000));
    if (sec < 60) return t('sv.work.secs', { n: sec });
    const m = Math.floor(sec / 60);
    if (m < 60) return t('sv.work.mins', { m, s: sec % 60 });
    const h = Math.floor(m / 60);
    // From two days on whole days say enough, and stay short ("63 d", not "1515 h 48 m").
    return h < 48 ? t('sv.work.hours', { h, m: m % 60 }) : t('sv.work.days', { d: Math.floor(h / 24) });
  };
}
