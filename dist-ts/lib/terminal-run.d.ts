/**
 * `terminal.run(command, options?)`: run a command in the computer and wait for the result.
 *
 * Kept apart from terminal-exec.ts on purpose: this file is plain HTTP run+poll and uses no Node
 * builtin, so the browser bundle ships it as is. terminal-exec.ts (the `shell()` PTY stream) needs
 * `stream` and the Node TerminalClient, and the browser build stubs it.
 */
import { ApiError } from '../generated/errors.js';
export interface TerminalExecOptions {
    /** Working directory for command execution */
    cwd?: string;
    /** Shell to use (bash, zsh, fish, sh). 'tmux' is refused: run tmux itself as the command. */
    shell?: string;
    /** System user to run as */
    user?: string;
    /**
     * Timeout in seconds. 0 or omitted: 600 seconds for the default run and in the terminals 5001
     * to 7999 (the ephemeral ones), none in any other named terminal (terminalId N). There run()
     * waits until the command has ended, however long it prints nothing. When the terminal still
     * calls it running 40 minutes after the timeout (without one: after 40 minutes), it rejects with
     * the code COMMAND_STILL_RUNNING and the command runs on; for a command that takes longer pass a
     * timeout. For one that may never end
     * (a server, an editor, a question nobody answers), or whose end the terminal cannot see
     * (`exec bash`, `exec > file`), pass a timeout or a signal. In a
     * named terminal a timeout ends the wait, not the command: it runs on, and the next one waits
     * for it. Only an ephemeral terminal stops it. For an ephemeral terminal you made yourself with a
     * number outside 5001 to 7999, pass a timeout: without one it is held until the command ends.
     *
     * The computer runs only so many default runs at once (32). The next one waits for a free place,
     * at most a minute and not longer than its timeout, before its own time begins; then it rejects
     * with the code RAW_EXEC_BUSY, and the command was not started.
     *
     * A default run ends when the command has ended and every program it started has closed stdout and
     * stderr; the timeout stops them too (not one that made a session of its own, as `setsid` does). To leave a server running, send the output of the whole group away:
     * `(cd app && node server.js) > server.log 2>&1 &`. With `cd app && node server.js > server.log 2>&1 &`
     * the shell that waits for the server keeps the output open.
     */
    timeout?: number;
    /** Environment variables */
    env?: Record<string, string>;
    /**
     * Cancels the run and stops the command. The run then rejects as every aborted call does: an
     * ApiError with status 0 and code 'ABORTED' (its name is 'AbortError').
     */
    signal?: AbortSignal;
    /** Polling interval in ms (default: 250, min: 100). Only a named terminal (terminalId N) is polled. */
    pollIntervalMs?: number;
    /**
     * The terminal to run in. 0 (the default) runs the command as a process of its own on the
     * terminal-0 host, with no terminal: stdout and stderr come back apart and byte for byte.
     * N >= 1 runs it in terminal N itself (created when it does not exist yet), as a plain
     * execute: its display and environment stay, and the output is terminal text (stderr merged
     * into stdout, CRLF line endings, escape sequences removed, leading and trailing whitespace
     * trimmed). Such a command does not need the connection: when the line is lost, run() goes on
     * asking and returns the result once the line is back. After ten minutes without any answer it
     * rejects; the error's `commandId` is what `terminal.commands.get` takes. The default run is one
     * open request, and losing it stops the command: use a terminal number for a long one.
     *
     * `terminal_id` (the API's spelling) is read the same way; both set to different terminals is
     * refused. `serviceIndex` is a retired spelling and is refused: pass the same number as
     * `terminalId` (a caller that passed `serviceIndex: 0` omits it).
     */
    terminalId?: number;
    /** The same as `terminalId`, in the API's spelling. */
    terminal_id?: number | string;
}
export interface TerminalExecResult {
    /** Standard output, as UTF-8 text (the exact bytes are in stdoutBytes) */
    stdout: string;
    /**
     * Standard error, as UTF-8 text. A named terminal merges the command's own into stdout; what stands
     * here then is a note of the terminal service, for example that output was lost.
     */
    stderr: string;
    /**
     * The exact bytes the command wrote to stdout and stderr (binary data, bare LF, escape
     * sequences). Present for the default run; absent for a named terminal (terminalId N),
     * whose output is terminal text.
     */
    stdoutBytes?: Uint8Array;
    stderrBytes?: Uint8Array;
    /**
     * The output was cut at the kit's capture limit. run() then rejects (code OUTPUT_TRUNCATED)
     * and this result, incomplete, is the error's `result`; a resolved run is never cut.
     */
    stdoutTruncated?: boolean;
    stderrTruncated?: boolean;
    /** The signal that ended the command (SIGKILL, ...); null when it exited by itself. Default run only. */
    signal?: string | null;
    /** Process exit code (null if unknown, or when a signal ended the command) */
    exitCode: number | null;
    /** Whether the command timed out */
    timedOut: boolean;
    /** Execution duration in milliseconds
     */
    duration: number;
    /** Server-assigned command ID */
    commandId: string;
}
/**
 * Validate that the client is computer-scoped (has terminal urlTemplates).
 */
