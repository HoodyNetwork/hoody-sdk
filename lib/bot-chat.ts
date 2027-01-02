/**
 * Talk to a Bot — `box.agent.bots.ask()` and `box.agent.bots.followLogs()`.
 * Browser-safe (no Node imports). Maintained in lib/, not generated.
 *
 * ask() first reads whether the kit keeps message keys (GET /api/v1/agent/version
 * lists the `bots` or the `bot_message_idempotency` capability). When it does, the message goes with
 * postBotMessage's Idempotency-Key, a lost answer is retried under that key,
 * and a queued message is re-sent under it to read its turn. A kit that lists
 * neither ignores the key, so any second send there would queue the message
 * twice: the message goes once, without a key (a key set as a client default
 * header is blanked for that send), and a queued one is reported as
 * BOT_RECEIPT_UNAVAILABLE. The result's `keyed` says which case it was.
 * A message with files is not re-sent while it waits: it is read by its key, and
 * the files its receipt names must be the ones that were sent.
 *
 * What a caller sees from the agent's /bots routes:
 *
 * - POST /bots/{id}/messages answers 202 with a receipt: `posted` with the
 *   turn_id of the Bot turn it started, or `queued` while the Bot is busy.
 *   Messages queued by the end of the Bot's turn are posted together as its
 *   next turn. A message the Bot gave up on is `dropped`, with a `reason`; its
 *   key keeps answering so, and ask() ends with that reason.
 * - The reply is the Bot's `bot` log entry for that turn_id, present only when
 *   the Bot wrote text. A turn that ends silently, fails or is cancelled has
 *   none, so its end is read from GET /sessions/{session_id}/turns/{turn_id}.
 *   A turn cut short by an agent restart logs the text so far, then
 *   "[response interrupted: the agent restarted]". ask() takes that entry for
 *   no reply (`reply: null`, `turnState: 'interrupted'`).
 * - Sending the same message again with the same Idempotency-Key queues
 *   nothing: the kit answers with the same message_id and the message's
 *   current state, turn_id included once known. That re-send is how a queued
 *   message's turn_id is read.
 * - GET /bots/{id}/stream follows the log. Each `row` frame's id is its seq;
 *   a reconnect resumes with ?since=<seq> (the Last-Event-ID header is not an
 *   SDK option there). Besides rows the stream may carry `state` (the Bot,
 *   first and when it changes), `lagged` (entries before min_seq are no longer
 *   available; the rows that follow start at min_seq) and `end` (the Bot was
 *   deleted or the stream ended). followLogs() reconnects when the connection
 *   closes without an `end`, and when the stream stays silent, heartbeats
 *   included, for FOLLOW_IDLE_TIMEOUT_MS.
 */
import { BotsService } from '../generated/agent/bots.service.js';
import type { BotsServiceBase } from '../generated/agent/bots.service.generated.js';
import type { BotsMessagesService } from '../generated/agent/bots-messages.service.js';
import type { BotsFilesService } from '../generated/agent/bots-files.service.js';
import { isApiError, isRetryableApiError, RetiredOptionError } from '../generated/errors.js';
import { retireMethods } from './retired-accessor.js';
import { BOT_FILE_TIMEOUT_MS, describeBotDropReason, describeBotFileLimits, formatBotFileBytes, matchesBotMessageFiles, prepareBotMessageFiles, type BotAskFile } from './bot-message-files.js';
import type {
  AgentBotsMessagesSendResponse,
  AgentKitGetVersionResponse,
  AgentSessionsTurnsGetResponse,
} from '../generated/types.js';

export type { BotAskFile } from './bot-message-files.js';

/** The URL template variables: the LAST parameter of a Bot method (its options come before them on a kit whose Bot routes take a realm). */
type LastParameter<F extends (...args: never[]) => unknown> = Required<Parameters<F>> extends [...unknown[], infer L] ? L | undefined : never;
type TemplateVars = LastParameter<BotsServiceBase['get']>;
type BotStream = Awaited<ReturnType<BotsServiceBase['streamLogs']>>;
/** streamLogs()'s options. */
type StreamOptions = Parameters<BotsServiceBase['streamLogs']>[1];
/** A frame of a Bot's log stream. */
export type BotStreamFrame = BotStream extends AsyncIterable<infer F> ? F : never;
/** One row of a Bot's log, as the stream's `row` frame carries it. */
export type BotLogRow = Extract<BotStreamFrame, { declared: true; event: 'row' }>['data'];
/** A message's receipt, as POST /bots/{id}/messages returns it. */
export type BotMessageReceipt = AgentBotsMessagesSendResponse['data'];

/** The capability a kit lists when a keyed re-send queues nothing and answers with the same message's current state. */
export const BOT_MESSAGE_IDEMPOTENCY_CAPABILITY = 'bot_message_idempotency';

/**
 * The capabilities that say a kit keeps message keys. hoody-agent lists `bots` and not
 * BOT_MESSAGE_IDEMPOTENCY_CAPABILITY; its POST /bots/{id}/messages has honoured Idempotency-Key
 * since the /bots routes were released.
 */
const KEYED_RESEND_CAPABILITIES: ReadonlySet<string> = new Set([BOT_MESSAGE_IDEMPOTENCY_CAPABILITY, 'bots']);

