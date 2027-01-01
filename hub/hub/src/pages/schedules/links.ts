// Public hrefs of the schedules page: the only file other pages may import from this folder.
export const links = {
  list: '/schedules',
  /** The schedules of one computer (core computerSel): the page shows that computer first, whatever the top bar shows. */
  computer: (sel: string) => `/schedules?computer=${encodeURIComponent(sel)}`,
  /** One schedule selected (the row key, e.g. "cron:user/<id>"), of the computer `sel` names when given: another computer can have a
   *  schedule of the same key. */
  item: (key: string, sel?: string) => `/schedules?${sel ? `computer=${encodeURIComponent(sel)}&` : ''}sel=${encodeURIComponent(key)}`,
  /** A script's own schedule (its root-relative path, "default/1/jobs/a.ts"), with its runs: those by the clock and by Run now, which
   *  Logs never lists. For folder 1 only, the one whose schedules this page reads (scripts/logic.ts runsHref decides). */
  script: (rootRel: string, sel: string) => `/schedules?computer=${encodeURIComponent(sel)}&sel=${encodeURIComponent(`exec:${rootRel}`)}`,
  /** The New schedule drawer. */
  create: '/schedules?edit=new',
  /** The same on one computer (core computerSel), whatever the top bar shows. */
  createOn: (sel: string) => `/schedules?computer=${encodeURIComponent(sel)}&edit=new`,
} as const;

// A command another page made, for the New window it opens next (Files: a download on a schedule). In this tab's memory only, never in
// the address: a command may hold a secret.
let handed = '';
export const handCommand = (command: string): void => { handed = command; };
/** The handed command, still there: the window reads it as it opens and then lets it go (dropCommand). */
export const handedCommand = (): string => handed;
export const dropCommand = (): void => { handed = ''; };
