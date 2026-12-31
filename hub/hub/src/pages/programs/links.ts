// Public hrefs of the programs page, and where a short address goes in words: the only file other pages may import from
// this folder.
import { lazyPanel } from '@kit';

export { GoesTo, type GoesToProps } from './goesTo';

/** The two windows that run something, for a page of its own to open them over itself (RunHere.tsx). */
export const RunHere = lazyPanel(() => import('./RunHere'), 'RunHere', { fallback: null });

/** "Keep a program running" (keep/Keep.tsx), the one window that keeps a command on a computer: `?win=keep`. */
export const KEEP_WIN = 'keep';
/** The key of the form before that window (`new=1`): an old address still opens it. */
export const NEW_PARAM = 'new';

export const links = {
  list: '/programs',
  /** The places the page's bar leads to, for Logs, which draws the same bar. */
  background: '/programs',
  apps: '/apps',
  ports: '/programs?tab=ports',
  /** One program selected (the daemon's id as a decimal string). */
  program: (id: string) => `/programs?sel=${encodeURIComponent(`prog:${id}`)}`,
  /** One row of the list by its own key (`prog:7`, `temp:quick_1_2`). */
  row: (key: string) => `/programs?sel=${encodeURIComponent(key)}`,
  /** The page with Keep a program running open. Put the computer in front of it (`&computer=`), or make it the current one first. */
  newProgram: `/programs?win=${KEEP_WIN}`,
} as const;
