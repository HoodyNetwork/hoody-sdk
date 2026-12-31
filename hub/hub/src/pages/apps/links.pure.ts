// The apps launcher's public hrefs and constants (split out of links.ts so the terminal build shares them). links.ts
// stays the file other pages import: it re-exports every name here and keeps useOpenWithEntry (it reads the page's
// address).


/** "Run a program" (launch/run/RunWindow), the one window that starts something on a computer: `?win=run` on Programs, with
 *  the way in (`way`: github, image, command; none: an app), `launchq` the words typed for an app and `gh` a GitHub project.
 *  Programs' run/Run.tsx reads these keys and every link here writes them; nothing else spells them. */
export const RUN_WIN = 'run';
export const RUN_WAY = 'way';
/** The key of the launcher before that window (`launch=1`): an old address still opens it. */
export const LAUNCH_PARAM = 'launch';
export const LAUNCH_Q = `${LAUNCH_PARAM}q`;
/** The window's keys as search params. Words only when there are some. */
export const launchSearch = (q?: string): Record<string, string> => ({ win: RUN_WIN, ...(q ? { [LAUNCH_Q]: q } : {}) });
/** From GitHub's Ready step in the launcher: `gh=` names a library program by its
 *  id or any repository by its address after github.com (github/ready.ts reads it back strictly). A program, never words
 *  typed in the box. */
export const GH_PARAM = 'gh';
const query = (p: Record<string, string>): string => Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

export const links = {
  /** Every app opened on the computer. */
  list: '/apps?app=opened',
  /** Run a program, nothing chosen yet. Put the computer in front of it (`&computer=`), or make it the current one first. */
  launch: `/programs?${query(launchSearch())}`,
  /** The same window on another way in. */
  run: (way: 'app' | 'github' | 'image' | 'command') => `/programs?${query({ ...launchSearch(), ...(way === 'app' ? {} : { [RUN_WAY]: way }) })}`,
  /** One opened app (its short key). */
  app: (key: string) => `/apps?app=${encodeURIComponent(`run:${key}`)}`,
  /** Run a program with an app's name typed in. */
  find: (q: string) => `/programs?${query(launchSearch(q))}`,
  /** Run a program with a Docker image's name typed in. */
  image: (q: string) => `/programs?${query({ ...launchSearch(q), [RUN_WAY]: 'image' })}`,
  /** Run a program on a GitHub project, for a library program's id or an address after github.com. */
  github: (key: string) => `/programs?${query({ ...launchSearch(), [GH_PARAM]: key })}`,
} as const;

/** The launcher for other pages, loaded on demand (pages import only links.ts): Programs' Apps tab (AppsSection),
 *  the Board's Add a program step (AppLauncher) and its tiles' hold (LaunchHold). See launch/index.ts. */
export const loadLauncher = () => import('./launch');

/** The longest program word a launch's row name starts with ("ImageMagick Display", "Command"…): pinned by a test. */
export const OW_PROGRAM_MAX = 24;
/** A file label's budget in UTF-16 units, so "‹program› · ‹label›" fits the stored row name (80 units, recent.ts). */
export const OW_LABEL_UNITS = 80 - OW_PROGRAM_MAX - 3;

/** What the row menu's Open in ‹Last used› names: the remembered template, or the person's own command. */
export type OwLast = { kind: 'tpl'; name: string } | { kind: 'cmd' };
