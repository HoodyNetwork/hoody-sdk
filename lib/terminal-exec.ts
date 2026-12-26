/**
 * Terminal exec/shell — high-level wrappers for remote command execution.
 *
 * Architecture:
 *   This module extends HoodyClient with two convenience methods:
 *
 *   - `terminal.run(command, options?)` — run a command and wait for the result
 *     (like child_process.exec). Uses the HTTP run+poll path of
 *     `terminal.commands`. It lives on the terminal namespace, not at the
 *     root, so it cannot be mistaken for the Hoody Exec kit (`client.exec`).
 *
 *   - `shell(options?)` — open an interactive PTY session (like opening
 *     a remote terminal). Uses WebSocket duplex stream via TerminalClient.
 *
 *   Both methods require a computer-scoped client (via `withComputer()`).
 *   `shell` is attached to HoodyClient.prototype via module augmentation and
 *   runtime prototype patching, following the same pattern as exec-scripts.ts;
 *   `terminal.run` is installed on each client's terminal namespace object
 *   (`installTerminalRun`), because that object is per instance.
 */

import { Duplex } from 'stream';
import { HoodyClient } from './hoody-client.js';
import { TerminalClient, type TerminalClientOptions } from './terminal-client.js';
import { assertComputerScoped, type TerminalExecOptions, type TerminalExecResult } from './terminal-run.js';
import { type ProxyAuth, type ProxyAuthPolicy, isProxyAuthPolicy } from './proxy-auth.js';
import { terminalHostLabel, terminalIdOption } from './terminal-host.js';
import { retireAccessors } from './retired-accessor.js';
import { isWebSocketUpgradeRefusedError, type WebSocketUpgradeRefusedError } from './websocket-errors.js';
import { refuseRetiredOptions } from '../generated/errors.js';

export interface TerminalShellOptions {
  /** Working directory */
  cwd?: string;
  /** Shell type (bash, zsh, fish, sh) */
  shell?: string;
  /** System user */
  user?: string;
  /** Environment variables */
  env?: Record<string, string> | string[];
  /** Terminal columns (default: 80) */
  cols?: number;
  /** Terminal rows (default: 24) */
  rows?: number;
  /**
   * Join the terminal session with this id instead of opening a
   * fresh one. New sessions take 1-9999; pin your own in 1-1600 (1601-5000
   * back desktops and agents, 5001-7999 is the ephemeral pool, 8001-9999 is
   * Hoody Run and the Hub). Everyone who joins the same id shares one shell: its input,
   * its output and its state. `1` is the terminal the web UI opens by default.
   * A session opened this way outlives the connection.
   *
   * Omitted (the default), every `shell()` call gets a session of its own: the
   * kit assigns it an id in 5001-7999 (`shell.getTerminalId()`) and cleans it up
   * after the connection closes.
   *
   * `terminal_id` (the API's spelling) is read the same way; both set to
   * different terminals is refused. `serviceIndex` is a retired spelling and
   * is refused: a caller that passed `serviceIndex: 0` omits `terminalId` for a
   * fresh session; any other `serviceIndex: N` is `terminalId: N`.
   */
  terminalId?: number | string;
  /** The same as `terminalId`, in the API's spelling. */
  terminal_id?: number | string;
  /** Connection timeout in ms (default: 30000) */
  timeout?: number;
  /**
   * Auto-reconnect on disconnect (default: false). A reconnect comes back to
   * the same session: a fresh one is pinned to the id the kit gave it. Input
   * written while the connection is down is held and sent once the session is
   * confirmed to be the same one. If it is gone (the kit removes an idle
   * fresh session about a minute after its last client leaves), the shell
   * ends with an error and the held input is dropped; it is never sent to
   * another session, nor to a new shell process in the same one.
   *
   * When the shell process of a fresh session ends (`exit`), the shell ends
   * too, without an error, as it does without `reconnect`. A shell that joined
   * a named session comes back to it, and gets a new process there.
   *
   * After a reconnect the terminal sends the session's recent history and its
   * screen again, so that the display is complete. The shell emits `'redraw'`
   * right before it (see TerminalShell).
   */
  reconnect?: boolean;
  /**
   * With `reconnect`: give up after this many failed tries in a row (default:
   * never; the pause between two tries grows to 30 s). The shell then ends
   * with an error. A connection that held for 10 s starts the count again.
   * Also without a limit the shell ends with an error when the login is
   * refused, when the session is deleted, and when ten connections in a row
   * open but end within 10 s (an unknown `user` or `shell`, for example).
   */
  maxReconnectAttempts?: number;
}

/**
 * Interactive PTY shell session — a Node.js Duplex stream wrapping TerminalClient.
 *
 * Supports `.pipe()`, `.write()`, `.on('data')`, etc.
 *
 * `'redraw'` (offset: number): the output from here on does not continue the
 * earlier output, it starts over. The terminal sends the session's recent
 * history (up to 500 lines) and its screen again, then goes on live. It comes
 * after a reconnect, on joining a session that already runs, and again when
 * the program wrote while the terminal was sending. A person's terminal needs
 * nothing: the bytes clear the screen themselves. A program that collects the
 * output drops what it has:
 *
 * ```ts
 * let text = '';
 * shell.setEncoding('utf8');
 * shell.on('redraw', () => { text = ''; });
 * shell.on('data', (chunk) => { text += chunk; });
 * ```
 *
 * `offset` is the number of bytes the shell delivers before the redraw, for a
 * reader that does not take the output as it comes.
 *
 * Note: PTY sessions do NOT report exit codes. The shell stays alive until
 * you call `.destroy()` or the connection drops.
 */
