// The Feed's routes on the computer's agent, declared like the Bots page's: scope agent, the realm of the thing. The agent refuses in its own lower-case codes; those are kept as they come.
import { defineRoute } from '@core';

const FEED = '/feeds/:feed';
const AGENT = { scope: 'agent', realm: 'bot' } as const;
/** The switch is the whole agent's: it refuses a call that names a realm (400 realm_scope_unsupported). */
const PROCESS = { scope: 'agent', realm: 'none' } as const;
const EDIT = ['name', 'goal', 'folder', 'bots', 'tone', 'suggestions', 'models', 'limit', 'limit_usd', 'dispatch'] as const;
/** A made thing's text: the agent keeps one below this. */
const CONTENT_MOST = 2 * 1024 * 1024;
/** A picture of 2 MB, a third longer as base64. */
const FILE_MOST = 3 * 1024 * 1024;

export const routes = {
  switch: defineRoute({ method: 'GET', path: '/feeds/settings', ...PROCESS }),
  setSwitch: defineRoute<unknown, { enabled: boolean }>({ method: 'PUT', path: '/feeds/settings', ...PROCESS, body: ['enabled'] }),
  list: defineRoute({ method: 'GET', path: '/feeds', ...AGENT }),
  create: defineRoute<unknown, Record<string, unknown>>({ method: 'POST', path: '/feeds', ...AGENT, body: EDIT }),
  modelChoices: defineRoute({ method: 'GET', path: '/feeds/model-choices', ...AGENT }),
  update: defineRoute<unknown, Record<string, unknown>>({ method: 'PATCH', path: FEED, ...AGENT, body: EDIT }),
  /** How many questions a day one of its Bots may put in; null is no limit and is sent as null. */
  setBot: defineRoute<unknown, { cards_day: number | null }>({ method: 'PATCH', path: `${FEED}/bots/:bot`, ...AGENT, body: ['cards_day'] }),
  remove: defineRoute({ method: 'DELETE', path: FEED, ...AGENT }),
  start: defineRoute({ method: 'POST', path: `${FEED}/start`, ...AGENT }),
  pause: defineRoute({ method: 'POST', path: `${FEED}/pause`, ...AGENT }),
  // The agent holds this one up to 25 s until something changes. `bot`: only the cards of this one, and never empty.
  cards: defineRoute({ method: 'GET', path: `${FEED}/cards`, ...AGENT, query: ['ahead', 'since', 'wait_seconds', 'bot'], timeoutMs: 40_000 }),
  /** One card, also one that was answered long ago. */
  card: defineRoute({ method: 'GET', path: `${FEED}/cards/:card`, ...AGENT }),
  answer: defineRoute<unknown, Record<string, unknown>>({ method: 'POST', path: `${FEED}/cards/:card/answer`, ...AGENT, body: ['kind', 'choice', 'text', 'files', 'reason', 'instead', 'revision'], idem: true }),
  /** One's own words about what is being made (`work.making`); `point`: the number it had when they were begun. */
  tellMaking: defineRoute<unknown, { point: number; text: string }>({ method: 'POST', path: `${FEED}/making/words`, ...AGENT, body: ['point', 'text'], idem: true }),
  /** What is being made, as far as it is, by the number of the answer it is made for. It answers as `file` does. */
  making: defineRoute({ method: 'GET', path: `${FEED}/making/:point`, ...AGENT, maxBytes: FILE_MOST }),
  /** A file on a finished card, by the number of its answer and its place in the list. Pictures come as base64. */
  file: defineRoute({ method: 'GET', path: `${FEED}/cards/:card/files/:point/:n`, ...AGENT, maxBytes: FILE_MOST }),
  /** What was wrong with a finished sheet when it was looked over, before anybody saw it; no `faults`: it is fine. `sum`: the text that
   *  was looked at. The first one counts, so it has no key. It answers with the page of the Feed. */
  measured: defineRoute<unknown, { sum: string; faults: readonly string[] }>({ method: 'POST', path: `${FEED}/cards/:card/files/:point/:n/measured`, ...AGENT, body: ['sum', 'faults'] }),
  /** What waits goes to the Bot now. */
  sendNow: defineRoute({ method: 'POST', path: `${FEED}/send-now`, ...AGENT }),
  undo: defineRoute<unknown, { key?: string }>({ method: 'POST', path: `${FEED}/undo`, ...AGENT, body: ['key'] }),
  map: defineRoute({ method: 'GET', path: `${FEED}/map`, ...AGENT }),
  decide: defineRoute<unknown, { value: string }>({ method: 'PUT', path: `${FEED}/map/:place`, ...AGENT, body: ['value'] }),
  takeBack: defineRoute({ method: 'POST', path: `${FEED}/map/:place/take-back`, ...AGENT }),
  made: defineRoute({ method: 'GET', path: `${FEED}/made`, ...AGENT }),
  content: defineRoute({ method: 'GET', path: `${FEED}/made/:made`, ...AGENT, maxBytes: CONTENT_MOST }),
  putIn: defineRoute<unknown, { seen?: string[] }>({ method: 'POST', path: `${FEED}/made/:made/put-in`, ...AGENT, body: ['seen'] }),
  takeOut: defineRoute({ method: 'POST', path: `${FEED}/made/:made/take-out`, ...AGENT }),
  again: defineRoute({ method: 'POST', path: `${FEED}/made/:made/again`, ...AGENT }),
  addWish: defineRoute<unknown, { text: string }>({ method: 'POST', path: `${FEED}/wishes`, ...AGENT, body: ['text'] }),
  removeWish: defineRoute({ method: 'DELETE', path: `${FEED}/wishes/:wish`, ...AGENT }),
} as const;
