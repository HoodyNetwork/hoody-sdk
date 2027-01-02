/**
 * `terminal.run(command, options?)`: run a command in the computer and wait for the result.
 *
 * Kept apart from terminal-exec.ts on purpose: this file is plain HTTP run+poll and uses no Node
 * builtin, so the browser bundle ships it as is. terminal-exec.ts (the `shell()` PTY stream) needs
 * `stream` and the Node TerminalClient, and the browser build stubs it.
 */
import { ApiError, isApiError, refuseRetiredOptions } from '../generated/errors.js';
import { callerAbortMessage } from './http-wire.js';
import { terminalIdOption } from './terminal-host.js';
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/**
 * Validate that the client is computer-scoped (has terminal urlTemplates).
 */
export function assertComputerScoped(client) {
    const t = client.urlTemplates?.['terminal'];
    if (!t) {
        throw new Error('terminal.run()/shell() require a computer-scoped client. Call withComputer() first.');
    }
    // Validate template completeness to give clear errors early
    if (!t.projectId || !t.computerId || !t.server) {
        throw new Error('Computer-scoped client has incomplete terminal URL templates (missing projectId, computerId, or server).');
    }
}
/**
 * What an aborted run throws: the ApiError every aborted call of the SDK throws (status 0, code
 * ABORTED, the signal's reason in the message and as `cause`). Its name stays 'AbortError', which
 * is what this helper threw before, for programs that check the name.
 */
export function abortedRun(signal, known = {}) {
    const error = new ApiError({
        message: callerAbortMessage(signal.reason),
        status: 0,
        code: 'ABORTED',
        cause: signal.reason,
        ...(known.outcome !== undefined ? { outcome: known.outcome } : {}),
        ...(known.attempts !== undefined ? { attempts: known.attempts } : {}),
    });
    error.name = 'AbortError';
    return error;
}
/**
 * Sleep with AbortSignal support. Rejects with abortedRun() if signal fires.
 *
 * setTimeout captures the resolve callback at bind time.
 * Reassigning the `resolve` variable afterward does nothing — the original
 * reference is still what setTimeout invokes. We wrap the timer callback
 * properly so that removeEventListener is always called on normal completion.
 */
function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(abortedRun(signal));
            return;
        }
        let onAbort;
        const timer = setTimeout(() => {
            // Timer fired normally — clean up abort listener before resolving
            if (onAbort && signal) {
                signal.removeEventListener('abort', onAbort);
            }
            resolve();
        }, ms);
        if (signal) {
            onAbort = () => {
                clearTimeout(timer);
                reject(abortedRun(signal));
            };
            signal.addEventListener('abort', onAbort, { once: true });
        }
    });
}
/**
 * What a terminal-kit refusal of the start request means for this call. The kit's own message
 * names the terminal by its id; this says what to change on the run() call.
 */
const TERMINAL_REFUSAL_HINTS = {
    PERSISTENT_SESSION: (index) => `terminal ${index} has a display and is not turned into an ephemeral session. `
        + 'Omit terminalId for a fresh ephemeral session',
    EPHEMERAL_SESSION: (index) => `terminal ${index} is an ephemeral session. Omit terminalId for a fresh one, `
        + `or delete it (terminal.sessions.delete('${index}')) and run again`,
    TERMINAL_ID_MISMATCH: (index) => `the request named another terminal than the terminal-${index} host. Use terminalId alone to pick the terminal`,
    // Not sent again by itself: the answer does not say whether the command had started. A computer that is still starting
    // answers so, and one that restarts under the command too.
    BACKEND_GATEWAY_ERROR: () => 'the terminal service did not answer, and the command may already have run. Check before you run it again. '
        + 'A computer that has just started needs a few seconds for its services: '
        + 'terminal.kit.getHealth() asks again until the service answers',
};
function explainTerminalRefusal(err, index) {
    if (!isApiError(err) || err.code === undefined)
        return err;
    if (!Object.prototype.hasOwnProperty.call(TERMINAL_REFUSAL_HINTS, err.code))
        return err;
    const hint = TERMINAL_REFUSAL_HINTS[err.code];
    return new ApiError({
        message: `terminal.run(): ${hint(index)} (${err.code}: ${err.message})`,
        status: err.status,
        code: err.code,
        ...(err.url !== undefined ? { url: err.url } : {}),
        ...(err.method !== undefined ? { method: err.method } : {}),
        ...(err.request !== undefined ? { request: err.request } : {}),
        ...(err.outcome !== undefined ? { outcome: err.outcome } : {}),
        ...(err.attempts !== undefined ? { attempts: err.attempts } : {}),
        response: err.response,
        cause: err,
    });
}
/**
 * The longest timeout the kit takes, 23 days: what "no timeout" is sent as in a named terminal.
 * Without one the kit stops waiting after 10 s without output and calls the command completed,
 * with no exit code, while it runs on (completion output_quiet).
 */
