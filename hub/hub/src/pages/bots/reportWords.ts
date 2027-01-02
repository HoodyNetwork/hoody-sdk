// What the Hub says of reports nobody has looked at yet: the same words at the Bot, on Home and behind the bell (links.ts hands them on).
// The agent keeps one report per Bot, its latest, so what is counted is Bots, never reports.
import type { BotReport, UnseenReport } from '@core';
import { cleanAgentText, scrubSecrets, useStrings } from '@kit';
import strings from './reports.strings.en.json';

/** The longest line of a report's own words in a list. */
const ABOUT_MAX = 200;
/** A Bot's own words as one plain line. */
const plain = (s: string, max: number): string => {
  const line = cleanAgentText(scrubSecrets(s)).text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};

/** What a report is about, in the Bot's own words: its title and its first line, once where they say the same. */
export function reportAbout(r: BotReport): string {
  const title = plain(r.title, ABOUT_MAX), first = plain(r.firstLine, ABOUT_MAX);
  if (!title || first.startsWith(title)) return first;
  return first ? plain(`${title} · ${first}`, ABOUT_MAX) : title;
}

export interface ReportWords {
  /** The part's title. */
  title: string;
  /** The mark at a Bot. */
  mark: (report: Pick<BotReport, 'failed' | 'message'>) => string;
  /** All of them in one line. */
  line: (rows: readonly UnseenReport[]) => string;
  /** The way to one Bot's chat. */
  open: (name: string) => string;
}

export function useReportWords(): ReportWords {
  const t = useStrings(strings);
  return {
    title: t('title'),
    // A message that says why an answer did not come is no run: its own words tell it.
    mark: (r) => t(r.message ? 'message' : r.failed ? 'failed' : 'new'),
    line: (rows) => {
      const [one] = rows;
      if (!one) return '';
      if (rows.length === 1) return t(one.report.failed ? 'oneFailed' : 'one', { name: plain(one.name, 80) });
      const failed = rows.filter((r) => r.report.failed).length;
      return [t('many', { count: rows.length }), failed > 0 ? t('manyFailed', { count: failed }) : ''].filter(Boolean).join(' ');
    },
    open: (name) => t('open', { name: plain(name, 80) }),
  };
}
