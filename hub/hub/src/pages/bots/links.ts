// Public hrefs of the bots page: the only file other pages may import from this folder.
import { lazy } from 'react';

export const links = {
  list: '/bots',
  item: (key: string) => `/bots?sel=${encodeURIComponent(key)}`,
  byRealm: (realm: string) => `/bots?realm=${encodeURIComponent(realm)}`,
  byComputer: (computer: string) => `/bots?computer=${encodeURIComponent(computer)}`,
  /** A Bot's tab: activity (default), feed, link, apps, work or files. */
  tab: (key: string, tab: 'activity' | 'feed' | 'link' | 'apps' | 'work' | 'files') => `/bots?sel=${encodeURIComponent(key)}${tab === 'activity' ? '' : `&tab=${tab}`}`,
  /** A Bot's Feed tab, at one of its Feeds where one is meant (feed/links.ts NEW: at the questions of a new one). */
  withFeed: (key: string, feed?: string) => `/bots?sel=${encodeURIComponent(key)}&tab=feed${feed ? `&feed=${encodeURIComponent(feed)}` : ''}`,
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

/** A waiting Bot's question with its answer, for the page that shows it in a place of its own (Home). Loaded on demand. */
export const BotAsk = lazy(() => import('./parts/BotAsk').then((m) => ({ default: m.BotAsk })));