export interface TerminalShell extends Duplex {
  /**
   * Resolves when the WebSocket connection is established and the kit has
   * named the session, so `getTerminalId()` is set. A kit that does not name the
   * session within a few seconds does not hold `ready` back: it resolves
   * with `getTerminalId()` still ''.
   */
  readonly ready: Promise<void>;
  /** Whether the underlying WebSocket is connected */
  isConnected(): boolean;
  /** Server-assigned terminal session ID ('' until the kit names the session) */
  getTerminalId(): string;
  /**
   * Resize the PTY. While a reconnected fresh session is still being
   * confirmed, the size is only recorded; it is sent once the session is
   * confirmed.
   */
  resize(cols: number, rows: number): void;
  /**
   * Send a signal to the running process.
   * - SIGINT: sends Ctrl+C (\x03) to the PTY. With `reconnect`, while a
   *   reconnected fresh session is still being confirmed, the Ctrl+C is held
   *   with the queued input, in order, and sent only once the session is
   *   confirmed; if it is not, it is dropped with the rest.
   * - Any other signal: disconnects the WebSocket (server kills the process)
   */
  kill(signal?: string): void;
  /** Disconnect and clean up */
  destroy(error?: Error): this;
}

// The `client.shell()` declaration lives in lib/index.ts (the Node entry), so the browser
// entry's types never reach this file's Node `stream` import.

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a WebSocket URL for terminal from urlTemplates directly.
 *
 * We cannot use `getKitUrl('terminal', null, index)` because it throws
 * when computer is null. Instead we build from the urlTemplates set by
 * `withComputer()`.
 */
function getTerminalWsUrl(client: any, serviceIndex = 0): string {
  const t = client.urlTemplates?.['terminal'];
  if (!t?.projectId || !t?.computerId || !t?.server) {
    throw new Error('shell() requires a computer-scoped client with terminal URL templates');
  }
  const domain: string =
    typeof client.resolveComputersDomain === 'function'
      ? client.resolveComputersDomain()
      : 'computers.hoody.com';
  // terminalHostLabel: an id of 10000 or more (only an older kit makes one)
  // does not fit `terminal-<N>` in a DNS label; it gets the proxy's short
  // `t-<N>` (lib/terminal-host.ts).
  return `wss://${terminalHostLabel(t.projectId, t.computerId, serviceIndex)}.${t.server}.${domain}`;
}

// ---------------------------------------------------------------------------
// shell() implementation — TerminalShell wrapping TerminalClient
// ---------------------------------------------------------------------------

/**
 * How long `ready` waits for the kit to name the session after the socket is
 * open. The frame follows the upgrade at once; the bound only keeps a kit that
 * never sends it from holding `ready` for the whole connection timeout.
 */
const TERMINAL_ID_WAIT_MS = 5000;

/** A connection that ends sooner than this after opening never became a usable shell. */
const SHORT_LINK_MS = 10_000;

/**
 * Without `maxReconnectAttempts`, this many short connections in a row end the
 * shell: a line that is down opens none, so here the terminal turns the shell
 * away each time (an unknown user or shell), and would do so for ever.
 */
const MAX_SHORT_LINKS = 10;

/** A close the TerminalClient does not reconnect after: the session or the request is refused for good. */
function isFinalClose(code: number): boolean {
  return code === 1002 || code === 1003 || code === 1008 || (code >= 4000 && code < 5000);
}

function closeText(code: number, reason: string): string {
  return `code ${code}${reason ? `: ${reason}` : ''}`;
}

/** The kit's words for a connection it closed because the shell process has ended (`exit`, or killed). */
const SHELL_ENDED = /^process (?:exited|terminated)\b/;

/** How often, and how many times, the kit's list is asked again for a shell process that has not started yet. */
const SHELL_START_POLL_MS = 500;
const SHELL_START_POLLS = 10;

/** One row of the kit's session list, as far as the shell reads it. */
interface SessionRow { is_ephemeral?: unknown; created_at?: unknown; incarnation?: unknown }

/**
 * The name of the shell process a session runs; null while none runs, undefined
 * when the row does not say (an older kit). A session outlives its shell
 * process: it keeps its id and creation time, and the next one to join it gets
 * a new process.
 */
function shellProcess(row: SessionRow | undefined): string | null | undefined {
  const name = row?.incarnation;
  return name === null || (typeof name === 'string' && name !== '') ? name : undefined;
}

/**
 * What a fresh (ephemeral) shell needs to come back to its own session after
 * a reconnect. Absent for a shell that joined a named session: that one is
 * addressed by its id from the start.
 */
interface FreshSessionAccess {
  /** WebSocket URL that joins the session with this id. */
  urlFor(terminalId: string): string;
  /** The session's row in the kit's list; undefined when it is not listed. */
  lookup(terminalId: string): Promise<SessionRow | undefined>;
}

/**
 * The creation time in a session row, when the row is usable as identity
 * evidence: an ephemeral session with a real creation time. Anything else is
 * no evidence (undefined).
 */
function sessionBirth(row: SessionRow | undefined): number | string | undefined {
  if (!row || row.is_ephemeral !== true) return undefined;
  const at = row.created_at;
  if (typeof at === 'number') return Number.isFinite(at) && at > 0 ? at : undefined;
  return typeof at === 'string' && at !== '' ? at : undefined;
}

