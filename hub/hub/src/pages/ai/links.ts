// Public hrefs of the AI tab: the only file other pages may import from this folder.
// The models view is Settings → Models & keys at /ai/models; `list`, `section` and `connect` lead there, so the
// "Open models" links of Ask and Home keep landing on it.
import { isRealmId, isRealmOrGlobal } from '@core/pure';
import { lazy } from 'react';
import { folderKey, folderOfKey } from './folders/key';

/** Pause or stop all agents: the menu's own button, for the first page, which lists who works in the menu's place. */
export const AgentsControl = lazy(() => import('./menu/Foot').then((m) => ({ default: m.AgentsControl })));

/** A conversation's canonical reference: its computer by handle (name.last4, never the full id), the realm ('global'
 *  or a 24-hex id) and the session id. The Board stores the same shape (pages/board/model/boards.ts ConvRef). */
export interface ChatRef {
  readonly computer: string;
  readonly realm: string;
  readonly sid: string;
  /** The computer's id where it is known. The link carries its last 12 characters (idTail), so it never opens on a second computer
   *  with the same handle; without it (a link or a Board tile from before) the one computer with the handle is taken. */
  readonly id?: string;
  /** It is in another realm than the chosen one (that realm's name): the link takes the shell there (?open_realm=). */
  readonly elsewhere?: string;
}

const TAIL = 12;
/** What a chat link carries of the computer's id beside the handle: its last 12 characters, never the full id. '' for an id that has
 *  no more than that. */
export const idTail = (id: string): string => (id.length > TAIL && /^[0-9a-f]+$/.test(id) ? id.slice(-TAIL) : '');
/** The same, read back from an address (`idend`; `cid` is a whole id elsewhere in the Hub): '' when it is not one. */
export const tailOf = (v: unknown): string => (typeof v === 'string' && v.length === TAIL && /^[0-9a-f]+$/.test(v) ? v : '');

