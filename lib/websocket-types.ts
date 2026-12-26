/**
 * The classes `connect()` returns, as types: `box.cron.events.connect()` gives a `CronEventsConnectWebSocket`.
 * Type-only, so importing the package loads none of them.
 */
export type {
  AgentBotsConnectRealtimeWebSocket,
  AgentBotsConnectTwilioWebSocket,
  AgentBotsConnectVoiceWebSocket,
  AgentSessionsConnectWebSocket,
} from '../generated/agent/index.js';
export type { CronEventsConnectWebSocket } from '../generated/cron/index.js';
export type { CurlJobsConnectWebSocket } from '../generated/curl/index.js';
export type { NotesSocketsConnectWebSocket } from '../generated/notes/index.js';
export type { NotificationsConnectWebSocket } from '../generated/notifications/index.js';
export type { TerminalSessionsConnectWebSocket } from '../generated/terminal/index.js';
export type { WatchEventsConnectWebSocket } from '../generated/watch/index.js';
