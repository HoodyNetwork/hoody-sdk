// Public hrefs of the bots page: the only file other pages may import from this folder.

/** What `details` holds while the Feed stands beside the conversation: the word, and the Feed that is shown where one is known. */
export const feedSide = (feed = ''): string => (feed === '' ? 'feed' : `feed~${feed}`);
/** The Feed named there ('' while none is), or null: `details` shows something else, or nothing. */
export const feedOfSide = (details: string | undefined): string | null =>
  details === 'feed' ? '' : details?.startsWith('feed~') ? details.slice('feed~'.length) : null;

export const links = {
  list: '/bots',
  item: (key: string) => `/bots?sel=${encodeURIComponent(key)}`,
  byRealm: (realm: string) => `/bots?realm=${encodeURIComponent(realm)}`,
  byComputer: (computer: string) => `/bots?computer=${encodeURIComponent(computer)}`,
  /** A Bot's tab: activity (default), link, apps or work. */
  tab: (key: string, tab: 'activity' | 'link' | 'apps' | 'work') => `/bots?sel=${encodeURIComponent(key)}${tab === 'activity' ? '' : `&tab=${tab}`}`,
  /** A Bot with one of its Feeds beside the conversation. */
  withFeed: (key: string, feed?: string) => `/bots?sel=${encodeURIComponent(key)}&details=${encodeURIComponent(feedSide(feed))}`,
  /** A Bot's Settings drawer at a section (model by default). */
  settings: (key: string, section: 'model' | 'runs' | 'behaviour' | 'workers' | 'guardrails' | 'voice' | 'advanced' = 'model') => `/bots?sel=${encodeURIComponent(key)}&settings=${section}`,
  /** A Bot with one of its confirmations open (stop, reset, forget, purge, delete). */
  action: (key: string, action: 'stop' | 'reset' | 'forget' | 'purge' | 'delete') => `/bots?sel=${encodeURIComponent(key)}&do=${action}`,
  newBot: (computer?: string) => (computer ? `/bots?drawer=new&initial=${encodeURIComponent(computer)}` : '/bots?drawer=new'),
  /** The ready-made Bots, and the page of one (`publisher/slug` is its id). */
  ready: '/bots/ready',
  readyBot: (publisher: string, slug: string) => `/bots/ready/${encodeURIComponent(publisher)}/${encodeURIComponent(slug)}`,
} as const;

/** The same table under the name the page's own files use. */
export const botLinks = links;