// The rules a Board conversation tile applies (pages/board/links.ts convTileUrl), so both name a chat the same way.
const HANDLE = /^[^\s/?#]{1,80}$/;
const SID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export type ModelsSection = 'default' | 'accounts' | 'claude' | 'antigravity' | 'chatgpt' | 'allowance' | 'spending' | 'advanced';

const MODELS = '/ai/models';

export const links = {
  /** The AI tab. */
  tab: '/ai',
  /** New chat, at every size (on phones `/ai` is the chat list). */
  newChat: '/ai/new',
  /** The same page for the menu's "New": an agent's chat or a Bot, whichever the person chose last. */
  startLast: '/ai/new?make=last',
  /** The same page with a Bot chosen, on a computer where one is known. */
  startBot: (computer?: string) => `/ai/new?make=bot${computer ? `&initial=${encodeURIComponent(computer)}` : ''}`,
  /** New chat starting on one agent (the agent's page links here); New chat checks the name against the computer's list. */
  newChatWith: (agent: string) => `/ai/new?agent=${encodeURIComponent(agent)}`,
  /** Settings → Models & keys. */
  list: MODELS,
  /** Knowledge → Skills, installed. */
  skills: '/ai/knowledge/skills',
  /** Knowledge → Instructions, read only. */
  instructions: '/ai/knowledge/instructions',
  /** Knowledge → Memory: what agents remember in the top bar's realm, or in Global. */
  memory: '/ai/knowledge/memory',
  /** Automations → Workflows, Loops, TODOs. */
  workflows: '/ai/auto/workflows',
  loops: '/ai/auto/loops',
  todos: '/ai/auto/todos',
  /** TODOs with its New TODO drawer open. */
  newTodo: '/ai/auto/todos?new=1',
  /** Agents, and one agent's overview. */
  agents: '/ai/agents',
  agent: (name: string) => `/ai/agents/${encodeURIComponent(name)}`,
  /** Agents with its New agent drawer open (taken once and cleared; where the page offers no create, nothing opens). */
  newAgent: '/ai/agents?new=1',
  /** Settings → Connections (GitHub accounts). */
  connections: '/ai/connections',
  /** Settings → Rules & safety (Pause all and Stop everything). */
  rules: '/ai/rules',
  /** A section of Models & keys: default, accounts, claude, spending, advanced. */
  section: (id: ModelsSection) => (id === 'default' ? MODELS : `${MODELS}?section=${id}`),
  /** Opens the Connect drawer of Models & keys; a provider id (openai, anthropic, google, mimo…) goes straight to its
   *  key step. */
  connect: (provider?: string) => (provider ? `${MODELS}?connect=${encodeURIComponent(provider)}` : `${MODELS}?connect=new`),
  /** The connect window at the list of all providers. */
  allProviders: `${MODELS}?connect=new&step=all`,
  /**
   * A model chooser's trip (core/handoff.ts): the endpoint form, the Claude Code section, or Connect at
   * a provider, carrying the trip id so the page says who it is setting up for and offers Go back.
   */
  handoff: (id: string, dest: 'endpoint' | 'claude' | 'connect', provider?: string) => {
    const h = `handoff=${encodeURIComponent(id)}`;
    if (dest === 'endpoint') return `/ai?connect=new&step=endpoint&${h}`;
    if (dest === 'claude') return `/ai?section=claude&${h}`;
    return provider ? `/ai?connect=${encodeURIComponent(provider)}&${h}` : `/ai?connect=new&${h}`;
  },
} as const;

/** A chat's agent, on the agents page, which reads the top bar's realm. `shown` is the realm the top bar shows: under another view (All
 *  realms) the link takes the chat's realm along and the shell switches (?open_realm=, shell/realmParam.tsx). '' when no link can say it: a
 *  Global chat there (no switch reaches Global), a session pinned to its view (nothing switches it), or a name a link can't carry. */
export function chatAgentLink(name: string, realm: string, shown: string, pinned = false): string {
  if (LONE_SURROGATE.test(name)) return '';
  if (realm === shown) return links.agent(name);
  return !pinned && isRealmId(realm) ? `${links.agent(name)}?${new URLSearchParams({ open_realm: realm }).toString()}` : '';
}

/** New agent for a chat's realm (Details → Session's agent picker). `page` is the realm the Agents page would make it in now (aiRealm.ts
 *  on the chat's computer, '' while not decided): the same realm needs no switch; a chat in a realm the top bar does not show takes it along
 *  (?open_realm=, after which the page reads that realm). '' when no link can say it (a Global chat the page would not read as Global or has
 *  not decided on yet, a session pinned to its view): the agent would be made in another realm than the chat's, so nothing is offered. */
export function chatNewAgentLink(realm: string, page: string, pinned = false): string {
  if (page !== '' && realm === page) return links.newAgent;
  return !pinned && isRealmId(realm) ? `${links.newAgent}&${new URLSearchParams({ open_realm: realm }).toString()}` : '';
}

/** A conversation: `/ai/c/<sid>?computer=<handle>&realm=<realm>&idend=<the id's last 12>` (`idend` only with the computer's id); '' when a
 *  part of the reference is not one a link may carry (link nothing then). Outside `links`: app/conformance calls every `links`
 *  function with a string id. */
export function chatLink(r: ChatRef, details?: 'model'): string {
  if (!isRealmOrGlobal(r.realm) || !SID.test(r.sid) || !HANDLE.test(r.computer) || LONE_SURROGATE.test(r.computer)) return '';
  const search = new URLSearchParams({ computer: r.computer, realm: r.realm });
  const tail = idTail(r.id ?? '');
  if (tail) search.set('idend', tail);
  if (details) search.set('details', details);
  if (r.elsewhere) search.set('open_realm', r.realm === 'global' ? 'all' : r.realm);
  return `/ai/c/${encodeURIComponent(r.sid)}?${search.toString()}`;
}

/** One loop, opened on its own computer: `/ai/auto/loops?sel=<computer>~<realm>/<sid>/<loop>`, the computer named for certain where its id
 *  is known (core computerSel), by its handle where not. `chat` is the chat it runs in; '' as in chatLink. */
export function loopLink(chat: ChatRef, loop: string): string {
  if (chatLink(chat) === '' || !SID.test(loop) || chat.computer.includes('~')) return '';
  const tail = idTail(chat.id ?? '');
  const dot = chat.computer.lastIndexOf('.');
  const computer = tail && dot > 0 ? `${chat.computer.slice(0, dot)}.${tail}` : chat.computer;
  return `${links.loops}?${new URLSearchParams({ sel: `${computer}~${chat.realm}/${chat.sid}/${loop}` }).toString()}`;
}

/** Knowledge → Skills opened from a message: `from` is the message's own place (New chat, or an open chat's link), the way back the
 *  page offers. `realm` is the chat's, `page` the realm the page reads now (chatNewAgentLink's rule: another one goes along as
 *  ?open_realm=, and '' when no link can say it). */
export function skillsFromChat(from: string, realm: string, page: string, pinned = false): string {
  const q = new URLSearchParams(chatBack(from) ? { from } : {});
  if (page === '' || realm !== page) {
    if (pinned || !isRealmId(realm)) return '';
    q.set('open_realm', realm);
  }
  const s = q.toString();
  return s ? `${links.skills}?${s}` : links.skills;
}

/** The way back such a link carries: New chat or an open chat of this tab, nothing else ('' for any other text). */
export const chatBack = (from: unknown): string =>
  (typeof from === 'string' && from.length <= 512 && !LONE_SURROGATE.test(from) && (from === links.newChat || /^\/ai\/c\/[A-Za-z0-9%._:-]+\?[^\s#\\]+$/.test(from)) ? from : '');

/** A folder on a computer in a realm: the same computer handle and realm rules as a ChatRef, and the folder's absolute
 *  path. */
export interface FolderRef {
  readonly computer: string;
  readonly realm: string;
  readonly path: string;
}

/** A folder's page: `/ai/f/<key>?computer=<handle>&realm=<realm>`, the key being folders/key.ts's base64url of the path;
 *  '' when a part is not one a link may carry, or the path is not one the page reads back from its key (absolute, valid
 *  text, no control character). Outside `links` for the same reason as chatLink. */
export function folderLink(r: FolderRef): string {
  if (!isRealmOrGlobal(r.realm) || !HANDLE.test(r.computer) || LONE_SURROGATE.test(r.computer)) return '';
  const key = folderKey(r.path);
  if (folderOfKey(key) !== r.path) return '';
  return `/ai/f/${key}?${new URLSearchParams({ computer: r.computer, realm: r.realm }).toString()}`;
}

/** Words written on another page for a new chat: New chat has them in its box when it opens. */
export { putDraft } from './new/draftKeep';