export interface BotFollowLogsOptions {
  /**
   * The realm the Bot lives in: "global" or a realm id. Default: the agent's current realm.
   * A Bot id the realm does not hold is 404. (The earlier key `realm` is refused.)
   */
  agentRealm?: string;
  /** Yield the rows after this seq. Default: every row in the log. */
  since?: number;
  /** Ends the iteration (it throws the signal's reason). */
  signal?: AbortSignal;
  /**
   * Every frame that is not a row (`state`, `lagged`, `end`, and any name the
   * spec does not list), as it arrives.
   */
  onFrame?: (frame: BotStreamFrame) => void;
  /**
   * Reconnects in a row that yield no row before giving up (default 8). A
   * connection that yields a row, or stays open 30 s, resets the count.
   */
  maxRetries?: number;
  /**
   * Drops a connection that sends nothing for this many ms, a heartbeat
   * included, and reconnects after the last row (default 45000). Without it a connection that
   * died behind a proxy that keeps it open waits forever.
   */
  idleTimeoutMs?: number;
}

export interface BotAskOptions {
  /**
   * The realm the Bot lives in: "global" or a realm id. Default: the agent's current realm.
   * Every request ask() makes for the Bot (the message, its log, the Bot's session turn) goes to it.
   * (The earlier key `realm` is refused.)
   */
  agentRealm?: string;
  /**
   * The message's Idempotency-Key. Default: a new random key, returned as
   * `idempotencyKey`. Asking again with the same key, text and files (after a crash,
   * say) does not send the message twice; it waits for the same reply. A
   * blank key is refused (INVALID_IDEMPOTENCY_KEY).
   */
  idempotencyKey?: string;
  /** Up to four local files, in order. For a message of files alone, pass '' as the text. */
  files?: readonly BotAskFile[];
  /**
   * Follow the log from this seq. Default: the whole log, skipping to the
   * message's own row. Pass the seq you already followed to.
   */
  since?: number;
  /** Stops waiting: ask() rejects with the signal's reason. A message already sent stays sent. */
  signal?: AbortSignal;
  /**
   * Every log row read after the message's own row (after `since` when given),
   * the reply included, as it arrives.
   */
  onRow?: (row: BotLogRow) => void;
  /** Every stream frame that is not a row, as it arrives. */
  onFrame?: (frame: BotStreamFrame) => void;
  /** How often to re-read the receipt or the turn while waiting, in ms (default 2000). */
  pollMs?: number;
  /**
   * How long a turn the agent reports ended may take to log its reply
   * before the reply is taken to be none, in ms (default 10000).
   */
  replyGraceMs?: number;
}

export interface BotAskResult {
  /** The last receipt read: `posted`, with the turn_id the reply carries. */
  receipt: BotMessageReceipt;
  /** The message's key. It was sent only when `keyed` is true. */
  idempotencyKey: string;
  /**
   * True when the message went under `idempotencyKey`: asking again with that
   * key, text and files does not send it twice. False on a kit that does not keep
   * keys (one that lists neither `bots` nor `bot_message_idempotency`): the message went once,
   * without a key, and asking again sends it again.
   */
  keyed: boolean;
  /**
   * The Bot's reply; null when its turn ended without one (see `turnState`).
   * A turn cut short (the agent restarted under it, or it was cancelled) is
   * no reply either: its row, the text written before the cut and the kit's
   * "[response interrupted: …]" marker, is in `rows`, and `turnState` says
   * how it ended.
   */
  reply: BotLogRow | null;
  /**
   * The turn's state (completed, failed, cancelled, interrupted) as the agent
   * reports it, or `interrupted` / `cancelled` read from a cut turn's row.
   * Always set when `reply` is null.
   */
  turnState?: string;
  /** The rows onRow received, the reply included. */
  rows: BotLogRow[];
  /** The seq to follow the log from next. */
  since: number | undefined;
}