class TerminalShellImpl extends Duplex implements TerminalShell {
  private _terminal: TerminalClient;
  /** A Promise property (a field, not a getter), like a WHATWG stream writer's `ready`. */
  readonly ready: Promise<void>;
  private _writeQueue: Array<{
    chunk: Buffer | string;
    encoding: BufferEncoding;
    callback: (error?: Error | null) => void;
  }> = [];
  private _flushing = false;
  private _connectFailed = false;
  private _eofPushed = false;
  /** Set for a fresh session opened with `reconnect` (see FreshSessionAccess). */
  private _fresh: FreshSessionAccess | undefined;
  /** Id of the fresh session reconnects are pinned to; '' until the kit names it. */
  private _pinnedId = '';
  /**
   * Creation time of the pinned session, read while the first connection was
   * still up: the evidence a reconnect is checked against. Resolves undefined
   * when there is none (lookup failed, no row, no creation time, or the
   * connection changed before the answer came).
   */
  private _pinnedBirth: Promise<number | string | undefined> | undefined;
  /** The shell process of the pinned session (see shellProcess); undefined until the kit has named it. */
  private _pinnedProcess: string | undefined;
  /** Bumped on every connect and disconnect: names one connection. */
  private _linkGen = 0;
  private _everConnected = false;
  /**
   * A reconnect is up but the session behind it is not confirmed yet. Nothing
   * reaches the socket in this state: the TerminalClient connection is held
   * (TerminalClient.holdSends: no handshake, input, resize, pause or resume),
   * writes and Ctrl+C wait in the queue, and output is kept back in
   * `_heldOutput` until it is known whose it is.
   */
  private _verifying = false;
  private _heldOutput: Buffer[] = [];
  /** Bytes of output taken for our readable side so far (see `_deliver`). */
  private _receivedBytes = 0;
  /** Where the redraws still to come start, in bytes like `_receivedBytes`. */
  private _redrawsAt: number[] = [];
  /** Output waiting behind a redraw; `redrawAt`: a redraw starts with this piece. */
  private _undelivered: Array<{ chunk: Buffer; redrawAt?: number }> = [];
  private _pushScheduled = false;
  /**
   * Without `reconnect`: the transport error of a connection whose close is
   * still to be reported. The shell ends on that close (see the 'error'
   * handler); the timer ends it if no close comes.
   */
  private _lostError: Error | null = null;
  private _lostTimer: ReturnType<typeof setTimeout> | null = null;
  /** With `reconnect`: the last error, when it was the server refusing the connection. */
  private _refused: WebSocketUpgradeRefusedError | undefined;
  /** With `reconnect`: when the present connection opened; undefined while none of this try did. */
  private _openedAt: number | undefined;
  /** Connections in a row that ended within SHORT_LINK_MS of opening, and how the last one ended. */
  private _shortLinks = 0;
  private _shortClose: { code: number; reason: string } | undefined;
  /** `end()` closed the connection itself. */
  private _finishing = false;