export declare function assertComputerScoped(client: any): void;
/**
 * What an aborted run throws: the ApiError every aborted call of the SDK throws (status 0, code
 * ABORTED, the signal's reason in the message and as `cause`). Its name stays 'AbortError', which
 * is what this helper threw before, for programs that check the name.
 */
export declare function abortedRun(signal: AbortSignal, known?: Pick<ApiError, 'outcome' | 'attempts'>): ApiError;
/**
 * In the range the kit gives to ephemeral terminals its own default is sent, not left out: a
 * session there can also be a persistent one, where leaving it out means those 10 s of silence.
 */
export declare const defaultTimeout: (index: number) => number;
/** NaN would read as "no timeout", and a negative one would end the default run's own request at once or never. */
export declare function checkTimeout(timeout: unknown, name: string): void;
/** How long one question waits for its answer. */
export declare const QUESTION_LIMIT_MS = 30000;
/** Ends the wait of a run whose command was under way for `waitedMs`, when that is past every limit. */
export declare function refuseEndless(waitedMs: number, timeout: number | undefined, commandId: string, index: number, name: string): void;
/**
 * The kit ended a command before the shell got to it: an empty result would read as a command that
 * ran. Only completion 'ended' says so for certain: after 'marker' it ran, after 'output_quiet' it
 * may still run. With an exit code it may have run: `started` is false too when the shell's output
 * was sent elsewhere (`exec > file`) and the command then ended the shell.
 */
export declare function refuseNeverRun(data: any, index: number, name: string, result: {
    commandId?: string;
    command_id?: string;
}): void;
/** The answer, or abortedRun() as soon as the signal fires; the request itself is not taken back. */
export declare function orAborted<T>(answer: Promise<T>, signal?: AbortSignal): Promise<T>;
/** The statuses of a command that has not ended. An unknown one is none of them: nobody waits on it for ever. */
export declare const isUnderWay: (status: unknown) => boolean;
/** An answer with nothing in it about how the command is doing or how it ended: empty, `{}`, cut by something on the way. */
export declare const saysNothing: (data: any) => boolean;
/**
 * Asks for a command until it has ended and returns that answer (runSsh). A lost answer says
 * nothing about the command: it is asked again, for MAX_SILENCE_MS.
 */
export declare function untilEnded(ask: () => Promise<any>, commandId: string, index: number, name: string, timeout?: number, signal?: AbortSignal): Promise<any>;
/** POSIX single-quote an argument for `sh -c` (every character literal but `'`); a plain word stays as it is. */
export declare function shellQuote(arg: string): string;
/**
 * Install `client.terminal.run` on this client's terminal namespace object. The object is
 * per instance (withComputer and withRealm build their own), so this runs for each client
 * from patchHoodyClientMetrics. Idempotent.
 */
export declare function installTerminalRun(client: object): void;
