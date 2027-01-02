// The order of what is told, one for every place that tells it (the bell's window, the Notifications page): what needs the person, then
// what the Bots have written, then the rest. What waits for an answer weighs more than something to read.
export const NEWS_ORDER = ['needs', 'reports', 'rest'] as const;
export type NewsGroup = (typeof NEWS_ORDER)[number];

/** The groups that are there, in that order. */
export const inNewsOrder = <T>(groups: Partial<Record<NewsGroup, T>>): { id: NewsGroup; is: T }[] =>
  NEWS_ORDER.flatMap((id) => { const is = groups[id]; return is === undefined ? [] : [{ id, is }]; });