  constructor(url: string, terminalOptions: TerminalClientOptions, fresh?: FreshSessionAccess) {
    super({
      objectMode: false,
      readableHighWaterMark: 64 * 1024,
      writableHighWaterMark: 64 * 1024,
    });

    this._terminal = new TerminalClient(url, {
      ...terminalOptions,
      autoConnect: false,
      reconnect: terminalOptions.reconnect ?? false,
    });

    // Pipe terminal output to our readable side
    this._terminal.on('data', (chunk: Buffer) => {
      // Not ours until confirmed: delivered on success, discarded otherwise.
      if (this._verifying) { this._heldOutput.push(chunk); return; }
      if (!this._deliver(chunk)) {
        this._terminal.pause();
      }
    });

    // A redraw is announced when its first byte is delivered, which is later
    // than now while earlier output is still unread.
    this._terminal.on('redraw', (unread: number) => {
      this._redrawsAt.push(this._receivedBytes + this._heldBytes() + unread);
    });
    // Unread output past the client's limit is dropped, oldest first.
    this._terminal.on('output-dropped', (bytes: number) => {
      this._forgetOutput(this._receivedBytes + this._heldBytes() + this._terminal.readableLength, bytes);
    });

    // Do NOT manually emit 'close' here.
    // Node.js Duplex streams automatically emit 'close' after _destroy()
    // completes. Manual emission causes a duplicate 'close' event.
    this._terminal.on('close', () => {
      this._pushEof();
    });

    // When reconnect is enabled, transient errors
    // (e.g. WebSocket connect failures) should NOT destroy the wrapper —
    // TerminalClient will attempt reconnection. Destroying here defeats
    // the reconnect behavior. Only destroy when reconnect is disabled.
    this._terminal.on('error', (err: Error) => {
      if (!terminalOptions.reconnect) {
        // A transport error on an open connection comes just before its
        // close. Ending the shell at the error reported a lost link as a
        // normal close (1000 "Stream destroyed"): end it at
        // the close instead, so 'disconnect' carries the close's own code.
        if (this._terminal.isConnected() && !this.destroyed) {
          if (!this._lostError) {
            this._lostError = err;
            // The close follows the error at once (the transport's frame
            // settle waits at most 1 s); this only bounds a close that never comes.
            this._lostTimer = setTimeout(() => this._endLost(), 2000);
            (this._lostTimer as { unref?: () => void }).unref?.();
          }
          return;
        }
        this.destroy(err);
      }
      // When reconnect is enabled, TerminalClient handles retries internally.
      // A refused login ends them ('reconnect-failed' follows): keep it, to name it there.
      this._refused = isWebSocketUpgradeRefusedError(err) ? err : undefined;
    });

    this._fresh = terminalOptions.reconnect ? fresh : undefined;

    // Pin a fresh session to the id the kit gave it. Its first URL is the
    // "no terminal id" host with ephemeral=true, and connecting there again
    // would open ANOTHER session: a reconnect must name this one instead.
    this._terminal.on('terminal-id', (id: string) => {
      const access = this._fresh;
      if (!access || this._pinnedId || !id) return;
      this._pinnedId = id;
      this._terminal.retarget(access.urlFor(id), { ephemeral: false });
      // Every later connection opens held: nothing is sent on it until the
      // session behind it is confirmed (_confirmSameSession).
      this._terminal.holdSends();
      // Evidence only if it was read on the connection that got the id: an
      // answer that arrives after that connection is gone could describe
      // whatever holds the id by then.
      const gen = this._linkGen;
      this._pinnedBirth = access.lookup(id).then(
        (row) => {
          if (this._linkGen !== gen) return undefined;
          void this._learnProcess(row, gen);
          return sessionBirth(row);
        },
        () => undefined,
      );
    });

    this._terminal.on('reconnect-attempt', () => {
      // The try before this one never opened: the line is down, nobody turns us away.
      if (this._openedAt === undefined) this._shortLinks = 0;
      this._openedAt = undefined;
    });

    this._terminal.on('connect', () => {
      this._linkGen++;
      this._openedAt = Date.now();
      if (this._fresh && this._everConnected) {
        // A reconnect of a fresh session. The kit creates a session for an id
        // it no longer has, so being connected does not prove this is the
        // shell the held input was typed for: confirm before sending any.
        this._verifying = true;
        this._forgetOutput(this._receivedBytes, this._heldBytes());
        this._heldOutput = [];
        void this._confirmSameSession(this._linkGen);
        return;
      }
      this._everConnected = true;
      // Reset _connectFailed on successful
      // reconnect so writes are not permanently rejected.
      this._connectFailed = false;
      this.emit('connect');
      this._flushQueue();
    });

    // On disconnect, only
    // push EOF and drain writes when reconnect is disabled. If reconnect
    // is enabled, a temporary disconnect will reconnect — pushing EOF
    // would permanently end the readable side, causing ERR_STREAM_PUSH_AFTER_EOF
    // when new data arrives after reconnection.
    this._terminal.on('disconnect', (code: number, reason: string) => {
      this._linkGen++;
      // The close of a lost connection: ends the shell before the drain
      // below, whose write errors would end it first with a generic error.
      if (this._lostError) {
        this.emit('disconnect', code, reason);
        this._endLost(code);
        return;
      }
      // The shell process of a fresh session has ended: so has the shell, as
      // without `reconnect`. Joining the session again would start another process.
      const ended = this._fresh !== undefined && SHELL_ENDED.test(reason);
      if (!terminalOptions.reconnect || ended) {
        this._takeUnreadOutput();
        this._pushEof();
        // Set _connectFailed so future writes
        // are immediately rejected instead of silently queuing forever.
        this._connectFailed = true;
        this._drainQueueWithError(new Error(`Disconnected (code: ${code}, reason: ${reason})`));
      }
      this.emit('disconnect', code, reason);
      if (ended) {
        this._terminal.disconnect(reason);
        return;
      }
      // A fresh session that was lost before the kit named it cannot be
      // found again; a reconnect would open another one.
      if (this._fresh && this._everConnected && !this._pinnedId && !this.destroyed) {
        this._endSession(new Error(
          `shell(): the connection was lost (code: ${code}) before the terminal kit named the session, so it cannot be rejoined`,
        ));
      }
      // Closed by ourselves (destroy, kill, end), or ended just above.
      if (!terminalOptions.reconnect || this.destroyed || this._connectFailed || this._finishing) return;
      if (isFinalClose(code)) {
        // No reconnect follows: without this the shell stayed open for ever.
        this._endSession(new Error(`shell(): the terminal ended the session (${closeText(code, reason)})`));
        return;
      }
      if (Date.now() - (this._openedAt ?? 0) >= SHORT_LINK_MS) {
        this._shortLinks = 0;
        return;
      }
      this._shortLinks++;
      this._shortClose = { code, reason };
      // With a limit of the caller's own, the TerminalClient counts these too.
      if (terminalOptions.maxReconnectAttempts === Infinity && this._shortLinks >= MAX_SHORT_LINKS) {
        this._endSession(this._reconnectError(terminalOptions.maxReconnectAttempts));
      }
    });

    // Handle reconnect exhaustion. TerminalClient
    // emits 'reconnect-failed' when all retry attempts are used up. Without
    // this handler, the wrapper stays in limbo — not closed, not errored,
    // writes stall forever.
    if (terminalOptions.reconnect) {
      this._terminal.on('reconnect-failed', () => {
        this._connectFailed = true;
        this._pushEof();
        const error = this._reconnectError(terminalOptions.maxReconnectAttempts);
        this._drainQueueWithError(error);
        this.destroy(error);
      });
    }

    // Connect and expose as a promise. `ready` also waits for the kit's
    // SET_TERMINAL_ID frame, which follows the upgrade: without the wait
    // `terminalId` was still '' right after `await shell.ready`.
    this.ready = this._terminal.connect().then(() => this._waitForTerminalId(
      Math.min(TERMINAL_ID_WAIT_MS, terminalOptions.timeout ?? 30000),
    )).catch((err: Error) => {
      // If connection fails, drain queued writes
      // with error so callers don't hang indefinitely.
      this._connectFailed = true;
      this._drainQueueWithError(err);
      // Destroy the stream so consumers
      // using event listeners (not await) receive the error properly.
      this.destroy(err);
      throw err;
    });

    // Prevent unhandled Promise
    // rejection if consumer uses event listeners instead of awaiting
    // `shell.ready`. The error is already propagated via stream 'error'
    // event above; this just silences the unhandled rejection warning.
    this.ready.catch(() => {});
  }