const NO_LIMIT_SECONDS = 2_000_000;
/**
 * In the range the kit gives to ephemeral terminals its own default is sent, not left out: a
 * session there can also be a persistent one, where leaving it out means those 10 s of silence.
 */
export const defaultTimeout = (index) => (index >= 5001 && index <= 7999 ? 600 : NO_LIMIT_SECONDS);
/** NaN would read as "no timeout", and a negative one would end the default run's own request at once or never. */
export function checkTimeout(timeout, name) {
    if (typeof timeout === 'number' && !(Number.isFinite(timeout) && timeout >= 0)) {
        throw new TypeError(`${name}: timeout must be a number of seconds, 0 or more, got ${timeout}`);
    }
}
/** The kit runs only so many raw commands at once (32 by default); about this long the default run waits for a free place. */
const MAX_BUSY_MS = 60_000;
/**
 * How long a run in a named terminal goes on asking while no question about its command gets an
 * answer (the line is down, the network changed). The command runs on meanwhile.
 */
const MAX_SILENCE_MS = 10 * 60_000;
/** How long one question waits for its answer. */
export const QUESTION_LIMIT_MS = 30_000;
/** The most one question counts as silence: one that was open while the machine slept took longer by the clock. */
const MAX_QUESTION_MS = 60_000;
/** Failures without a status that are not the network's: asking again would end the same way. */
const NOT_THE_NETWORK = new Set([
    'ABORTED', 'REQUEST_REFUSED', 'REDIRECT_REFUSED', 'PARSE_ERROR', 'RESPONSE_TOO_LARGE', 'FETCH_UNAVAILABLE',
]);
/** The network failed or a time limit passed; the code, when there is one, is the runtime's (ECONNRESET, ENOTFOUND, ...). */
function isLostConnection(err) {
    return isApiError(err) && err.status === 0 && (err.code === undefined || !NOT_THE_NETWORK.has(err.code));
}
/** The question got no answer from the terminal service: no connection, a time limit, or a gateway's 502, 503, 504. */
function isNoAnswer(err) {
    return isLostConnection(err) || (isApiError(err) && (err.status === 502 || err.status === 503 || err.status === 504));
}
/** All places for raw commands were taken: the kit started nothing, so the same command can be sent again. */
const isBusy = (err) => isApiError(err) && err.status === 503 && err.code === 'RAW_EXEC_BUSY';
/**
 * Cut output must not pass for a complete run (exit 0 with half a file): like Node's exec() past
 * maxBuffer, reject, with what was read and the command's own status on the error.
 */