declare module '../generated/agent/bots.service.js' {
  interface BotsService {
    /**
     * Send `text`, and `files` when given, to the Bot under an Idempotency-Key and wait for its reply.
     * Resolves with the `bot` row of the turn that took the message, or with
     * `reply: null` once that turn has ended without one or was cut short
     * (`turnState` says how: `interrupted` when the agent restarted under it).
     *
     * A queued message waits for the Bot's current turn to end. A Bot turn
     * that waits on a gate (`pending_gate` on bots.get) keeps this waiting
     * until the gate is answered.
     *
     * Rejects with an Error carrying `code`, `idempotencyKey` and, once there is one, `receipt`:
     * - BOT_MESSAGE_DROPPED: the Bot gave up on the message and does not deliver it. `reason` says why
     *   (`access_revoked`, `key_conflict`, `file_unavailable`, `file_busy`, `file_too_large`). To send it again, use a new key.
     * - BOT_MESSAGE_OUTCOME_UNKNOWN: whether the Bot got the message could not be confirmed. With a `receipt`, read the
     *   conversation before sending it again. Without one (the answer to a message with files was lost), ask again with the
     *   same idempotencyKey, text and files within 24 hours: that does not send it twice.
     * - BOT_RECEIPT_UNAVAILABLE: the message is queued and the kit lists neither `bots` nor
     *   `bot_message_idempotency`, so the turn that takes it cannot be read: follow the log.
     * - BOT_MESSAGE_REQUEUED: the kit forgot the message and the re-send queued it again under a new
     *   message_id, `requeuedMessageId`.
     * - BOT_STREAM_ENDED: the Bot was deleted.
     *
     * With `files` also:
     * - BOT_FILES_UNAVAILABLE: the agent does not list `bot_files`; nothing was sent.
     * - BOT_FILE_REFUSED: the Bot refused a file, and the message was not sent. `apiCode` is the agent's code; `maxBytes`,
     *   `switch` (the Bot Files setting that can lift it) and `fileName` are set when known.
     * - BOT_FILE_OUTCOME_UNKNOWN: the upload of `fileName` could not be confirmed, and the message was not sent. Ask
     *   again with the same idempotencyKey: a file that was stored is used, never stored twice.
     *
     * Other kit errors surface as ApiError.
     */
    ask(id: string, text: string, options?: BotAskOptions, templateVars?: TemplateVars): Promise<BotAskResult>;
    /**
     * The Bot's log rows, live: the rows after `since`, then each new row as
     * it is written. Reconnects after a dropped or closed stream and resumes
     * after the last row it yielded, so no row is yielded twice or skipped. A
     * `lagged` frame (rows moved to the archive) moves the cursor to the rows
     * the log still holds. A connection that goes quiet for `idleTimeoutMs`
     * (45 s) is dropped and resumed the same way. Ends after an `end` frame
     * (the Bot was deleted).
     */
    followLogs(id: string, options?: BotFollowLogsOptions, templateVars?: TemplateVars): AsyncIterableIterator<BotLogRow>;
  }
}

interface RequestHttp {
  /** The client's own settings; `timeout` 0 is no deadline. */
  config?: { timeout?: number };
  get<T>(path: string, data?: Record<string, unknown>): Promise<T>;
}

interface ServiceInternals {
  http: RequestHttp;
  buildTemplateUrl(path: string, vars: Record<string, string | number | undefined>, query?: Record<string, unknown>, pathParams?: Record<string, unknown>): string;
}

const TERMINAL_TURN_STATES = new Set(['completed', 'failed', 'cancelled', 'interrupted']);
/**
 * The marker the agent closes a cut turn's text with (its sendTurnClose), alone or after
 * the partial text and a blank line. The row carries no other sign of the cut, and the
 * turn's state is not read on every poll, so a reply row is checked for it.
 */
const TURN_RESTART_MARKER = '[response interrupted: the agent restarted]';
const TURN_CUT_MARKER = /(?:^|\n\n)\[response interrupted: [^\]\n]+\]$/;

/** How a turn whose `bot` row this is was cut short, or undefined when the row is a reply. */
function cutTurnState(row: BotLogRow): string | undefined {
  const text = typeof row.text === 'string' ? row.text.trimEnd() : '';
  if (!TURN_CUT_MARKER.test(text)) return undefined;
  return text.endsWith(TURN_RESTART_MARKER) ? 'interrupted' : 'cancelled';
}

const LIVE_CONNECTION_MS = 30_000;
/** Bot replies ask() keeps while its message's turn is unknown: at most this many rows and this much text. */
const EARLY_REPLY_MAX_ROWS = 64;
const EARLY_REPLY_MAX_CHARS = 1_048_576;
/** How long followLogs() waits on a silent stream (no rows, no heartbeat) before it reconnects. */
const FOLLOW_IDLE_TIMEOUT_MS = 45_000;

interface StreamHttp {
  streamEvents(method: string, path: string, data?: unknown, options?: Record<string, unknown>): unknown;
}

/**
 * The service as stream() should see it to send the request with a read-idle
 * bound, which the generated method has no option for: its http adds
 * idleTimeoutMs to the stream options and is the client in every other way.
 * The request is the generated method's own (validation, URL, query, declared
 * frames), so it cannot drift from the spec.
 */
function withStreamIdleTimeout(svc: BotsService, idleTimeoutMs: number): BotsService {
  const http = (svc as unknown as { http: StreamHttp }).http;
  const bounded = Object.create(http, {
    streamEvents: {
      value: (method: string, path: string, data?: unknown, options?: Record<string, unknown>): unknown =>
        http.streamEvents(method, path, data, { ...options, idleTimeoutMs }),
    },
  }) as StreamHttp;
  return Object.create(svc, { http: { value: bounded } }) as BotsService;
}

interface PostHttp {
  post(path: string, data?: Record<string, unknown>): unknown;
  config?: { headers?: Record<string, string> };
}

/**
 * The service as messages.send() should see it on a kit that ignores the key: its
 * http sends the generated method's own request, except that the request does
 * not count as keyed and carries no key. A key set as a client default header
 * would otherwise ride the send and have a lost answer retried, which queues
 * the message twice there. The default header is overridden with a blank
 * value, which is no key.
 */