  isConnected(): boolean {
    return this._terminal.isConnected();
  }

  getTerminalId(): string {
    return this._terminal.getTerminalId();
  }

  resize(cols: number, rows: number): void {
    this._terminal.resize(cols, rows);
  }

  kill(signal?: string): void {
    if (!signal || signal === 'SIGINT') {
      // Send Ctrl+C. Through the same gate as every write: on a connection
      // that is not confirmed yet (or behind input that is still queued) it
      // waits in the queue, so it can never reach a shell before the input
      // typed ahead of it, or a shell that is not this one.
      if (this._terminal.isConnected()) {
        if (this._verifying || this._lostError || this._writeQueue.length > 0 || this._flushing) {
          this._writeQueue.push({ chunk: '\x03', encoding: 'utf8', callback: () => undefined });
        } else {
          this._terminal.write('\x03');
        }
      }
    } else {
      // Mark wrapper as permanently failed so
      // subsequent writes are rejected immediately. kill() with non-SIGINT
      // intentionally terminates the session — it should not be recoverable
      // via reconnect.
      this._connectFailed = true;
      // Drain queued writes immediately so
      // callbacks don't hang. The disconnect handler only drains when
      // reconnect=false, but kill() is intentional — always drain.
      this._drainQueueWithError(new Error(`Shell killed with ${signal}`));
      // Push EOF so the readable side ends. Without
      // this, reconnect:true shells would never emit 'end' after kill(),
      // leaving consumers (pipe, await) hanging indefinitely.
      this._pushEof();
      // Disconnect — server will kill the shell process
      this._terminal.disconnect(`kill(${signal})`);
    }
  }

  // -- Duplex implementation --

  override _write(
    chunk: Buffer | string,
    encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ): void {
    if (this._connectFailed) {
      callback(new Error('Connection failed'));
      return;
    }

    // Check queue state to prevent out-of-order
    // writes. If the queue is non-empty or currently flushing, new writes
    // must go through the queue to preserve ordering.
    // A lost connection (_lostError) still reads as connected until its close
    // is reported: a write sent into it would fail and end the shell first.
    if (this._terminal.isConnected() && !this._verifying && !this._lostError && this._writeQueue.length === 0 && !this._flushing) {
      this._terminal.write(chunk, encoding, callback);
    } else {
      // Queue writes until connected and queue is drained
      this._writeQueue.push({ chunk, encoding, callback });
    }
  }

  override _read(_size: number): void {
    // Data is pushed from TerminalClient's 'data' event. While output waits
    // behind a redraw, read() goes on with it first.
    if (this._terminal && this._undelivered.length === 0) {
      this._terminal.resume();
    }
  }

  // Implement _final so that shell.end() properly tears
  // down the remote PTY session instead of leaving it orphaned.
  override _final(callback: (error?: Error | null) => void): void {
    this._finishing = true;
    this._terminal.disconnect('stream ended');
    callback();
  }

  override _destroy(error: Error | null, callback: (error?: Error | null) => void): void {
    if (this._lostTimer) clearTimeout(this._lostTimer);
    this._lostTimer = null;
    this._drainQueueWithError(error || new Error('Stream destroyed'));
    this._terminal.disconnect('Stream destroyed');
    this._terminal.destroy();
    callback(error);
  }

