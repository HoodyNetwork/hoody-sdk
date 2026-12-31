// Public hrefs of the first page, the overview of AI & Bots: the only file other pages may import from this folder.
export const links = {
  home: '/overview',
  customize: '/overview?customize=1',
  /** The Welcome (what Hoody is, first steps), opened for this visit. */
  intro: '/overview?intro=1',
  /** The setup of the first computer, whatever realm is shown. */
  setup: '/overview?setup=1',
} as const;

/** The setup of the free server, for the top of the plans (view.tsx SetupOnPlans): loaded when it is drawn. */
export const loadSetup = () => import('./view').then((m) => ({ default: m.SetupOnPlans }));

/** The line that asks for a star while somebody waits for the free server, for the Free card of the plans. */
export const loadStar = () => import('./parts/StarWait');

/** The link to the SDK's repository with its number of stars, for the last line under the plans. */
export const loadStarLink = () => import('./parts/StarLink');
