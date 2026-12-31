// What finished since the last visit, for the top bar's window: Home's own reads and lines (read.ts, rows.ts, WhileAway.tsx), so the
// two never say different things and share one mark of the last visit. The window draws the rows.
import { usePageLink, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { saidOf, shortWhen } from './AwayList';
import { useAway } from './read';
import { links as home } from '../links';
import { tileTarget } from '../logic';
import { placeOf, type PlacedComputer } from './WhileAway';
import strings from './strings.en.json';

export interface SinceRow { key: string; kind: 'bot' | 'computer' | 'mail' | 'link' | 'schedule' | 'program'; name: string; note: string; when: string; href: string; bad: boolean }
export interface SinceProps {
  computers: readonly PlacedComputer[] | undefined;
  /** That is all of them. */
  whole: boolean;
  children: (now: { rows: readonly SinceRow[]; since: string | null; reading: boolean; /** Did not answer. */ missing: readonly string[] }) => ReactNode;
}

const KIND = { said: 'bot', mail: 'mail', linkNew: 'link', linkOn: 'link', stopped: 'computer', started: 'computer', failed: 'computer', runDone: 'schedule', runFailed: 'schedule', runLost: 'schedule', ended: 'program' } as const;
const NAME = { mail: 'who.mail', link: 'who.link', schedule: 'who.schedule', program: 'who.program' } as const;

export function Since({ computers, whole, children }: SinceProps) {
  const t = useStrings(strings);
  const { away, now } = useAway(computers, whole);
  const pages = { mail: usePageLink('mail'), programs: usePageLink('programs'), computers: usePageLink('computers'), schedules: usePageLink('schedules'), bots: usePageLink('bots') };
  const hrefOf = (r: Parameters<typeof placeOf>[0]): string => {
    const { page, path } = placeOf(r, computers ?? []);
    return tileTarget(pages[page], path)?.href ?? home.home;
  };
  return children({
    rows: away.state === 'rows' ? away.rows.map((r) => {
      const kind = KIND[r.kind];
      return { key: r.id, kind, name: r.who || (kind === 'bot' || kind === 'computer' ? '' : t(NAME[kind])), note: saidOf(r, t), when: shortWhen(r.at, now), href: hrefOf(r), bad: r.kind === 'failed' || r.kind === 'runFailed' || r.kind === 'ended' };
    }) : [],
    since: away.state === 'hidden' || away.since === null ? null : shortWhen(away.since, now),
    reading: away.state === 'reading',
    missing: away.state === 'hidden' ? [] : away.missing,
  });
}