  /**
   * After a reconnect of a fresh session: release the held input only when
   * the session behind THIS connection is proven to be the one it was typed
   * for. Proof is a session the kit lists under the pinned id, ephemeral, with
   * exactly the creation time recorded while the first connection was up.
   *
   * Everything short of that ends the shell and drops the input: no recorded
   * creation time to compare with, a failed lookup, no row, another creation
   * time, a session that is not ephemeral. An id can be reused, so "a session
   * with this id exists" proves nothing.
   *
   * It must also run the same shell process, where the kit names it: the
   * session outlives an `exit`, and what was typed for the old shell must not
   * run in the next one. A process that was never seen counts as the same when
   * one runs now, and when none runs but no output ever came (it may only be
   * starting).
   *
   * `gen` names the connection being confirmed. An answer that arrives after
   * that connection is gone says nothing about the one that replaced it: it is
   * discarded, and the newer connection waits for its own confirmation.
   *
   * Nothing is deleted here. A reconnect to an id the kit no longer has makes
   * it create a plain session, but the list cannot tell that one from a
   * session someone else opened under the same id, so it is left in place
   * and named in the error.
   */
  private async _confirmSameSession(gen: number): Promise<void> {
    const access = this._fresh!;
    const id = this._pinnedId;
    let row: SessionRow | undefined;
    let known: number | string | undefined;
    let failure: unknown;
    try {
      [row, known] = await Promise.all([access.lookup(id), this._pinnedBirth]);
    } catch (err) {
      failure = err;
    }
    if (this.destroyed || gen !== this._linkGen) return;
    const now = sessionBirth(row);
    const sameSession = !failure && known !== undefined && now !== undefined && now === known;
    const runs = shellProcess(row);
    const processEnded = sameSession && runs !== undefined
      && (this._pinnedProcess !== undefined ? runs !== this._pinnedProcess : runs === null && this._receivedBytes > 0);
    if (sameSession && !processEnded) {
      void this._learnProcess(row, gen);
      this._verifying = false;
      this._connectFailed = false;
      // Handshake first (with the current size), then what was kept back.
      this._terminal.releaseSends();
      for (const chunk of this._heldOutput.splice(0)) this._deliver(chunk);
      this.emit('connect');
      this._flushQueue();
      return;
    }
    this._heldOutput = [];
    let why: string;
    if (failure) {
      why = `it could not be confirmed after the reconnect (${failure instanceof Error ? failure.message : String(failure)})`;
    } else if (known === undefined) {
      why = 'its identity was never recorded, so the session behind the reconnect cannot be confirmed to be the same one';
    } else if (row === undefined) {
      why = 'it no longer exists';
    } else if (processEnded) {
      why = 'the shell in it has ended';
    } else {
      why = 'another session now holds its id';
    }
    const stray = row !== undefined && !processEnded
      ? ` A session with id ${id} exists on the kit and was left untouched; if the reconnect created it, remove it with terminal.sessions.delete('${id}').`
      : '';
    this._endSession(new Error(
      `shell(): terminal session ${id} was lost: ${why}. Input written while disconnected was dropped, not sent to another session.${stray}`,
    ));
  }

