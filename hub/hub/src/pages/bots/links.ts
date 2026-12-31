// Public hrefs of the bots page: the only file other pages may import from this folder.
import { lazyPanel, type CopyThing } from '@kit';
import { lazy, useEffect } from 'react';

export const links = {
  /** The overview: the first page of the Hub. */
  list: '/bots',
  /** Every Bot, as a table. */
  all: '/bots?view=all',
  /** Every Bot and chat, as a phone lists them; beside a wide page the menu has them. */
  phoneList: '/bots?view=list',
  item: (key: string) => `/bots?sel=${encodeURIComponent(key)}`,
  /** A Bot in another realm than the chosen one: the link takes the shell there, as the shell's own botHref does. */
  elsewhere: (key: string, realm: string) => `/bots?sel=${encodeURIComponent(key)}&open_realm=${realm === 'global' ? 'all' : realm}`,
  byRealm: (realm: string) => `/bots?realm=${encodeURIComponent(realm)}`,
  byComputer: (computer: string) => `/bots?computer=${encodeURIComponent(computer)}`,
  /** A Bot's tab: activity (default), feed, link, apps, work or files. */
  tab: (key: string, tab: 'activity' | 'feed' | 'link' | 'apps' | 'work' | 'files') => `/bots?sel=${encodeURIComponent(key)}${tab === 'activity' ? '' : `&tab=${tab}`}`,
  /** A Bot's Feed tab, at one of its Feeds where one is meant (feed/links.ts NEW: at the questions of a new one). */
  withFeed: (key: string, feed?: string) => `/bots?sel=${encodeURIComponent(key)}&tab=feed${feed ? `&feed=${encodeURIComponent(feed)}` : ''}`,
  /** A Bot's Settings drawer at a section (model by default). */
  settings: (key: string, section: 'model' | 'runs' | 'behaviour' | 'workers' | 'guardrails' | 'voice' | 'files' | 'advanced' = 'model') => `/bots?sel=${encodeURIComponent(key)}&settings=${section}`,
  /** A Bot with one of its confirmations open (stop, reset, forget, purge, delete). */
  action: (key: string, action: 'stop' | 'reset' | 'forget' | 'purge' | 'delete') => `/bots?sel=${encodeURIComponent(key)}&do=${action}`,
  /** New Bot, on a computer where one is known. `about`: opened from another page, filled in for what stands there (a mailbox to look after). */
  newBot: (computer?: string, about?: { for: 'email'; mailbox: string }) =>
    `/bots?drawer=new${computer ? `&initial=${encodeURIComponent(computer)}` : ''}${about ? `&for=${about.for}&mailbox=${encodeURIComponent(about.mailbox)}` : ''}`,
  /** New Bot at the form of a ready-made one (`publisher/slug`). */
  newReady: (id: string) => `/bots?drawer=new&templateBot=${encodeURIComponent(id)}`,
  /** The ready-made Bots, and the page of one (`publisher/slug` is its id). */
  ready: '/bots/ready',
  readyBot: (publisher: string, slug: string) => `/bots/ready/${encodeURIComponent(publisher)}/${encodeURIComponent(slug)}`,
} as const;

/** The same table under the name the page's own files use. */
export const botLinks = links;

/** A waiting Bot's question with its answer, for the page that shows it in a place of its own (Home). Loaded on demand. */
export const BotAsk = lazy(() => import('./parts/BotAsk').then((m) => ({ default: m.BotAsk })));

/** The answer to one waiting Bot or chat under its line on the overview, and Stop for one that works. Loaded with the first press. */
export const AnswerHere = lazy(() => import('./start/OnSpot').then((m) => ({ default: m.AnswerHere })));
export const StopHere = lazy(() => import('./start/OnSpot').then((m) => ({ default: m.StopHere })));
/** The last sentence of finished chats, for the overview's lines. */
export const DoneWords = lazy(() => import('./start/DoneWords').then((m) => ({ default: m.DoneWords })));
/** What the Bots page has to say of the computers and their agents (paused Bots, a sign-in, a new version), for the overview. */
export const BotNotices = lazy(() => import('./view').then((m) => ({ default: m.BotNotices })));

/** One request of a Bot's task with its answer, for the page that knows both (a Feed). Loaded on demand. */
export const TaskAsk = lazy(() => import('./parts/TaskAsk').then((m) => ({ default: m.TaskAsk })));

/** The box for an answer that comes with photos or files, for the page that asks for them (a card of a Feed). Loaded on demand. */
export const AnswerBox = lazyPanel(() => import('./parts/AnswerBox'), 'AnswerBox', { closed: (p) => p.stage !== 'open' });
export type { AnswerBoxHandle, AnswerBoxProps, AnswerFile } from './parts/AnswerBox';
/** That page says which answers can't come back any more: their files are let go of. */
export { settleSent } from './parts/sentAnswers';

/** New Bot without its window, for the page "New" (pages/ai/new). Loaded when a Bot is chosen there. */
export const NewBotHere = lazy(() => import('./parts/newbot2/NewBotHere').then((m) => ({ default: m.NewBotHere })));

/** "@" of a box that writes to a Bot from another page. Loaded when somebody writes to one; where it can't be, the box works without. */
export const BotMentions = lazy(() => import('./parts/BotMentions').then((m) => ({ default: m.BotMentions })).catch(() => ({ default: NoMentions })));
function NoMentions({ onHost }: import('./parts/BotMentions').BotMentionsProps): null {
  useEffect(() => { onHost(null); }, [onHost]);
  return null;
}

/** The computers its owner put on a Bot's list, from its row; null: every one of its realm. */
export function allowedComputers(row: Readonly<Record<string, unknown>>): readonly string[] | null {
  const ids = Array.isArray(row.allowed_computers) ? row.allowed_computers.filter((x): x is string => typeof x === 'string' && x !== '') : [];
  return ids.length > 0 ? ids : null;
}

/** Leaves words for a Bot whose chat is opened next (leave.ts). Loaded at the press. `still`: asked once that is loaded; false leaves
 *  nothing and answers null. */
export async function leaveForBot(o: import('./leave').LeaveFor): Promise<'sends' | 'stands' | 'before'>;
export async function leaveForBot(o: import('./leave').LeaveFor, still: () => boolean): Promise<'sends' | 'stands' | 'before' | null>;
export async function leaveForBot(o: import('./leave').LeaveFor, still?: () => boolean) {
  const m = await import('./leave');
  return still && !still() ? null : m.leaveForBot(o);
}

export { reportAbout, useReportWords } from './reportWords';
/** What of a Bot can be copied, the same in every menu it has: the id its commands take, the UID that tells it from a later Bot of the
 *  same id, its name, and the computer it runs on. Its address has a row of its own. It stands here, not in a file of its own: Home
 *  reads this file before its first drawing (app/home.foreign.test.ts). */
export const botCopies = (b: { id: string | undefined; uid?: string | undefined; name: string; computerId: string | undefined }): CopyThing[] => [
  { kind: 'botId', value: b.id, field: 'id' },
  { kind: 'botUid', value: b.uid, field: 'uid' },
  { kind: 'botName', value: b.name, field: 'name' },
  { kind: 'computerId', value: b.computerId, field: 'computer_id' },
];
/** For an account with no server, loaded when it is shown: Home reads this file before its first drawing (app/home.foreign.test.ts). */
export const BotPitch = lazy(() => import('./parts/BotPitch').then((m) => ({ default: m.BotPitch })));