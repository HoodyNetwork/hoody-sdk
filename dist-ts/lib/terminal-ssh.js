/**
 * Terminal SSH convenience methods — high-level wrappers for SSH terminal creation.
 *
 * Architecture:
 *   This module extends the generated terminal services with SSH-specific convenience methods:
 *
 *   - `terminal.sessions.createSsh(options)` — create an SSH terminal session (ephemeral by default)
 *   - `terminal.sessions.createLocal(options?)` — create a local terminal session (ephemeral by default)
 *   - `terminal.sessions.createDesktop(options)` — create a desktop terminal with X11 display
 *   - `terminal.commands.runSsh(options)` — run a command on a remote SSH server
 *
 *   All methods require a computer-scoped client (via `withComputer()`).
 *   They are attached to SessionsService.prototype / CommandsService.prototype via module
 *   augmentation and runtime prototype patching, following the same pattern as exec-scripts.ts.
 *   The owning client (for the computer URL templates) is read back from the service
 *   (lib/service-owner.ts).
 *
 *   Each method returns `terminal_url` built from the computer's URL templates.
 */
import { SessionsService } from '../generated/terminal/sessions.service.js';
import { CommandsService } from '../generated/terminal/commands.service.js';
import { ownerOf } from './service-owner.js';
import { terminalHostLabel, withWireTerminalId } from './terminal-host.js';
import { abortedRun, checkTimeout, defaultTimeout, isUnderWay, orAborted, QUESTION_LIMIT_MS, refuseNeverRun, saysNothing, untilEnded } from './terminal-run.js';
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function assertComputerScoped(client) {
    const t = client.urlTemplates?.['terminal'];
    if (!t) {
        throw new Error('SSH terminal methods require a computer-scoped client. Call withComputer() first.');
    }
    if (!t.projectId || !t.computerId || !t.server) {
        throw new Error('Computer-scoped client has incomplete terminal URL templates (missing projectId, computerId, or server).');
    }
}
function getTerminalBaseUrl(client, serviceIndex = 0) {
    const t = client.urlTemplates?.['terminal'];
    if (!t?.projectId || !t?.computerId || !t?.server) {
        throw new Error('SSH terminal methods require complete terminal URL templates');
    }
    const domain = typeof client.resolveComputersDomain === 'function'
        ? client.resolveComputersDomain()
        : 'computers.hoody.com';
    // terminalHostLabel: an index of 10000 or more (only an older kit's
    // ephemeral session) does not fit `terminal-<N>` in a DNS label; it gets
    // the proxy's short `t-<N>`.
    return `https://${terminalHostLabel(t.projectId, t.computerId, serviceIndex)}.${t.server}.${domain}`;
}
/**
 * Host index for a terminal request. The computers proxy injects
 * `terminal_id` from the SNI index and force-overwrites any client-sent
 * value, so an explicit terminal id only takes effect when it IS the index —
 * `terminal-7` *is* `terminal_id=7`. With no id the index is 0, the kit's
 * "no terminal id" sentinel these helpers pair with `ephemeral: true` to get
 * an auto-generated session (5001-7999).
 */
function terminalServiceIndex(explicit, terminalId) {
    if (explicit !== undefined)
        return explicit;
    const n = Number(terminalId);
    return terminalId !== undefined && Number.isInteger(n) && n > 0 ? n : 0;
}
/**
 * Connect URL for a session that was just created. The terminal id belongs in
 * the HOST (`…-terminal-<id>.…`), not the query: the computers proxy injects
 * `terminal_id` from the SNI index and force-overwrites whatever the client
 * sent, so an appended `?terminal_id=` never reached the kit — the URL
 * resolved to `terminal-<serviceIndex>` instead (index 0 = the kit's "no
 * terminal id" sentinel, which spawns a fresh ephemeral session rather than
 * attaching to the one just created). `serviceIndex` remains the fallback for
 * a non-numeric id. Ids of 10000 and up (made only by an older kit) use the
 * proxy's short `t-<id>` label, because `terminal-<id>` is then one character
 * too long for DNS (lib/terminal-host.ts).
 */