  /**
   * Remember which shell process the pinned session runs. The first look at the
   * list can come before it has started: it is then looked for again, on the
   * same connection only. A kit that does not name it is not asked again.
   */
  private async _learnProcess(row: SessionRow | undefined, gen: number): Promise<void> {
    for (let poll = 0; this._pinnedProcess === undefined; poll++) {
      const runs = shellProcess(row);
      if (runs) this._pinnedProcess = runs;
      if (runs !== null || poll >= SHELL_START_POLLS) return;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, SHELL_START_POLL_MS);
        (timer as { unref?: () => void }).unref?.();
      });
      if (this.destroyed || gen !== this._linkGen) return;
      const next = await this._fresh!.lookup(this._pinnedId).catch(() => row);
      if (this.destroyed || gen !== this._linkGen) return;
      row = next;
    }
  }

  /**
   * Without `reconnect`: end the shell after its connection was lost (the
   * transport error held by the 'error' handler). The session itself may
   * still be running on the kit, so the error says how to rejoin it.
   */
  private _endLost(code?: number): void {
    if (this._lostTimer) clearTimeout(this._lostTimer);
    this._lostTimer = null;
    const cause = this._lostError;
    this._lostError = null;
    if (!cause || this.destroyed) return;
    const id = this._terminal.getTerminalId();
    this._connectFailed = true;
    this._pushEof();
    this.destroy(Object.assign(new Error(
      `shell(): the connection was lost${code !== undefined ? ` (code: ${code})` : ''}: ${cause.message}. `
      + `The session${id ? ` ${id}` : ''} may still be running on the kit: rejoin it with shell({ terminalId${id ? `: '${id}'` : ''} }), or open the shell with reconnect: true`,
    ), { cause }));
  }

  /** Why the reconnect was given up: a refused login, connections that do not last, or none at all. */
  private _reconnectError(maxTries: number | undefined): Error {
    const refused = this._refused;
    if (refused) {
      return Object.assign(new Error(`Reconnection failed: the server refused the connection (HTTP ${refused.status}, ${refused.code})`), { cause: refused });
    }
    const id = this._terminal.getTerminalId();
    const rejoin = `The session${id ? ` ${id}` : ''} may still be running: rejoin it with shell({ terminalId${id ? `: '${id}'` : ''} })`;
    if (this._openedAt !== undefined && this._shortLinks > 0 && this._shortClose) {
      const { code, reason } = this._shortClose;
      const many = this._shortLinks > 1 ? `${this._shortLinks} connections in a row` : 'the connection';
      return new Error(`Reconnection failed: ${many} ended within ${SHORT_LINK_MS / 1000} seconds of opening (${closeText(code, reason)})${code === 1006 ? `. ${rejoin}` : ''}`);
    }
    return new Error(`Reconnection failed: no connection after ${maxTries} ${maxTries === 1 ? 'try' : 'tries'} in a row (maxReconnectAttempts). ${rejoin}`);
  }

  /** End the shell for good: reject held and later writes, end the readable side, stop reconnecting. */
  private _endSession(error: Error): void {
    this._connectFailed = true;
    this._drainQueueWithError(error);
    this._pushEof();
    this.destroy(error);
  }

  /**
   * Resolve once the kit has named the session. Never rejects and never
   * outlives the connection: a close, or `timeoutMs` without the frame, also
   * resolve (the connection itself is up; `terminalId` is then still '').
   */
  private _waitForTerminalId(timeoutMs: number): Promise<void> {
    if (this._terminal.getTerminalId() || !this._terminal.isConnected()) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this._terminal.off('terminal-id', done);
        this._terminal.off('disconnect', done);
        this._terminal.off('close', done);
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      this._terminal.on('terminal-id', done);
      this._terminal.on('disconnect', done);
      this._terminal.on('close', done);
    });
  }

  private _heldBytes(): number {
    return this._heldOutput.reduce((sum, chunk) => sum + chunk.length, 0);
  }

  /** `bytes` of output from position `from` on will never be delivered: the redraws after them start earlier. */
  private _forgetOutput(from: number, bytes: number): void {
    this._redrawsAt = this._redrawsAt.map((at) => (at <= from ? at : Math.max(from, at - bytes)));
  }

  /**
   * One chunk of output to our readable side, cut where a redraw starts.
   * False: the reader is behind, no more for now.
   */
  private _deliver(chunk: Buffer): boolean {
    let rest = chunk;
    while (rest.length > 0) {
      const at = this._receivedBytes;
      let redraw = false;
      while (this._redrawsAt.length > 0 && this._redrawsAt[0]! <= at) {
        this._redrawsAt.shift();
        redraw = true;
      }
      const size = this._redrawsAt.length > 0 ? Math.min(rest.length, this._redrawsAt[0]! - at) : rest.length;
      this._undelivered.push({ chunk: rest.subarray(0, size), ...(redraw ? { redrawAt: at } : {}) });
      this._receivedBytes += size;
      rest = rest.subarray(size);
    }
    return this._pushUndelivered();
  }

  /**
   * Hand the waiting output to our readable side. Output that starts with a
   * redraw waits until the reader has read everything before it, so 'redraw'
   * never overtakes earlier output; `now` skips that wait for the first piece.
   */
  private _pushUndelivered(now = false): boolean {
    let room = true;
    let force = now;
    while (this._undelivered.length > 0) {
      const { chunk, redrawAt } = this._undelivered[0]!;
      if (redrawAt !== undefined) {
        if (this.readableLength > 0 && !force) {
          const waiting = this._undelivered.reduce((sum, piece) => sum + piece.chunk.length, 0);
          return this.readableLength + waiting < this.readableHighWaterMark;
        }
        this._undelivered[0] = { chunk };
        this.emit('redraw', redrawAt);
        // A listener may have ended the shell, or read.
        if (this.destroyed || this._eofPushed) return true;
        if (this._undelivered[0]?.chunk !== chunk) continue;
      }
      force = false;
      this._undelivered.shift();
      room = this.push(chunk);
    }
    return room;
  }

  /** The reader took what was there: output waiting behind it can go on. */
  override read(size?: number): any {
    const chunk = super.read(size);
    // Asked for more than is there: only more output helps this reader.
    const short = chunk === null && size !== undefined && size > this.readableLength;
    if (this._undelivered.length > 0 && !this._pushScheduled && (short || this.readableLength === 0)) {
      this._pushScheduled = true;
      // Later, so that the reader has handled this chunk before 'redraw'.
      setImmediate(() => {
        this._pushScheduled = false;
        if (this.destroyed || this._eofPushed) return;
        if (this._pushUndelivered(short)) this._terminal.resume();
      });
    }
    return chunk;
  }

  /**
   * The last connection is over: take the output the terminal client still
   * holds for a reader that is behind. The end pushed right after this would
   * cut it off. It waits on our readable side until the reader has taken it
   * (at most `maxBufferedOutputBytes`, which the client held already). Output of a
   * reconnect that is not confirmed yet is left out: it may be another shell's.
   */
  private _takeUnreadOutput(): void {
    if (this._verifying) return;
    while (!this.destroyed && !this._eofPushed && this._terminal.read() !== null) {
      // read() hands each piece to the 'data' handler, which delivers it.
    }
  }

  /**
   * Push EOF (null) to the readable side exactly once.
   * Both 'close' and 'disconnect' can fire in
   * sequence. Without this guard, push(null) would be called twice, which
   * is a stream state error.
   */
  private _pushEof(): void {
    if (!this._eofPushed) {
      while (this._undelivered.length > 0 && !this.destroyed) this._pushUndelivered(true);
      // A 'redraw' listener may have ended the shell meanwhile.
      if (this._eofPushed) return;
      this._eofPushed = true;
      this.push(null);
    }
  }

  /**
   * Drain all queued writes with an error. Called on destroy or connection failure.
   * Ensures all pending write callbacks are invoked.
   */
  private _drainQueueWithError(error: Error): void {
    const pending = this._writeQueue.splice(0);
    for (const queued of pending) {
      queued.callback(error);
    }
  }

  // Use queueMicrotask to prevent deep recursion
  // if TerminalClient.write() invokes callbacks synchronously. This turns
  // the recursive flush into a trampolined iteration.
  private _flushQueue(): void {
    if (this._flushing || this._verifying || this._lostError || !this._terminal.isConnected()) return;
    this._flushing = true;

    const flush = () => {
      // Re-check connection state between microtasks.
      // The queueMicrotask trampoline yields to the event loop, allowing
      // disconnect events to fire mid-flush. Without this guard, flush()
      // would write to a disconnected socket, causing errors that drain
      // the remaining queue (destroying queued writes that should be
      // preserved for reconnection).
      // Also check destroyed state — if consumer's write
      // callback called destroy(), the scheduled microtask should bail out.
      if (!this._terminal.isConnected() || this.destroyed || this._lostError) {
        this._flushing = false;
        return;
      }
      const item = this._writeQueue.shift();
      if (!item) {
        this._flushing = false;
        return;
      }
      this._terminal.write(item.chunk, item.encoding, (err) => {
        item.callback(err);
        if (err) {
          this._flushing = false;
          this._drainQueueWithError(err);
          return;
        }
        // Trampoline: defer next flush to avoid stack overflow on
        // synchronous callback paths with large queued write bursts.
        queueMicrotask(flush);
      });
    };

    flush();
  }
}