function refuseCut(result, reason = '') {
    if (!result.stdoutTruncated && !result.stderrTruncated)
        return result;
    const cut = [result.stdoutTruncated ? 'stdout' : '', result.stderrTruncated ? 'stderr' : ''].filter(Boolean).join(' and ');
    throw Object.assign(new Error(`terminal.run(): ${cut} passed the terminal kit's capture limit; the output is incomplete (error.result holds it)${reason ? `: ${reason}` : ''}`), { code: 'OUTPUT_TRUNCATED', commandId: result.commandId, result });
}
/** The command's id on the error of a run that ended before its command: with it the caller can ask again. */
function withCommandId(err, commandId) {
    return err instanceof Error ? Object.assign(err, { commandId }) : err;
}
function givenUp(err, commandId, index, name = 'terminal.run()') {
    return reworded(err, `${name}: no answer for ${MAX_SILENCE_MS / 60_000} minutes (${err.message}). The command may still be running${index ? ` in terminal ${index}` : ''}: `
        + `ask with terminal.commands.get('${commandId}', {}, { serviceIndex: ${index} })`);
}
/**
 * How long a command may be called running, on top of the caller's timeout, before the wait ends.
 * The kit can miss an end: after `exec` in a tmux pane nothing is left that would report it.
 */
const MAX_WAIT_MS = 40 * 60_000;
/** Ends the wait of a run whose command was under way for `waitedMs`, when that is past every limit. */
export function refuseEndless(waitedMs, timeout, commandId, index, name) {
    if (waitedMs < MAX_WAIT_MS + (timeout || 0) * 1000)
        return;
    throw Object.assign(new Error(`${name}: the command has not ended after ${Math.round(waitedMs / 60_000)} minutes${index ? ` in terminal ${index}` : ''}. It may still be running, or its end was missed: `
        + `ask with terminal.commands.get('${commandId}', {}, { serviceIndex: ${index} }). For a command that takes this long pass a timeout longer than it.`), { code: 'COMMAND_STILL_RUNNING', commandId });
}
/**
 * The kit ended a command before the shell got to it: an empty result would read as a command that
 * ran. Only completion 'ended' says so for certain: after 'marker' it ran, after 'output_quiet' it
 * may still run. With an exit code it may have run: `started` is false too when the shell's output
 * was sent elsewhere (`exec > file`) and the command then ended the shell.
 */
export function refuseNeverRun(data, index, name, result) {
    if (data?.started !== false || data.completion !== 'ended' || typeof data.exit_code === 'number')
        return;
    if (data.timed_out === true || data.status === 'timed_out')
        return;
    // A named terminal puts the command's own stderr into stdout: what stands in `stderr` is the kit's word.
    const why = typeof data.stderr === 'string' ? data.stderr.trim() : '';
    throw Object.assign(new Error(`${name}: the command was never run in terminal ${index}${why ? ` (${why})` : ''}`), { code: 'COMMAND_NOT_RUN', commandId: result.commandId ?? result.command_id, result });
}
/** The answer, or abortedRun() as soon as the signal fires; the request itself is not taken back. */
export function orAborted(answer, signal) {
    if (!signal)
        return answer;
    return new Promise((resolve, reject) => {
        const onAbort = () => reject(abortedRun(signal));
        signal.addEventListener('abort', onAbort, { once: true });
        answer.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
    });
}
/** The statuses of a command that has not ended. An unknown one is none of them: nobody waits on it for ever. */
export const isUnderWay = (status) => status === 'running' || status === 'queued' || status === 'pending';
/** An answer with nothing in it about how the command is doing or how it ended: empty, `{}`, cut by something on the way. */
export const saysNothing = (data) => !data?.status && typeof data?.exit_code !== 'number' && !data?.completion && data?.timed_out !== true;
/**
 * A 200 that says nothing about the command counts as no answer, so the command is asked for again, for MAX_SILENCE_MS
 * at most. It was taken for the end before.
 */
function refuseHollow(answer) {
    if (!saysNothing(answer?.data ?? answer))
        return;
    throw new ApiError({ message: 'the answer did not say whether the command has ended', status: 0 });
}
/**
 * Asks for a command until it has ended and returns that answer (runSsh). A lost answer says
 * nothing about the command: it is asked again, for MAX_SILENCE_MS.
 */
