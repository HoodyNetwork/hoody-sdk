// Public hrefs of the logs page, and the "Logs" entry of whatever has a log: the only file other pages may import from this folder.
import { followPageLink, useGo, usePageLink, useStrings, type RowActionEntry } from '@kit';
import { logsAddress as q, logsLinkFor, type LogsLinkOptions } from '@kit/pure';
import { useCallback } from 'react';
import thingStrings from './thing.strings.en.json';

// The address itself is made in kit/path/logs.pure.ts, for Home, which must not load the words below.
export { logsLinkFor, type LogsLinkOptions };

/** What runs and has no log to open: a scheduled command (its runs are kept, not what it wrote), a line of the crontab the Hub did not make
 *  (nothing is kept), a Bot without a web address (only calls to one are logged). */
export interface NoLog { none: 'command' | 'line' | 'bot' }

/** What shows its log in a place of its own (a VM's Logs tab, a browser's console): the entry opens that one, never a second view of it. */
export interface OwnLog { here: () => void }

/** The one "Logs" entry of a menu: the same word and sign for everything that has a log. For one that keeps none the entry is off
 *  and says why. No entry for what never has one (null), and where this load hides Logs. */
export function useLogsEntry(): (o: LogsLinkOptions | OwnLog | NoLog | null) => RowActionEntry[] {
  const t = useStrings(thingStrings);
  const go = useGo();
  const page = usePageLink('logs');
  return useCallback((o) => {
    const entry = { id: 'logs', label: t('logs'), icon: 'logs' as const };
    if (o && 'here' in o) return [{ ...entry, onAction: o.here }];
    if (!o || !page) return [];
    if ('none' in o) return [{ ...entry, isDisabled: true, disabledReason: t(`none.${o.none}`), onAction: () => undefined }];
    return [{ ...entry, onAction: () => (page.kind === 'hub' ? go(logsLinkFor(o)) : followPageLink(page, go)) }];
  }, [t, go, page]);
}

/** The filter that hides keys in what Logs shows, for another page that shows the same texts; loaded when it asks. */
export const loadLogMask = () => import('./scrub').then((m) => m.HubLogsScrub.stripSnapshot);

export const links = {
  list: '/logs',
  /** One computer's program: its output (Computers links here with the computer's handle). */
  program: (computer: string, program: string, port?: number) => q({ computer, program, port: port === undefined ? undefined : String(port) }),
  /** What a computer's visitors and Bots did lately. */
  computer: (computer: string) => q({ computer }),
  /** Failures only. */
  failed: '/logs?sev=failed',
  /** Runs of one script (Scripts links here). */
  script: (script: string) => q({ src: 'scripts', script }),
} as const;