// The getters these reads replaced refuse, naming the method.
retireAccessors(TerminalShellImpl.prototype, 'TerminalShell', {
  connected: 'isConnected()',
  terminalId: 'getTerminalId()',
});

function shellImpl(
  this: HoodyClient,
  options?: TerminalShellOptions,
): TerminalShell {
  assertComputerScoped(this);
  refuseRetiredOptions(options, 'shell', [['serviceIndex', 'terminalId']]);
  const terminalId = terminalIdOption(options, 'shell()');

  const {
    cwd,
    shell: shellType,
    user,
    env,
    cols = 80,
    rows = 24,
    timeout = 30000,
    reconnect = false,
    maxReconnectAttempts = Infinity,
  } = options || {};
  if (typeof maxReconnectAttempts !== 'number' || !(maxReconnectAttempts >= 0)) {
    const got: unknown = maxReconnectAttempts;
    throw new TypeError(`shell(): maxReconnectAttempts must be a number of tries, 0 or more, got ${typeof got === 'string' ? JSON.stringify(got) : String(got)}`);
  }

  // The terminal id is the host index: the computers proxy takes terminal_id
  // from it and overwrites the query. Index 0 is "no terminal id"; the kit
  // serves it only with `ephemeral=true`, which is what gives each shell()
  // call its own session.
  const given = terminalId !== undefined && terminalId !== '';
  const index = given ? Number(terminalId) : 0;
  if (given && (!Number.isInteger(index) || index < 1 || index > 65535)) {
    throw new TypeError(`shell(): terminalId must be an integer from 1 to 65535, got ${JSON.stringify(terminalId)}; omit terminalId for a fresh session`);
  }

  const wsUrl = getTerminalWsUrl(this, index);

  const terminalOptions: TerminalClientOptions = {
    cols,
    rows,
    timeout,
    reconnect,
    maxReconnectAttempts,
  };
  if (cwd) terminalOptions.cwd = cwd;
  if (shellType) terminalOptions.shell = shellType;
  if (user) terminalOptions.user = user;
  if (env) terminalOptions.env = env;
  if (index === 0) terminalOptions.ephemeral = true;

  // Pass Kit proxy authentication to the terminal client
  if ((this as any).kitAuth) {
    const raw = (this as any).kitAuth;
    if (isProxyAuthPolicy(raw)) {
      const resolved = raw.services?.terminal || raw.default;
      if (resolved) terminalOptions.kitAuth = resolved;
    } else {
      terminalOptions.kitAuth = raw as ProxyAuth;
    }
  }

  // Only a fresh session needs this: a named one is addressed by its id already.
  const sessions = (): any => ((this as any).terminal ?? (this as any).api?.terminal)?.sessions;
  const fresh: FreshSessionAccess | undefined = index === 0 ? {
    urlFor: (id) => getTerminalWsUrl(this, Number(id)),
    lookup: async (id) => {
      // `cache: false`: with the client's GET cache on, a cached list would
      // show the session as it was, still there with the same creation time,
      // after it is gone or its id reused. Identity is only ever read live.
      const response = await sessions().list({ cache: false });
      const rows: unknown = Array.isArray(response) ? response : response?.data;
      return Array.isArray(rows)
        ? rows.find((row) => String((row as { terminal_id?: unknown })?.terminal_id) === id) as SessionRow | undefined
        : undefined;
    },
  } : undefined;

  return new TerminalShellImpl(wsUrl, terminalOptions, fresh);
}

// ---------------------------------------------------------------------------
// Prototype patching
// ---------------------------------------------------------------------------

const TERMINAL_EXEC_PATCH_MARKER = Symbol.for('hoody.sdk.terminal.exec.patch');

/**
 * Attach `shell()` to HoodyClient.prototype.
 *
 * Idempotent — safe to call multiple times (guarded by Symbol marker).
 * Called automatically when this module is imported.
 */
export function patchTerminalExecPrototype(): void {
  const prototype = HoodyClient.prototype as HoodyClient & Record<string | symbol, unknown>;
  if (prototype[TERMINAL_EXEC_PATCH_MARKER]) return;

  prototype.shell = shellImpl;

  prototype[TERMINAL_EXEC_PATCH_MARKER] = true;
}


// `terminal.run` lives in terminal-run.ts (browser-safe); re-exported so existing imports keep working.
export { installTerminalRun } from './terminal-run.js';
export type { TerminalExecOptions, TerminalExecResult } from './terminal-run.js';

// Auto-invoke at import time.
// When imported via hoody-client.ts there is a circular dependency:
//   hoody-client -> terminal-exec -> hoody-client (not yet initialized)
// In that case HoodyClient is not yet available and the patch will be
// applied later by patchHoodyClientMetrics() inside the HoodyClient
// constructor. The try/catch makes this safe for both import orderings.
try {
  patchTerminalExecPrototype();
} catch {
  // HoodyClient not yet initialized — will be patched later by hoody-client.ts
}