function withoutMessageKey(svc: BotsMessagesService): BotsMessagesService {
  const http = (svc as unknown as { http: PostHttp }).http;
  const unkeyed = Object.create(http, {
    post: {
      value: (path: string, data: Record<string, unknown> = {}): unknown => {
        const { declaredIdempotencyKeyHeader: declared, idempotencyKeyHeader: _minted, ...rest } = data;
        const name = typeof declared === 'string' && declared !== '' ? declared.toLowerCase() : 'idempotency-key';
        const headers = Object.fromEntries(
          Object.entries((rest.headers ?? {}) as Record<string, string>).filter(([h]) => h.toLowerCase() !== name),
        );
        for (const h of Object.keys(http.config?.headers ?? {})) if (h.toLowerCase() === name) headers[h] = '';
        return http.post(path, { ...rest, headers });
      },
    },
  }) as PostHttp;
  return Object.create(svc, { http: { value: unkeyed } }) as BotsMessagesService;
}

function botChatError(code: string, message: string, extra: Record<string, unknown>): Error {
  return Object.assign(new Error(message), { code }, extra);
}

/** The agent's file refusals, for a file whose name is known or not. */
const FILE_REFUSALS: Readonly<Record<string, (file: string | undefined) => string>> = {
  file_too_large: (file) => `${file === undefined ? 'A file' : `"${file}"`} is too large for this Bot.`,
  file_type_refused: (file) => file === undefined ? 'This Bot does not accept the type of one of the files.' : `This Bot does not accept the type of "${file}".`,
  file_invalid: (file) => `The Bot could not read ${file === undefined ? 'one of the files' : `"${file}"`}.`,
  file_busy: () => 'One of the files is used by too many waiting messages or tasks.',
  bot_files_full: () => "The Bot's file storage is full.",
  files_not_accepted: () => 'The Bot is not accepting files from you right now.',
};

/**
 * A failed upload (`fileName` given) or file message as ask() reports it: a refusal as BOT_FILE_REFUSED, an upload that
 * may have been stored as BOT_FILE_OUTCOME_UNKNOWN. Undefined for any other error.
 */
function fileError(error: unknown, extra: Record<string, unknown>, fileName?: string): Error | undefined {
  if (!isApiError(error)) return undefined;
  const body = (error.response !== null && typeof error.response === 'object' ? error.response : {}) as { message?: unknown; details?: unknown };
  const named = fileName === undefined ? {} : { fileName };
  const refusal = error.code !== undefined && Object.hasOwn(FILE_REFUSALS, error.code) ? FILE_REFUSALS[error.code] : undefined;
  if (refusal !== undefined) {
    const limits = describeBotFileLimits(body.details);
    // The agent's own sentence says what to do when there is no limit or setting to name, and for the limit of one kind
    // of file: a picture is measured after resizing, so its own size can be below that limit.
    const server = (limits.sentences.length === 0 || limits.scope === 'kind') && typeof body.message === 'string' ? body.message.trim() : '';
    const limit = limits.scope === 'kind' && !server.includes(formatBotFileBytes(limits.maxBytes!)) ? ` ${limits.sentences[0]}` : '';
    const said = server === '' ? [refusal(fileName), ...limits.sentences].join(' ')
      : `${fileName === undefined ? '' : `"${fileName}": `}${server.charAt(0).toUpperCase()}${server.slice(1)}${limit === '' || /[.!?]$/.test(server) ? '' : '.'}${limit}`;
    return botChatError('BOT_FILE_REFUSED', said, {
      ...extra, apiCode: error.code, status: error.status, cause: error, ...named,
      ...(limits.maxBytes === undefined ? {} : { maxBytes: limits.maxBytes }),
      ...(limits.setting === undefined ? {} : { switch: limits.setting }),
    });
  }
  if (fileName !== undefined && (error.outcome === 'unknown' || (body.details as { reason?: unknown } | undefined)?.reason === 'outcome_unknown')) {
    return botChatError('BOT_FILE_OUTCOME_UNKNOWN',
      `The upload of "${fileName}" could not be confirmed, so the message was not sent. Ask again with the same idempotencyKey: a file that was stored is used, never stored twice.`,
      { ...extra, ...named, status: error.status, cause: error });
  }
  return undefined;
}

