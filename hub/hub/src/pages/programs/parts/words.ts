// State words shared by the table and the inspector.
import { byLocale, formatRelative, formatShortDateTime, hourDigits, type StringKey, type Translate } from '@kit';
import type { StateKey, StopInfo } from '../logic';
import type strings from '../strings.en.json';

type T = Translate<typeof strings>;

/** Human-readable state wording for list rows and headers (exit codes stay in the detail problem/stop lines). */
export function stateLabel(t: T, state: StateKey, exitCode: number | null, downloading = false): string {
  if (downloading) return t('state.downloading');
  if (state === 'ended') return exitCode === null ? t('state.endedPlain') : t('state.endedError');
  return t(`state.${state}` as StringKey<typeof strings>);
}

// Times read relative, with the clock time beside an end and the full date in the tooltip.
const clock = byLocale((l) => new Intl.DateTimeFormat(l, { timeStyle: 'short' }));

/** "Ends in 24 minutes (04:39)". */
export function endsText(t: T, ends: number, now: number = Date.now()): string {
  return t('ends', { rel: formatRelative(ends, now), time: clock().format(new Date(ends)) });
}

// An end that is not today names its day: the weekday within the next days, the date after that.
const dayClock = byLocale((l) => new Intl.DateTimeFormat(l, { weekday: 'short', hour: hourDigits(l), minute: '2-digit' }));
const DAY_MS = 86_400_000;

/** "Ends 4:39 PM": the short wording for a narrow column. An end after today says its day: "Ends Mon, 4:39 PM",
 *  "Ends Dec 9, 4:39 PM", with the year when it is another one. */
export function endsShort(t: T, ends: number, now: number = Date.now()): string {
  const at = new Date(ends);
  const today = at.toDateString() === new Date(now).toDateString();
  // Six days, not seven: a weekday then names one day only.
  const time = today ? clock().format(at) : Math.abs(ends - now) < 6 * DAY_MS ? dayClock().format(at) : formatShortDateTime(at, now);
  return t('ends.short', { time });
}

/** The same time under a label that already says "Ends": "in 24 minutes (04:39)". */
export function endsValue(t: T, ends: number, now: number = Date.now()): string {
  return t('ends.value', { rel: formatRelative(ends, now), time: clock().format(new Date(ends)) });
}

/** "Stopped 12 hours ago · exit 0", "Couldn't start · 31 minutes ago"; null when the time is unknown. */
export function stopText(t: T, stop: StopInfo | null, now: number = Date.now()): string | null {
  if (!stop || stop.at === null) return null;
  const rel = formatRelative(stop.at, now);
  if (stop.fail) return t(`stop.${stop.fail}` as 'stop.problem', { rel });
  return stop.exit !== null ? t('stop.exit', { rel, n: stop.exit }) : t('stop.at', { rel });
}

/** The one-line note of a program that needs a look (core's attention states): what went wrong, in the program's
 *  own terms, never a guess at why; null for every other state. */
export function problemText(t: T, name: string, state: StateKey, exitCode: number | null, refused?: string): string | null {
  if (refused !== undefined) return refused ? t('problem.docker', { name, why: refused }) : t('problem.dockerPlain', { name });
  if (state === 'failed' || state === 'fatal') return t('problem.start', { name });
  if (state === 'restarting') return t('problem.restarting', { name });
  if (state === 'ended') return exitCode === null ? t('problem.endedPlain', { name }) : t('problem.ended', { name, n: exitCode });
  if (state === 'unknown') return t('problem.unknown', { name });
  return null;
}
