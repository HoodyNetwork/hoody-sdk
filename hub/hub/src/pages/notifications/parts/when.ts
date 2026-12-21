// Short human-friendly timestamp labels for notifications lists, facts and threads.
// Within 7 days: relative ("14 minutes ago", "2 days ago"). Within 28 days: weeks ("3 weeks ago").
// Older: short month and day ("Oct 23", adding year when not the current year). Always pair with <When> for exact hover time.
import { byLocale, formatDate, formatRelative } from '@kit';

const DAY_MS = 86_400_000;
// The Hub's language, never the browser's (hub/AGENTS.md "Never ask the browser for the locale"); made once per language.
const weekFmt = byLocale((l) => new Intl.RelativeTimeFormat(l, { numeric: 'auto' }));
const dayFmt = byLocale((l) => new Intl.DateTimeFormat(l, { month: 'short', day: 'numeric' }));

/** Compact timestamp label that stays distinct across weeks and months; wrap in <When at={iso} text={shortWhen(iso)} />. */
export function shortWhen(iso: string, now: number = Date.now()): string {
  const d = new Date(iso);
  const ms = d.getTime();
  if (Number.isNaN(ms)) return '';
  const absDays = Math.abs(now - ms) / DAY_MS;
  if (absDays < 7) return formatRelative(d, now);
  if (absDays < 28) {
    const raw = Math.round((ms - now) / (7 * DAY_MS));
    const weeks = raw === 0 ? (ms < now ? -1 : 1) : raw;
    try {
      return weekFmt().format(weeks, 'week');
    } catch {
      return `${Math.abs(weeks)} weeks ago`;
    }
  }
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  if (!sameYear) return formatDate(d);
  try {
    return dayFmt().format(d);
  } catch {
    return formatDate(d);
  }
}