export async function untilEnded(ask, commandId, index, name, timeout, signal) {
    const begun = Date.now();
    let silentMs = 0;
    let waitedMs = 0;
    for (;;) {
        const passed = Date.now() - begun;
        const pause = passed > 10_000 ? 1000 : passed > 2000 ? 500 : 250;
        await sleep(pause, signal);
        const askedAt = Date.now();
        try {
            const answer = await ask();
            refuseHollow(answer);
            const data = answer?.data ?? answer;
            if (!isUnderWay(data?.status))
                return data;
            silentMs = 0;
            waitedMs += Math.min(Date.now() - askedAt, MAX_QUESTION_MS) + pause;
        }
        catch (err) {
            if (isApiError(err) && err.status === 404 && passed < 2000)
                continue; // not written down yet
            if (!isNoAnswer(err))
                throw withCommandId(err, commandId);
            const lost = Math.min(Date.now() - askedAt, MAX_QUESTION_MS) + pause;
            silentMs += lost;
            waitedMs += lost;
            if (silentMs >= MAX_SILENCE_MS)
                throw withCommandId(givenUp(err, commandId, index, name), commandId);
            continue;
        }
        refuseEndless(waitedMs, timeout, commandId, index, name);
    }
}
/**
 * The default run is one open request: the terminal service stops its command when it sees the connection close.
 * Whether the command had ended by then is not known here.
 */
function lostRun(err) {
    return reworded(err, `terminal.run(): the connection was lost before the result arrived (${err.message}). The command may have run to its end; `
        + 'if it was still running, it is stopped once the terminal service sees the closed connection. Check before you run it again. '
        + 'For a long one pass terminalId, for example { terminalId: 7 }: it runs on, and its result comes once the connection is back');
}
/** The same failure under a message that says what it means for this run. */
function reworded(err, message) {
    return new ApiError({
        message,
        status: err.status,
        ...(err.code !== undefined ? { code: err.code } : {}),
        ...(err.url !== undefined ? { url: err.url } : {}),
        ...(err.method !== undefined ? { method: err.method } : {}),
        ...(err.request !== undefined ? { request: err.request } : {}),
        response: err.response,
        cause: err,
        ...(err.outcome !== undefined ? { outcome: err.outcome } : {}),
        ...(err.attempts !== undefined ? { attempts: err.attempts } : {}),
    });
}
/** POSIX single-quote an argument for `sh -c` (every character literal but `'`); a plain word stays as it is. */
export function shellQuote(arg) {
    if (/^[A-Za-z0-9_\-./=:@%+,]+$/.test(arg))
        return arg;
    return `'${arg.replace(/'/g, "'\\''")}'`;
}
/** Base64 to bytes with no Node builtin (this file ships in the browser bundle). */
function decodeBase64(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++)
        bytes[i] = bin.charCodeAt(i);
    return bytes;
}
/**
 * The default run (no terminalId) in the kit's raw mode. A PTY turns LF into
 * CRLF, merges stderr into stdout, strips escapes and whitespace and stops at a NUL byte; raw
 * mode runs `bash -c` as a process on pipes and returns the exact bytes. It answers once the
 * command has ended (wait=true; raw mode has no /result or /abort), so cancelling is closing
 * the request: the kit then stops the command's process group.
 */