function positive(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function newKey(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Resolves after `ms`, or as soon as `signal` aborts; never rejects. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
}

/** `ask()`: a look at the message or its turn that got no answer. */
const MISSED = Symbol('missed');
/** Codes of a call that this side ended, or whose answer it cannot take: asking again gives the same. */
const ENDED_HERE = new Set(['ABORTED', 'REQUEST_REFUSED', 'REDIRECT_REFUSED', 'PARSE_ERROR', 'RESPONSE_TOO_LARGE', 'FETCH_UNAVAILABLE']);
/** How long such looks may fail on end while the log stream is open. */
const MISSED_LOOKS_MS = 5 * 60_000;
/** Tries of its log stream on end: with their pauses (1, 2, 4 ... 30 s) about as long. */
const STREAM_RETRIES = 14;

/** A dropped or refused connection worth another try; anything else ends the follow. */
function reconnectable(error: unknown): boolean {
  if (!isApiError(error) || error.code === 'ABORTED') return false;
  if (error.code === 'STREAM_READ_FAILED' || error.code === 'STREAM_REQUEST_FAILED' || error.code === 'ETIMEDOUT') return true;
  return isRetryableApiError(error);
}

function frameData(frame: BotStreamFrame): unknown {
  return (frame as { data?: unknown }).data;
}

/**
 * The hand-written option bags renamed `realm` to `agentRealm` (the generated methods' key). In plain
 * JavaScript an old `realm` would be dropped without a word and the call would reach the Bot of the agent's
 * current realm instead, so it is refused by name.
 */
function refuseRetiredRealm(options: unknown, method: string): void {
  if (options !== null && typeof options === 'object' && (options as { realm?: unknown }).realm !== undefined) {
    throw new RetiredOptionError(method, 'realm', 'agentRealm');
  }
}

async function* followLogs(
  this: BotsService,
  id: string,
  options: BotFollowLogsOptions = {},
  templateVars?: TemplateVars,
): AsyncGenerator<BotLogRow, void, undefined> {
  refuseRetiredRealm(options, 'agent.bots.followLogs');
  const { signal, onFrame, agentRealm } = options;
  const maxRetries = Math.floor(positive(options.maxRetries, 8));
  const idleTimeoutMs = positive(options.idleTimeoutMs, FOLLOW_IDLE_TIMEOUT_MS);
  const bots = withStreamIdleTimeout(this, idleTimeoutMs);
  let since = options.since;
  let failures = 0;
  for (;;) {
    if (signal?.aborted) throw abortReason(signal);
    const opened = Date.now();
    let yielded = false;
    let ended: string | undefined;
    let retryMs: number | undefined;
    let delayMs: number;
    try {
      // One resume cursor: the query `since` (Last-Event-ID is not an option of streamLogs).
      const cursor = since === undefined ? {} : { since };
      const stream = await bots.streamLogs(id, { ...cursor, ...(agentRealm === undefined ? {} : { agentRealm }), ...(signal ? { signal } : {}) } as StreamOptions, templateVars);
      for await (const frame of stream) {
        if (typeof frame.retry === 'number' && frame.retry > 0) retryMs = frame.retry;
        if (frame.declared && frame.event === 'row') {
          const row = frame.data;
          const seq = typeof row.seq === 'number' ? row.seq : frame.seq;
          if (seq !== undefined && since !== undefined && seq <= since) continue;
          if (seq !== undefined) since = seq;
          yielded = true;
          failures = 0;
          yield row;
          continue;
        }
        onFrame?.(frame);
        if (frame.event === 'lagged') {
          // The rows that follow start at min_seq, which may be below the cursor (the Bot
          // was deleted and created again): accept them.
          const min = (frameData(frame) as { min_seq?: unknown } | undefined)?.min_seq;
          if (typeof min === 'number' && Number.isSafeInteger(min)) since = Math.max(0, min - 1);
        }
        if (frame.event === 'end') {
          // Only a deleted Bot ends its log. `retired` (the agent stops or restarts, the Bot goes on) and a log that
          // could not be read are a closed connection: try again from the cursor.
          const reason = (frameData(frame) as { reason?: unknown } | undefined)?.reason;
          if (typeof reason !== 'string' || reason === '' || /\bdeleted\b/i.test(reason)) return;
          ended = reason;
          break;
        }
      }
      if (yielded || Date.now() - opened >= LIVE_CONNECTION_MS) failures = 0;
      else if (++failures > maxRetries) {
        throw botChatError('BOT_STREAM_CLOSED', `the Bot log stream kept closing without a row${ended === undefined ? '' : ` (${ended})`}`, { since });
      }
      delayMs = retryMs ?? 1000;
    } catch (error) {
      if (signal?.aborted) throw abortReason(signal);
      if (!reconnectable(error)) throw error;
      // A connection the idle bound closed sent its last bytes idleTimeoutMs ago.
      const quietMs = isApiError(error) && error.code === 'ETIMEDOUT' ? idleTimeoutMs : 0;
      if (yielded || Date.now() - opened - quietMs >= LIVE_CONNECTION_MS) failures = 0;
      if (++failures > maxRetries) throw error;
      const after = (error as { retryAfterMs?: unknown }).retryAfterMs;
      delayMs = typeof after === 'number' && Number.isFinite(after) && after > 0
        ? after
        : Math.min(30_000, 1000 * 2 ** (failures - 1));
    }
    await pause(delayMs, signal);
  }
}

/** The names of the capabilities the kit supports and has available; none when it cannot say. */
async function readCapabilities(svc: ServiceInternals, templateVars: TemplateVars, signal: AbortSignal): Promise<string[]> {
  try {
    const url = svc.buildTemplateUrl('/api/v1/agent/version', templateVars ?? {}, {});
    const res = await svc.http.get<AgentKitGetVersionResponse>(url, { signal });
    return (res.data.capabilities ?? []).filter((c) => c.supported && c.available).map((c) => String(c.name));
  } catch (error) {
    if (signal.aborted) throw abortReason(signal);
    if (isApiError(error) && error.status === 404) return [];
    throw error;
  }
}

/** The turn's state as the agent reports it, or null when it reports none. */
async function turnState(svc: ServiceInternals, sessionId: string, turnId: string, templateVars: TemplateVars, signal: AbortSignal, realm: string | undefined): Promise<string | null> {
  const url = svc
    .buildTemplateUrl('/api/v1/agent/sessions/{id}/turns/{turn_id}', templateVars ?? {}, {}, { id: sessionId, turn_id: turnId })
    .replace('{id}', () => encodeURIComponent(sessionId))
    .replace('{turn_id}', () => encodeURIComponent(turnId));
  try {
    // The Bot's session lives in the Bot's realm: looked up in another, it is 404.
    const res = await svc.http.get<AgentSessionsTurnsGetResponse>(url, { signal, ...(realm === undefined ? {} : { headers: { 'X-Hoody-Realm': realm } }) });
    return typeof res.data.state === 'string' ? res.data.state : null;
  } catch (error) {
    if (signal.aborted) throw abortReason(signal);
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
}

async function ask(
  this: BotsService,
  id: string,
  text: string,
  options: BotAskOptions = {},
  templateVars?: TemplateVars,
): Promise<BotAskResult> {
  refuseRetiredRealm(options, 'agent.bots.ask');
  const svc = this as unknown as ServiceInternals;
  // agent.bots.messages and agent.bots.files (child services the client sets on this one): their generated methods send.
  const { messages, files: botFiles } = this as unknown as { messages: BotsMessagesService; files: BotsFilesService };
  const outer = options.signal;
  if (outer?.aborted) throw abortReason(outer);
  if (options.idempotencyKey !== undefined && (typeof options.idempotencyKey !== 'string' || options.idempotencyKey.trim() === '')) {
    // A blank key is no key to the kit: the re-send that reads a queued message's turn would
    // queue the message a second time.
    throw botChatError('INVALID_IDEMPOTENCY_KEY', 'idempotencyKey must not be blank; omit it to have one made', {});
  }
  const idempotencyKey = options.idempotencyKey ?? newKey();
  const realm = options.agentRealm;
  const inRealm = realm === undefined ? {} : { agentRealm: realm };
  const pollMs = positive(options.pollMs, 2000);
  const graceMs = positive(options.replyGraceMs, 10_000);
  const ctl = new AbortController();
  const signal = ctl.signal;
  const onAbort = (): void => ctl.abort(outer?.reason);
  outer?.addEventListener('abort', onAbort, { once: true });
  // Read before the first send. A kit without the capability ignores the key, so the message
  // goes without one: a send that carries a key is retried after a lost answer, and there that
  // retry would queue the message twice.
  let keyed = false;
  let sent: BotMessageReceipt | undefined;
  let rowsIter: AsyncGenerator<BotLogRow, void, undefined> | undefined;
  // One handled promise per pending row: a race that loses to the timer must not leave a
  // rejection nobody handles.
  const pull = (it: AsyncGenerator<BotLogRow, void, undefined>): Promise<{ r: IteratorResult<BotLogRow, void> }> => {
    const p = it.next().then((step) => ({ r: step }));
    p.catch(() => undefined);
    return p;
  };
  try {
    const capabilities = await readCapabilities(svc, templateVars, signal);
    keyed = capabilities.some((name) => KEYED_RESEND_CAPABILITIES.has(name));
    const inputs = options.files ?? [];
    if (inputs.length > 0 && !capabilities.includes('bot_files')) {
      throw botChatError('BOT_FILES_UNAVAILABLE', 'this agent does not support files for Bots; update hoody-agent on the computer', { idempotencyKey, keyed });
    }
    // Bytes take longer than an ordinary call: at least as long as the agent reads them. A client without a deadline keeps none.
    const ownTimeout = svc.http.config?.timeout;
    const withFiles = { ...inRealm, timeoutMs: ownTimeout === 0 ? 0 : Math.max(ownTimeout ?? 0, BOT_FILE_TIMEOUT_MS) };
    const prepared = inputs.length === 0 ? undefined : await prepareBotMessageFiles(inputs, idempotencyKey, async (file) => {
      try {
        // A per-call Content-Type replaces the method's own: the declared type is a hint the agent checks against the bytes.
        return (await botFiles.upload(id, file.bytes, {
          ...withFiles, name: file.name, headers: { 'Content-Type': file.mediaType }, idempotencyKey: file.idempotencyKey, signal,
        }, templateVars)).data.file;
      } catch (error) {
        if (signal.aborted) throw error;
        throw fileError(error, { idempotencyKey, keyed }, file.name) ?? error;
      }
    });
    const body = { text, ...prepared?.body };
    const send = async (): Promise<BotMessageReceipt> => {
      const request = prepared === undefined ? { ...inRealm, signal } : { ...withFiles, signal, redactBodyKeys: ['attachments'] };
      return keyed
        ? (await messages.send(id, body, { ...request, idempotencyKey }, templateVars)).data
        : (await withoutMessageKey(messages).send(id, body, request, templateVars)).data;
    };
    /** A file message's receipt, read by its key; it must name the files that were sent. */
    const readByKey = async (files: NonNullable<typeof prepared>): Promise<BotMessageReceipt | undefined> => {
      const { files: received, ...status } = (await messages.getByKey(id, idempotencyKey, { ...inRealm, signal, cache: false }, templateVars)).data;
      return matchesBotMessageFiles(received, files.identities) ? status : undefined;
    };
    const sendFirst = async (): Promise<BotMessageReceipt> => {
      try {
        return await send();
      } catch (error) {
        if (prepared === undefined || signal.aborted) throw error;
        const refused = fileError(error, { idempotencyKey, keyed });
        if (refused !== undefined) throw refused;
        // The agent's own 503 to the only try means that the message was not queued: its error says so, and it can be sent
        // again. After more tries it says nothing about the first one, whose answer may have been lost: read by the key.
        if (isApiError(error) && error.attempts === 1 && error.status === 503 && error.code === 'service_unavailable') throw error;
        const unclear = isApiError(error) && (error.outcome === 'unknown' || (error.outcome === 'answered' && (error.status === 0 || error.status >= 500)));
        if (!keyed || !unclear) throw error;
        const found = await readByKey(prepared).catch(() => undefined);
        if (signal.aborted) throw abortReason(signal);
        if (found !== undefined) return found;
        throw botChatError('BOT_MESSAGE_OUTCOME_UNKNOWN',
          'whether the Bot got this message could not be confirmed; ask again with the same idempotencyKey, text and files within 24 hours: that does not send it twice', { idempotencyKey, keyed, cause: error });
      }
    };
    let receipt = await sendFirst();
    sent = receipt;
    // A computer that is away for a moment is a missed look, no end: the log stream, which connects again by itself,
    // decides when the Bot is gone. Only looks that fail for MISSED_LOOKS_MS on end give up.
    let missedSince: number | undefined;
    /** Until the next look after a missed one: longer when the answer named a time. */
    let missedPause = pollMs;
    const look = async <T>(ask: () => Promise<T>): Promise<T | typeof MISSED> => {
      const begun = Date.now();
      try {
        const answer = await ask();
        missedSince = undefined;
        return answer;
      } catch (error) {
        // Status 0: no answer at all (refused, reset, no way there), unless this side ended the call.
        if (signal.aborted || !isApiError(error) || !(reconnectable(error) || (error.status === 0 && !ENDED_HERE.has(error.code ?? '')))) throw error;
        missedPause = Math.max(pollMs, error.retryAfterMs ?? 0);
        missedSince ??= begun;
        if (Date.now() - missedSince >= MISSED_LOOKS_MS) throw error;
        return MISSED;
      }
    };
    const messageId = receipt.message_id;
    const fail = (code: string, message: string, extra: Record<string, unknown> = {}): Error =>
      botChatError(code, message, { idempotencyKey, keyed, receipt, ...extra });
    const turnOf = (r: BotMessageReceipt): string | undefined =>
      r.state === 'posted' && typeof r.turn_id === 'string' && r.turn_id !== '' ? r.turn_id : undefined;
    // A dropped message stays dropped under its key: without this the wait would never end.
    const refuseDropped = (): void => {
      if (receipt.state !== 'dropped') return;
      const reason = receipt.reason;
      if (reason === 'outcome_unknown') {
        throw fail('BOT_MESSAGE_OUTCOME_UNKNOWN', 'the Bot could not confirm that it got this message; check the conversation before sending it again: it may already be there', { reason });
      }
      const said = describeBotDropReason(reason);
      const why = said !== undefined ? `: ${said}` : reason === undefined ? '' : ` (${reason})`;
      throw fail('BOT_MESSAGE_DROPPED',
        `the Bot did not deliver this message${why}.${reason === 'access_revoked' ? '' : ' To send it again, use a new key.'}`,
        reason === undefined ? {} : { reason });
    };
    refuseDropped();
    let turnId = turnOf(receipt);
    if (turnId === undefined && !keyed) {
      throw fail('BOT_RECEIPT_UNAVAILABLE', 'the message is queued and this kit cannot report the Bot turn that takes it; follow the log');
    }

    const rows: BotLogRow[] = [];
    let since = options.since;
    // Following the whole log, the rows before the message's own row are history: skip them.
    let reporting = options.since !== undefined;
    let reply: BotLogRow | null | undefined;
    let state: string | undefined;
    let endedAt: number | undefined;
    let ledger = true;
    let sessionId: string | undefined;
    let pollNow = false;
    // Bot replies read while the message's turn is not known yet, by turn id: a queued
    // message's reply can be logged before the receipt names its turn.
    const early = new Map<string, BotLogRow>();
    let earlyChars = 0;

    // A cut turn's row is no reply: null, with the state the agent reported or the marker says.
    const settle = (row: BotLogRow, known: string | undefined): [BotLogRow | null, string | undefined] => {
      const cut = cutTurnState(row);
      return cut === undefined ? [row, known] : [null, known ?? cut];
    };

    rowsIter = followLogs.call(this, id, { ...inRealm, ...(since === undefined ? {} : { since }), signal, maxRetries: STREAM_RETRIES, ...(options.onFrame ? { onFrame: options.onFrame } : {}) }, templateVars);
    let next = pull(rowsIter);
    let tick = pause(pollMs, signal);
    while (reply === undefined) {
      const step = await Promise.race([next, tick.then(() => null)]);
      if (signal.aborted) throw abortReason(signal);
      if (step !== null) {
        if (step.r.done) throw fail('BOT_STREAM_ENDED', 'the Bot log stream ended (the Bot was deleted) before the reply');
        const row = step.r.value;
        next = pull(rowsIter);
        if (typeof row.seq === 'number') since = row.seq;
        if (row.role === 'user' && row.message_id === messageId) {
          reporting = true;
          continue;
        }
        if (turnId !== undefined && row.role === 'bot' && row.turn_id === turnId) [reply, state] = settle(row, state);
        if (turnId === undefined && reporting && row.role === 'bot' && typeof row.turn_id === 'string') {
          earlyChars += (row.text ?? '').length;
          // Dropping one could drop the reply: stop instead. The message stays queued or posted.
          if (early.size >= EARLY_REPLY_MAX_ROWS || earlyChars > EARLY_REPLY_MAX_CHARS) {
            throw fail('BOT_REPLY_BACKLOG', 'too many Bot replies were logged before the kit named the turn of this message; read the reply from the log');
          }
          early.set(row.turn_id, row);
        }
        // The Bot's turn ended: a queued message is posted now.
        if (turnId === undefined && (row.role === 'bot' || row.role === 'system')) pollNow = true;
        if (reporting || reply !== undefined) {
          rows.push(row);
          options.onRow?.(row);
        }
        if (!pollNow) continue;
      }
      pollNow = false;
      if (turnId === undefined) {
        const again = await look(() => (prepared === undefined ? send() : readByKey(prepared)));
        if (again === MISSED) {
          tick = pause(missedPause, signal);
          continue;
        }
        if (again === undefined) {
          throw fail('BOT_MESSAGE_OUTCOME_UNKNOWN', "the message's key now names other files; read the conversation before sending it again");
        }
        if (again.message_id !== messageId) {
          throw fail('BOT_MESSAGE_REQUEUED', 'the kit dropped the message; the re-send queued it again', { requeuedMessageId: again.message_id });
        }
        // The read by key says less about the files than the first answer did: keep that.
        receipt = sent = prepared === undefined ? again : { ...receipt, ...again };
        refuseDropped();
        turnId = turnOf(again);
        if (turnId !== undefined) {
          const row = early.get(turnId);
          if (row !== undefined) [reply, state] = settle(row, state);
          early.clear();
        }
      } else if (endedAt !== undefined) {
        if (Date.now() - endedAt >= graceMs) reply = null;
      } else if (ledger) {
        const turn = turnId;
        const s = await look(async () => {
          sessionId ??= (await this.get(id, { ...inRealm, signal }, templateVars)).data.session_id;
          return turnState(svc, sessionId, turn, templateVars, signal, realm);
        });
        if (s === MISSED) {
          tick = pause(missedPause, signal);
          continue;
        }
        if (s === null) {
          ledger = false;
        } else if (TERMINAL_TURN_STATES.has(s)) {
          state = s;
          endedAt = Date.now();
        }
      }
      tick = pause(endedAt === undefined ? pollMs : Math.max(0, endedAt + graceMs - Date.now()), signal);
    }
    return { receipt, idempotencyKey, keyed, reply, ...(state === undefined ? {} : { turnState: state }), rows, since };
  } catch (error) {
    if (outer?.aborted) throw abortReason(outer);
    // The key, so that asking again does not send the message twice.
    if (error instanceof Error && Object.isExtensible(error) && !('idempotencyKey' in error)) {
      Object.assign(error, { idempotencyKey, keyed, ...(sent === undefined ? {} : { receipt: sent }) });
    }
    throw error;
  } finally {
    outer?.removeEventListener('abort', onAbort);
    ctl.abort();
    void rowsIter?.return(undefined).catch(() => undefined);
  }
}

const PATCHED = Symbol.for('hoody.bot-chat.patched');

/**
 * Install `ask()` and `followLogs()` on the generated Bots service (`box.agent.bots`), make the
 * retired `follow()` refuse by naming `followLogs()`, and make `resumeAll()` refuse a first argument
 * that is not an options object. Runs once when this module loads; calling it again does nothing.
 */
export function patchBotChatExtensions(): void {
  const proto = BotsService.prototype as unknown as Record<string | symbol, unknown>;
  if (proto[PATCHED]) return;
  proto[PATCHED] = true;
  proto.ask = ask;
  proto.followLogs = followLogs;
  // A renamed method; it refuses, naming followLogs().
  retireMethods(proto, 'agent.bots', { follow: 'agent.bots.followLogs()' });
  // `resume` is now `resumeAll` (every Bot; it takes options only). An argument that is not an options
  // object (a Bot id, say) is refused naming the method, never read as no options.
  const resumeAll = proto.resumeAll as ((this: unknown, ...args: unknown[]) => unknown) | undefined;
  if (typeof resumeAll === 'function') {
    proto.resumeAll = function (this: unknown, ...args: unknown[]): unknown {
      const first = args[0];
      if (first !== undefined && (first === null || typeof first !== 'object' || Array.isArray(first))) {
        throw new TypeError('agent.bots.resumeAll(options?) resumes every Bot and takes no Bot id: pass an options object or nothing');
      }
      return resumeAll.apply(this, args);
    };
  }
}

patchBotChatExtensions();