function buildTerminalUrl(client, terminalId, serviceIndex = 0) {
    const n = Number(terminalId);
    const index = Number.isInteger(n) && n > 0 ? n : serviceIndex;
    return getTerminalBaseUrl(client, index);
}
function encodeKey(key) {
    if (!key)
        return undefined;
    if (key.startsWith('-----') || key.includes('\n')) {
        return typeof Buffer !== 'undefined' ? Buffer.from(key).toString('base64') : btoa(key);
    }
    return key;
}
function getTerminalApi(client) {
    const terminalApi = client.terminal ?? client.api?.terminal;
    if (!terminalApi?.sessions) {
        throw new Error('Terminal sessions service not available');
    }
    return terminalApi;
}
// ---------------------------------------------------------------------------
// Implementations
// ---------------------------------------------------------------------------
async function createSshTerminalImpl(given) {
    assertComputerScoped(this);
    const options = withWireTerminalId(given, 'terminal.sessions.createSsh()');
    const api = getTerminalApi(this);
    const si = terminalServiceIndex(options.serviceIndex, options.terminal_id);
    const response = await api.sessions.create({
        ssh_host: options.host,
        ssh_user: options.user,
        ssh_port: options.port,
        ssh_password: options.password,
        ssh_key: encodeKey(options.key),
        socks5_host: options.socks5?.host,
        socks5_port: options.socks5?.port,
        socks5_user: options.socks5?.user,
        socks5_pass: options.socks5?.pass,
        terminal_id: options.terminal_id,
        ephemeral: options.terminal_id ? (options.ephemeral ?? false) : (options.ephemeral ?? true),
        shell: options.shell,
        cols: options.cols,
        rows: options.rows,
    }, { serviceIndex: si });
    const data = response?.data ?? response;
    const tid = String(data?.terminal_id ?? '');
    return {
        ...data,
        terminal_id: tid,
        terminal_url: tid ? buildTerminalUrl(this, tid, si) : '',
        status: String(data?.status ?? 'ok'),
    };
}
async function createLocalTerminalImpl(options) {
    assertComputerScoped(this);
    const api = getTerminalApi(this);
    const o = withWireTerminalId(options || {}, 'terminal.sessions.createLocal()');
    const si = terminalServiceIndex(o.serviceIndex, o.terminal_id);
    const response = await api.sessions.create({
        terminal_id: o.terminal_id,
        ephemeral: o.terminal_id ? (o.ephemeral ?? false) : (o.ephemeral ?? true),
        shell: o.shell,
        cwd: o.cwd,
        user: o.user,
        cols: o.cols,
        rows: o.rows,
    }, { serviceIndex: si });
    const data = response?.data ?? response;
    const tid = String(data?.terminal_id ?? '');
    return {
        ...data,
        terminal_id: tid,
        terminal_url: tid ? buildTerminalUrl(this, tid, si) : '',
        status: String(data?.status ?? 'ok'),
    };
}
async function createDesktopTerminalImpl(given) {
    assertComputerScoped(this);
    const options = withWireTerminalId(given, 'terminal.sessions.createDesktop()');
    // A desktop session needs its own display and dbus: it is never an ephemeral one.
    if (options.terminal_id === undefined) {
        throw new TypeError('terminal.sessions.createDesktop(): give the terminal as terminalId or terminal_id');
    }
    const api = getTerminalApi(this);
    const si = terminalServiceIndex(options.serviceIndex, options.terminal_id);
    const response = await api.sessions.create({
        terminal_id: options.terminal_id,
        desktop: true,
        desktop_env: options.desktop_env,
        display: options.display ?? options.terminal_id,
        shell: options.shell,
        cwd: options.cwd,
        user: options.user,
        cols: options.cols,
        rows: options.rows,
        wait_until_display: options.wait_until_display,
        wait_timeout: options.wait_timeout,
    }, { serviceIndex: si });
    const data = response?.data ?? response;
    const tid = String(data?.terminal_id ?? '');
    return {
        ...data,
        terminal_id: tid,
        terminal_url: tid ? buildTerminalUrl(this, tid, si) : '',
        status: String(data?.status ?? 'ok'),
    };
}
async function executeSshCommandImpl(given) {
    assertComputerScoped(this);
    const options = withWireTerminalId(given, 'terminal.commands.runSsh()');
    const api = getTerminalApi(this);
    const si = terminalServiceIndex(options.serviceIndex, options.terminal_id);
    if (!api.commands) {
        throw new Error('Terminal commands service not available');
    }
    const { signal } = options;
    if (signal?.aborted)
        throw abortedRun(signal, { outcome: 'not_sent', attempts: 0 });
    const wait = options.wait ?? true;
    const ephemeral = options.ephemeral ?? !options.terminal_id;
    checkTimeout(options.timeout, 'terminal.commands.runSsh()');
    // At the host that took it, because access can be given for that one alone: terminal-0 shows the
    // commands of ephemeral terminals.
    const hostOf = (answer) => si || (ephemeral ? 0 : Number(answer?.terminal_id) || 0);
    const stop = (answer) => {
        if (answer?.command_id)
            void api.commands.cancel(String(answer.command_id), undefined, { serviceIndex: hostOf(answer) }).catch(() => { });
    };
    const start = api.commands.run({
        command: options.command,
        // Without one the kit calls a command that prints nothing for 10 s completed, while it runs on.
        timeout: options.timeout || (ephemeral ? 600 : defaultTimeout(si)),
        wait,
        cwd: options.cwd,
        env: options.env,
    }, {
        ssh_host: options.host,
        ssh_user: options.user,
        ssh_port: options.port,
        ssh_password: options.password,
        ssh_key: encodeKey(options.key),
        terminal_id: options.terminal_id,
        ephemeral,
        socks5_host: options.socks5?.host,
        socks5_port: options.socks5?.port,
        socks5_user: options.socks5?.user,
        socks5_pass: options.socks5?.pass,
    }, { serviceIndex: si });
    // The start is not taken back by an abort: the command may run already, so it is stopped by its id.
    const response = await orAborted(start, signal).catch((err) => {
        if (signal?.aborted)
            start.then((late) => stop(late?.data ?? late), () => { });
        throw err;
    });
    let data = response?.data ?? response;
    const tid = String(data?.terminal_id ?? '');
    const commandId = String(data?.command_id ?? '');
    // The kit answers a command over SSH at once, whatever `wait` says: its end is asked for here.
    if (wait && !commandId && (!data?.status || isUnderWay(data.status))) {
        throw new Error(`terminal.commands.runSsh(): the command was started, but the answer names no command_id to ask for its end: ${JSON.stringify(data)}`);
    }
    if (wait && commandId && (isUnderWay(data?.status) || saysNothing(data))) {
        const at = hostOf(data);
        const { message: _queued, ...first } = data;
        const ask = () => api.commands.get(commandId, { timeoutMs: QUESTION_LIMIT_MS, signal }, { serviceIndex: at });
        try {
            data = { ...first, ...await untilEnded(ask, commandId, at, 'terminal.commands.runSsh()', options.timeout, signal) };
        }
        catch (err) {
            if (!signal?.aborted)
                throw err;
            stop(data);
            throw abortedRun(signal);
        }
    }
    const result = {
        ...data,
        terminal_id: tid,
        terminal_url: tid ? buildTerminalUrl(this, tid, si) : '',
        command_id: commandId,
        status: String(data?.status ?? 'ok'),
    };
    refuseNeverRun(data, Number(tid) || si, 'terminal.commands.runSsh()', result);
    return result;
}
// ---------------------------------------------------------------------------
// Prototype patching
// ---------------------------------------------------------------------------
const TERMINAL_SSH_PATCH_MARKER = Symbol.for('hoody.sdk.terminal.ssh.patch');
/**
 * Install `terminal.sessions.createSsh()`, `createLocal()` and `createDesktop()` and
 * `terminal.commands.runSsh()` on the generated terminal services. Runs once when this module
 * loads; calling it again does nothing.
 */
export function patchTerminalSshPrototype() {
    const sessions = SessionsService.prototype;
    if (sessions[TERMINAL_SSH_PATCH_MARKER])
        return;
    sessions['createSsh'] = function createSsh(options) {
        return createSshTerminalImpl.call(ownerOf(this, 'terminal.sessions.createSsh'), options);
    };
    sessions['createLocal'] = function createLocal(options) {
        return createLocalTerminalImpl.call(ownerOf(this, 'terminal.sessions.createLocal'), options);
    };
    sessions['createDesktop'] = function createDesktop(options) {
        return createDesktopTerminalImpl.call(ownerOf(this, 'terminal.sessions.createDesktop'), options);
    };
    CommandsService.prototype['runSsh'] = function runSsh(options) {
        return executeSshCommandImpl.call(ownerOf(this, 'terminal.commands.runSsh'), options);
    };
    sessions[TERMINAL_SSH_PATCH_MARKER] = true;
}
try {
    patchTerminalSshPrototype();
}
catch {
    // HoodyClient not yet initialized — will be patched later
}
