// "While you were away", live: the reads (read.ts), the lines (AwayList.tsx) and where each line leads. `computers` is Home's
// own list. The page that shows it takes `read` from useAway itself, because the line under its title needs the same answers.
import { usePageLink } from '@kit';
import { links as bots } from '../../bots/links';
import { links as computerPages } from '../../computers/links';
import { links as mail } from '../../mail/links';
import { links as programs } from '../../programs/links';
import { links as schedules } from '../../schedules/links';
import { links as home } from '../links';
import { tileTarget } from '../logic';
import { AwayList } from './AwayList';
import type { AwayComputer, AwayRead } from './read';
import type { AwayRow } from './rows';

export interface PlacedComputer extends AwayComputer {
  /** How a link names it (core computerSel). */
  readonly handle: string;
}

export type AwayPage = 'mail' | 'programs' | 'computers' | 'schedules' | 'bots';
/** The page that holds the whole of a line, opened at the computer the line is about, not at the one the top bar shows. */
export function placeOf(row: AwayRow, computers: readonly PlacedComputer[]): { page: AwayPage; path: string } {
  const handle = computers.find((c) => c.name === (row.computer ?? row.who))?.handle;
  const at = (path: string): string => (handle ? `${path}?computer=${encodeURIComponent(handle)}` : path);
  switch (row.kind) {
    case 'mail': return { page: 'mail', path: mail.inbox };
    case 'linkNew': case 'linkOn': return { page: 'programs', path: programs.list };
    case 'ended': return { page: 'programs', path: at(programs.list) };
    case 'stopped': case 'started': case 'failed': return { page: 'computers', path: handle ? computerPages.item(handle) : computerPages.list };
    case 'runDone': case 'runFailed': case 'runLost': return { page: 'schedules', path: at(schedules.list) };
    // `said:` and the Bot's key (rows.ts botRows, read.ts).
    case 'said': return { page: 'bots', path: bots.item(row.id.slice('said:'.length)) };
  }
}

export function WhileAway({ read, computers, most, className }: { read: AwayRead; computers: readonly PlacedComputer[]; most?: number; className?: string }) {
  const pages = { mail: usePageLink('mail'), programs: usePageLink('programs'), computers: usePageLink('computers'), schedules: usePageLink('schedules'), bots: usePageLink('bots') };
  const to = (row: AwayRow): string => {
    const { page, path } = placeOf(row, computers);
    return tileTarget(pages[page], path)?.href ?? home.home;
  };
  return <AwayList away={read.away} now={read.now} to={to} most={most} onAgain={read.again} className={className} />;
}