async function runRaw(terminalApi, command, o, templateVars) {
    const startTime = Date.now();
    // Raw mode always starts bash (or /bin/sh); another shell is started from there.
    const cmd = o.shell && o.shell !== 'bash' ? `exec ${shellQuote(o.shell)} -c ${shellQuote(command)}` : command;
    // The answer comes at the command's timeout at the latest (the given one, else the kit's
    // default of 600 s) plus the kit's SIGTERM-to-SIGKILL grace: the request must outlast it
    // rather than end at the client's default request timeout while the command runs on.
    const timeoutMs = ((o.timeout || 600) + 30) * 1000;
    const send = () => terminalApi.commands.run({
        command: cmd,
        mode: 'raw',
        wait: true,
        timeout: o.timeout || undefined,
        cwd: o.cwd || undefined,
        env: o.env || undefined,
    }, { terminal_id: '0', user: o.user || undefined, signal: o.signal, timeoutMs }, templateVars);
    const maxBusyMs = Math.min(MAX_BUSY_MS, (o.timeout || Infinity) * 1000);
    let response;
    try {
        for (let pause = 250;; pause = Math.min(pause * 2, 2000)) {
            try {
                response = await send();
                break;
            }
            catch (err) {
                // Not all at the same moment again: many runs may wait side by side.
                const nap = pause * (0.5 + Math.random());
                // Never start the command after the caller's own time is over.
                if (!isBusy(err) || Date.now() - startTime + nap >= maxBusyMs)
                    throw err;
                await sleep(nap, o.signal);
                // The nap was longer than asked for (a laptop that slept).
                if (Date.now() - startTime >= maxBusyMs)
                    throw err;
            }
        }
    }
    catch (err) {
        if (o.signal?.aborted)
            throw abortedRun(o.signal, isApiError(err) ? err : {});
        // Never sent (no connection at all): nothing ran, and the error says so itself.
        if (isLostConnection(err) && err.outcome !== 'not_sent')
            throw lostRun(err);
        throw explainTerminalRefusal(err, 0);
    }
    const data = response?.data ?? response;
    if (typeof data?.stdout_b64 !== 'string' || typeof data.stderr_b64 !== 'string') {
        throw new Error('terminal.run(): the computer\'s terminal kit did not return the command\'s exact output; update the terminal kit in the computer');
    }
    const stdoutBytes = decodeBase64(data.stdout_b64);
    const stderrBytes = decodeBase64(data.stderr_b64);
    const text = new TextDecoder();
    const result = {
        stdout: text.decode(stdoutBytes),
        stderr: text.decode(stderrBytes),
        stdoutBytes,
        stderrBytes,
        stdoutTruncated: data.stdout_truncated === true,
        stderrTruncated: data.stderr_truncated === true,
        signal: typeof data.signal === 'string' ? data.signal : null,
        exitCode: typeof data.exit_code === 'number' ? data.exit_code : null,
        timedOut: data.timed_out === true || data.status === 'timed_out',
        duration: Date.now() - startTime,
        commandId: typeof data.command_id === 'string' ? data.command_id : '',
    };
    return refuseCut(result);
}
// ---------------------------------------------------------------------------
// exec() implementation
// ---------------------------------------------------------------------------
async function execImpl(command, options) {
    assertComputerScoped(this);
    refuseRetiredOptions(options, 'terminal.run', [['serviceIndex', 'terminalId']]);
    const givenTerminal = terminalIdOption(options, 'terminal.run()');
    const { cwd, shell: shellType, user, timeout = 0, env, signal, pollIntervalMs: userPollInterval = 250, } = options || {};
    // `terminal_id` comes in the API's string form: only digits are a number.
    const serviceIndex = givenTerminal === undefined ? 0
        : typeof givenTerminal === 'string' ? (/^\d+$/.test(givenTerminal) ? Number(givenTerminal) : Number.NaN) : givenTerminal;
    const pollInterval = Number.isFinite(userPollInterval) ? Math.max(100, userPollInterval) : 250;
    // Check if already aborted
    if (signal?.aborted) {
        throw abortedRun(signal, { outcome: 'not_sent', attempts: 0 });
    }
    // Access the terminal execution service.
    // In the generated client, kit namespaces (terminal, exec, files, etc.)
    // are top-level properties, not nested under `api`.
    const terminalApi = this.terminal ?? this.api?.terminal;
    if (!terminalApi?.commands) {
        throw new Error('Terminal commands service not available');
    }
    // tmux swallows the completion marker, so a run inside it never ends and leaks a tmux session.
    if (shellType === 'tmux') {
        throw new TypeError("terminal.run(): shell 'tmux' is not supported for a one-shot command; run tmux itself, for example terminal.run(\"tmux new -d -s work 'make build'\")");
    }
    if (!Number.isInteger(serviceIndex) || serviceIndex < 0 || serviceIndex > 65535) {
        throw new TypeError(`terminal.run(): terminalId must be an integer from 0 to 65535, got ${JSON.stringify(givenTerminal)}`);
    }
    checkTimeout(timeout, 'terminal.run()');
    // The host picks the terminal: the computers proxy sets terminal_id from its index.
    // terminal-0 (the default) runs the command in raw mode, with no terminal session; on
    // terminal-N the command runs in terminal N as a plain execute. ephemeral=true there
    // would ask the kit to turn terminal N ephemeral (refused when it has a display).
    // The default urlTemplates set serviceIndex=1 (for interactive terminals), so the
    // index is always passed.
    const templateVars = { serviceIndex };
    if (serviceIndex === 0) {
        return runRaw(terminalApi, command, options ?? {}, templateVars);
    }
    const sessionQuery = { terminal_id: String(serviceIndex) };
    // Remote cancellation: POST /api/v1/terminal/execute/{command_id}/abort
    // (`terminal.commands.cancel`) on the SAME terminal host the command runs on
    // (templateVars keeps the execution service index). It is sent without the
    // caller's signal — that signal is already aborted, and passing it would
    // cancel the cancellation.
    //
    // Race: the abort can fire before the start request has returned the
    // command id. The start request is therefore NOT tied to the signal (it is
    // short: wait:false); an abort that arrives first rejects the caller at
    // once and sends the remote abort as soon as the id is known.
    const extractCommandId = (response) => {
        const responseData = response?.data ?? response;
        return typeof responseData?.command_id === 'string'
            ? responseData.command_id
            : typeof responseData?.id === 'string'
                ? responseData.id
                : undefined;
    };
    let commandIdForAbort;
    let startPromise;
    let remoteAbortSent = false;
    const sendRemoteAbort = (id) => {
        if (remoteAbortSent)
            return;
        remoteAbortSent = true;
        try {
            // Typed on purpose: a rename of the generated `cancel` fails the typecheck.
            const typedTerminal = terminalApi;
            Promise.resolve(typedTerminal.commands.cancel(id, undefined, templateVars)).catch(() => { });
        }
        catch {
            // best-effort
        }
    };
    let abortCleanup;
    let rejectOnAbort;
    if (signal) {
        const onAbort = () => {
            if (commandIdForAbort) {
                sendRemoteAbort(commandIdForAbort);
            }
            else if (startPromise) {
                startPromise.then((response) => {
                    const id = extractCommandId(response);
                    if (id)
                        sendRemoteAbort(id);
                }, () => { });
            }
            rejectOnAbort?.(abortedRun(signal));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        abortCleanup = () => signal.removeEventListener('abort', onAbort);
    }
    try {
        // 1. Fire command (wait: false — we poll ourselves)
        const startTime = Date.now();
        const start = terminalApi.commands.run({
            command,
            timeout: timeout || defaultTimeout(serviceIndex),
            wait: false,
            cwd: cwd || undefined,
            env: env || undefined,
        }, {
            ...sessionQuery,
            shell: shellType || undefined,
            user: user || undefined,
        }, templateVars);
        startPromise = start;
        const started = start.catch((err) => { throw explainTerminalRefusal(err, serviceIndex); });
        const executeResponse = signal
            ? await Promise.race([
                started,
                new Promise((_, reject) => { rejectOnAbort = reject; }),
            ])
            : await started;
        rejectOnAbort = undefined;
        // Runtime guard: extract command_id from response
        const commandId = extractCommandId(executeResponse);
        if (!commandId) {
            throw new Error('terminal.commands.run did not return a command_id. Response: ' +
                JSON.stringify(executeResponse));
        }
        commandIdForAbort = commandId;
        // An abort that landed between the start response and here.
        if (signal?.aborted) {
            sendRemoteAbort(commandId);
            throw abortedRun(signal);
        }
        // 2. Adaptive polling loop
        // Grace period measured from AFTER executeCommand
        // returns, not from startTime which includes the HTTP request latency.
        const pollStartTime = Date.now();
        const GRACE_PERIOD_MS = 2000; // tolerate 404 for first 2 seconds of polling
        let currentInterval = pollInterval;
        /** How long no question got an answer, in a row. */
        let silentMs = 0;
        /** The whole wait, without the time the machine slept. */
        let waitedMs = 0;
        while (true) {
            await sleep(currentInterval, signal);
            const elapsed = Date.now() - startTime;
            const pollElapsed = Date.now() - pollStartTime;
            // Adaptive backoff
            if (elapsed > 10_000) {
                currentInterval = Math.min(1000, pollInterval * 4);
            }
            else if (elapsed > 2_000) {
                currentInterval = Math.min(500, pollInterval * 2);
            }
            let pollResponse;
            const askedAt = Date.now();
            try {
                // Typed on purpose: `get` gained a query option, which moved `templateVars` one argument right.
                const typedTerminal = terminalApi;
                pollResponse = await typedTerminal.commands.get(commandId, 
                // A limit of its own: a client with a long one, or none, would wait that long for one lost answer.
                { ...(signal ? { signal } : {}), timeoutMs: QUESTION_LIMIT_MS }, templateVars);
                refuseHollow(pollResponse);
            }
            catch (err) {
                if (signal?.aborted)
                    throw abortedRun(signal);
                // Status code checks only: a message substring could match by
                // accident.
                const is404 = err?.statusCode === 404 ||
                    err?.status === 404;
                if (is404 && pollElapsed < GRACE_PERIOD_MS) {
                    continue;
                }
                if (isNoAnswer(err)) {
                    // The question says nothing about the command, which runs on: ask again.
                    const lost = Math.min(Date.now() - askedAt, MAX_QUESTION_MS) + currentInterval;
                    silentMs += lost;
                    waitedMs += lost;
                    if (silentMs < MAX_SILENCE_MS)
                        continue;
                    throw withCommandId(givenUp(err, commandId, serviceIndex), commandId);
                }
                throw withCommandId(err, commandId);
            }
            silentMs = 0;
            const data = pollResponse?.data ?? pollResponse;
            // Runtime guards on response fields
            const status = typeof data?.status === 'string' ? data.status : '';
            const stdout = typeof data?.stdout === 'string' ? data.stdout : '';
            const stderr = typeof data?.stderr === 'string' ? data.stderr : '';
            const exitCode = typeof data?.exit_code === 'number' ? data.exit_code : null;
            const timedOut = data?.timed_out === true || status === 'timed_out';
            // Known in-progress statuses: keep polling, up to refuseEndless()'s limit.
            // An unknown status ends the loop; an answer with none was asked again above (refuseHollow).
            if (isUnderWay(status)) {
                waitedMs += Math.min(Date.now() - askedAt, MAX_QUESTION_MS) + currentInterval;
                refuseEndless(waitedMs, timeout, commandId, serviceIndex, 'terminal.run()');
                continue;
            }
            const result = {
                stdout,
                stderr,
                ...(data?.stdout_truncated === true ? { stdoutTruncated: true } : {}),
                ...(data?.stderr_truncated === true ? { stderrTruncated: true } : {}),
                exitCode,
                timedOut,
                duration: Date.now() - startTime,
                commandId,
            };
            refuseNeverRun(data, serviceIndex, 'terminal.run()', result);
            return refuseCut(result, stderr.trim());
        }
    }
    finally {
        abortCleanup?.();
    }
}
/**
 * Install `client.terminal.run` on this client's terminal namespace object. The object is
 * per instance (withComputer and withRealm build their own), so this runs for each client
 * from patchHoodyClientMetrics. Idempotent.
 */
export function installTerminalRun(client) {
    const terminal = client.terminal;
    if (!terminal || Object.prototype.hasOwnProperty.call(terminal, 'run'))
        return;
    Object.defineProperty(terminal, 'run', {
        value: (command, options) => execImpl.call(client, command, options),
        enumerable: false,
        configurable: true,
        writable: true,
    });
}
