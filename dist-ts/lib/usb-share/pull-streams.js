// lib/usb-share/pull-streams.ts: opens a port in a computer through its tunnel and turns each connection a program there
// makes to it into a ComputerStream. For a browser and Node alike: nothing here, or in what it imports, is Node's own.
// Counts on a tunnel whose windows hold at least one full frame (64 KiB), as every one we start has: with less, a write waits.
import { TunnelSession, TunnelSessionError, abandonTunnelHandshake } from '../tunnel-session.js';
import { windowFrame } from '../tunnel-protocol-codec.js';
import { FrameType, MAX_PAYLOAD_SIZE, ResetCode } from '../tunnel-protocol-types.js';
import { StreamLost, TunnelTooOld } from './types.js';
const HOST = '127.0.0.1';
/** How long after a loss the same session is asked for. The tunnel keeps it for as long (its takeover grace). */
const RESUME_FOR_MS = 60_000;
/**
 * How long still, once the tunnel has answered with another session than ours. It gives ours back only after it has noticed
 * the loss itself: that is a matter of moments, or, when the network went away without a word, of minutes.
 */
const RESUME_WITHOUT_OURS_MS = 5_000;
/** One attempt gets this long: a network that is just back can leave a first one hanging. */
const ATTEMPT_MS = 10_000;
const FIRST_PAUSE_MS = 250;
const LONGEST_PAUSE_MS = 5_000;
class Stream {
    session;
    id;
    bindId;
    forget;
    readable;
    closed;
    settleClosed;
    /** Come in and not yet taken. Their credit is still out, so the tunnel's window bounds them. */
    waiting = [];
    wakeReader = () => { };
    readerLeft = false;
    inEnded = false;
    outEnded = false;
    closing = false;
    lost = null;
    lastWrite = Promise.resolve();
    constructor(session, id, bindId, forget) {
        this.session = session;
        this.id = id;
        this.bindId = bindId;
        this.forget = forget;
        this.readable = this.read();
        this.closed = new Promise((resolve) => { this.settleClosed = resolve; });
    }
    write(bytes) {
        if (this.closing)
            return Promise.reject(this.lost ?? new StreamLost('the connection was closed on this side'));
        const sent = this.lastWrite.then(() => this.send(bytes));
        this.lastWrite = sent.catch(() => { });
        return sent;
    }
    close() {
        if (this.closing)
            return;
        this.closing = true;
        void this.lastWrite.then(() => {
            if (this.lost)
                return;
            this.session.sendEof(this.id);
            this.outEnded = true;
            this.checkEnd();
        });
    }
    abort(reason) {
        this.cut(reason, true);
    }
    /** DATA from the program. */
    take(bytes) {
        // An empty frame takes no credit, and giving none back is an error in the protocol.
        if (bytes.length === 0)
            return;
        if (this.readerLeft)
            return this.giveCredit(bytes.length);
        const waiting = this.waiting;
        waiting.push(bytes);
        // Joined while they wait: a megabyte sent byte by byte would otherwise be a million objects. Only onto a chunk that is
        // not longer, so each byte is copied a few times at most.
        for (let last = waiting.length - 1; last > 0; last--) {
            const a = waiting[last - 1];
            const b = waiting[last];
            if (a.length > b.length || a.length + b.length > MAX_PAYLOAD_SIZE)
                break;
            const joined = new Uint8Array(a.length + b.length);
            joined.set(a);
            joined.set(b, a.length);
            waiting.splice(last - 1, 2, joined);
        }
        this.wakeReader();
    }
    /** The program has sent everything. */
    endIn() {
        this.inEnded = true;
        this.wakeReader();
        this.checkEnd();
    }
    /** `tell` the tunnel, unless it knows already. */
    cut(reason, tell) {
        if (this.lost)
            return;
        this.lost = new StreamLost(reason);
        this.closing = true;
        if (tell && !(this.inEnded && this.outEnded))
            this.session.sendReset(this.id, reason);
        this.dropWaiting();
        this.wakeReader();
        this.settleClosed();
        this.forget();
    }
    async send(bytes) {
        for (let at = 0; at < bytes.length && !this.lost; at += MAX_PAYLOAD_SIZE) {
            try {
                await this.session.sendData(this.id, bytes.subarray(at, at + MAX_PAYLOAD_SIZE));
            }
            catch {
                // Bytes are missing now: whatever the reason was, nothing may follow them.
                this.cut('the connection was lost while sending', true);
            }
        }
        if (this.lost)
            throw this.lost;
    }
    async *read() {
        try {
            for (;;) {
                if (this.lost)
                    throw this.lost;
                const chunk = this.waiting.shift();
                if (chunk) {
                    try {
                        yield chunk;
                    }
                    finally {
                        this.giveCredit(chunk.length);
                    }
                }
                else if (this.inEnded) {
                    return;
                }
                else {
                    await new Promise((resolve) => { this.wakeReader = resolve; });
                }
            }
        }
        finally {
            // Whatever still comes is taken unread, so that the program gets to its own end.
            this.readerLeft = true;
            this.dropWaiting();
            this.checkEnd();
        }
    }
    dropWaiting() {
        const bytes = this.waiting.reduce((sum, chunk) => sum + chunk.length, 0);
        this.waiting = [];
        if (bytes > 0)
            this.giveCredit(bytes);
    }
    /** Lets the program send as much again; for a cut stream only the session's part, which all streams share. */
    giveCredit(bytes) {
        if (!this.lost)
            this.session.sendFrame(windowFrame(this.id, bytes));
        this.session.sendFrame(windowFrame(0, bytes));
    }
    checkEnd() {
        if (!this.inEnded || !this.outEnded)
            return;
        this.settleClosed();
        // Until the reader is done the stream stays known, so that the end of the share still reaches it.
        if (this.readerLeft)
            this.forget();
    }
}
/** One WebSocket to the tunnel, with the streams on it. */
class Link {
    onOpen;
    session;
    streams = new Map();
    constructor(options, onOpen, resumeSessionId) {
        this.onOpen = onOpen;
        this.session = new TunnelSession({
            url: options.url,
            ...(options.openSocket ? { openSocket: options.openSocket } : {}),
            ...(options.kitAuth ? { kitAuth: options.kitAuth } : {}),
            ...(resumeSessionId !== undefined ? { resumeSessionId } : {}),
        });
        // Before connect(): on a resume the first connection can come in one message with HELLO_OK.
        this.session.setInboundRouter((frame, ws) => this.route(frame, ws));
    }
    /** For a connection that is gone or being ended: nobody is told. */
    cutAll(reason) {
        for (const stream of [...this.streams.values()])
            stream.cut(reason, false);
    }
    route(frame, ws) {
        const { frameType, streamId } = frame.header;
        if (frameType === FrameType.StreamOpen)
            return this.open(frame);
        const stream = this.streams.get(streamId);
        // DATA of a stream we do not know (any more) goes to the session, which gives its credit back.
        if (stream && frameType === FrameType.Data)
            return stream.take(frame.payload);
        this.session.dispatchFrame(frame, ws);
        if (frameType === FrameType.Eof)
            stream?.endIn();
        if (frameType === FrameType.Reset)
            stream?.cut('the connection was cut in the computer', false);
    }
    open(frame) {
        const id = frame.header.streamId;
        let open = null;
        try {
            open = JSON.parse(new TextDecoder().decode(frame.payload));
        }
        catch { /* refused below */ }
        if (open?.kind !== 'tcp' || typeof open.bindId !== 'number')
            return this.session.sendReset(id, 'not a connection to this port');
        const stream = new Stream(this.session, id, open.bindId, () => { this.streams.delete(id); });
        this.streams.set(id, stream);
        this.onOpen(stream);
    }
}
class Share {
    options;
    link;
    sessionId;
    port;
    bindId;
    host = HOST;
    state = 'sharing';
    ended;
    settleEnded;
    over = false;
    timer;
    /** While reconnecting: when to give up, and how long to wait before the next attempt. */
    until = 0;
    pause = 0;
    /** Since this loss the tunnel has answered, with another session than ours. */
    answered = false;
    listeners = new Set();
    constructor(options, link, sessionId, port, bindId) {
        this.options = options;
        this.link = link;
        this.sessionId = sessionId;
        this.port = port;
        this.bindId = bindId;
        this.ended = new Promise((resolve) => { this.settleEnded = resolve; });
        link.onOpen = (stream) => this.receive(stream);
        this.watch(link);
    }
    onState(listener) {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }
    end() {
        this.finish({ why: 'ended-here' });
    }
    receive(stream) {
        if (stream.bindId !== this.bindId)
            return stream.abort('not a connection to this port');
        try {
            this.options.onStream(stream);
        }
        catch {
            // Not up into the socket's handler: other streams' frames can be behind this one in the same message.
            stream.abort('the connection could not be served');
        }
    }
    finish(end) {
        if (this.over)
            return;
        this.over = true;
        clearTimeout(this.timer);
        this.listeners.clear();
        this.link.session.closeNow();
        this.link.cutAll('the share has ended');
        this.settleEnded(end);
        if (end.why === 'lost' || end.why === 'ended-here') {
            // Asked for in this turn: the page may be on its way out.
            (async () => this.options.endSession?.(this.sessionId))().catch(() => { });
        }
    }
    setState(state) {
        this.state = state;
        for (const listener of [...this.listeners]) {
            try {
                listener(state);
            }
            catch { /* a listener's own fault does not end the share */ }
        }
    }
    watch(link) {
        link.session.onClose((info) => {
            // While reconnecting, resume() hears of a failed attempt from connect().
            if (this.over || this.link !== link || this.state !== 'sharing')
                return;
            const end = endedBy(info);
            if (end)
                return this.finish(end);
            link.cutAll('the connection to the computer was lost');
            this.until = Date.now() + RESUME_FOR_MS;
            this.pause = FIRST_PAUSE_MS;
            this.answered = false;
            this.setState('reconnecting');
            if (!this.over)
                void this.resume();
        });
    }
    /** Asks for the same session until `this.until`. By the clock: the timers of a tab that slept come late. */
    async resume() {
        for (;;) {
            await this.wait(Math.min(this.pause, this.until - Date.now()));
            if (this.over)
                return;
            if (Date.now() >= this.until)
                return this.finish({ why: 'lost' });
            this.pause = Math.min(this.pause * 2, LONGEST_PAUSE_MS);
            let back = false;
            const link = new Link(this.options, (stream) => {
                back ||= this.takeBack(link);
                if (back)
                    this.receive(stream);
            }, this.sessionId);
            this.link = link;
            const connecting = link.session.connect();
            // After connect(), which drops the listeners it finds.
            this.watch(link);
            const outcome = await Promise.race([
                connecting.then(() => 'connected', (error) => ({ error })),
                this.wait(Math.min(ATTEMPT_MS, this.until - Date.now())).then(() => 'too slow'),
            ]);
            // `back`: taken back behind HELLO_OK already, and perhaps lost again since, which is another resume()'s matter.
            if (this.over || back)
                return;
            if (Date.now() >= this.until)
                return this.finish({ why: 'lost' });
            if (outcome === 'too slow') {
                // Not closeNow(): the tunnel may have the session on this socket by now, and would end it.
                void abandonTunnelHandshake(link.session);
                continue;
            }
            const info = link.session.getCloseInfo();
            const end = outcome !== 'connected' ? refusedBy(outcome.error) : info && endedBy(info);
            if (end)
                return this.finish(end);
            if (outcome === 'connected' && !info && this.takeBack(link))
                return;
            if (this.over)
                return;
        }
    }
    /** After HELLO_OK: is it our session, with our port? Only then the share goes on. */
    takeBack(link) {
        const hello = link.session.getHello();
        if (Date.now() >= this.until) {
            this.finish({ why: 'lost' });
            return false;
        }
        if (!hello?.resumed || hello.sessionId !== this.sessionId) {
            // A new session: ours is gone, or the tunnel has not noticed the loss yet.
            link.session.closeNow();
            if (!this.answered) {
                this.answered = true;
                this.until = Math.min(this.until, Date.now() + RESUME_WITHOUT_OURS_MS);
                // After a long outage the pauses have grown past the time that is left.
                this.pause = FIRST_PAUSE_MS;
            }
            return false;
        }
        const bind = hello.resumedBinds[0];
        if (hello.resumedBinds.length !== 1 || bind?.bindId !== this.bindId || bind.kind !== 'tcp' || bind.mode !== 'pull'
            || bind.computerPort !== this.port || bind.bindAddr !== HOST) {
            this.finish({ why: 'refused', message: 'the tunnel gave the session back without its port' });
            return false;
        }
        clearTimeout(this.timer);
        // From here on connections are only served, not checked against a time that is over. First: a listener may act at once.
        link.onOpen = (stream) => this.receive(stream);
        this.setState('sharing');
        return !this.over;
    }
    /** One at a time. A wait that is given up never settles. */
    wait(ms) {
        clearTimeout(this.timer);
        return new Promise((resolve) => { this.timer = setTimeout(resolve, ms); });
    }
}
/** What the tunnel's GOAWAY means for the share; null when the session can still be taken back. */
function goawayEnd(code, message) {
    switch (code) {
        case ResetCode.NoError:
            return { why: 'tunnel-restarted' };
        // No sign of life from us, or no way to get rid of its answers: a bad connection, for which it keeps the session.
        case ResetCode.IdleTimeout:
        case ResetCode.ResourceExhausted:
            return null;
        default:
            // The tunnel gives "closed by admin" the number of a protocol error. Only the words tell them apart.
            return message.endsWith('closed by admin') ? { why: 'ended-there' } : { why: 'refused', message };
    }
}
/** Why a session that was up has ended; null for a lost connection. */
function endedBy(info) {
    if (info.goawayCode !== undefined)
        return goawayEnd(info.goawayCode, info.reason);
    // A lost socket has a close code. Without one the client itself gave the session up, for what the tunnel had sent.
    return info.code === undefined && !info.deliberate ? { why: 'refused', message: info.reason } : null;
}
/** What a failed attempt to resume means; null to try again. */
function refusedBy(error) {
    if (!(error instanceof TunnelSessionError))
        return null;
    if (error.code === 'RESUME_EXPIRED')
        return { why: 'lost' };
    return error.goaway?.code !== undefined ? goawayEnd(error.goaway.code, error.goaway.message) : null;
}
/**
 * Opens the first free one of `ports` in the computer. Rejects, with nothing left open, when that is not possible; with
 * TunnelTooOld when the tunnel there is older than phone sharing.
 */
export async function openPort(options) {
    const { signal, ports } = options;
    signal?.throwIfAborted();
    // The tunnel can announce a connection before it has confirmed the port.
    const early = [];
    const link = new Link(options, (stream) => { early.push(stream); });
    const { session } = link;
    let onAbort = () => { };
    const aborted = new Promise((_, reject) => {
        onAbort = () => {
            session.closeNow();
            reject(signal?.reason);
        };
    });
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
        // Raced for a socket from outside that never comes; bind() ends with its session.
        const sessionId = await Promise.race([session.connect(), aborted]);
        // Not only for the label: older tunnels also answered such a port at the computer's public address. No greeting any more:
        // the session has ended behind it, and bind() says why.
        const hello = session.getHello();
        if (hello && !hello.capabilities?.includes('bind-label'))
            throw new TunnelTooOld();
        for (const port of ports) {
            let bind;
            try {
                bind = await session.bind({ kind: 'tcp', mode: 'pull', computerPort: port, host: HOST, label: options.label });
            }
            catch (error) {
                if (error instanceof Error && error.message.startsWith('BIND_ERR: PORT_IN_USE '))
                    continue;
                throw error;
            }
            const info = session.getCloseInfo();
            if (info)
                throw new Error(`the port could not be opened: ${info.reason}`);
            if (bind.computerPort !== port)
                throw new Error(`the tunnel opened port ${bind.computerPort} instead of ${port}`);
            signal?.removeEventListener('abort', onAbort);
            const share = new Share(options, link, sessionId, port, bind.bindId);
            for (const stream of early)
                share.receive(stream);
            return share;
        }
        throw new Error(`no free port in the computer: ${ports.join(', ')} are taken`);
    }
    catch (error) {
        session.closeNow();
        link.cutAll('the port was not opened');
        throw signal?.aborted ? signal.reason : error;
    }
    finally {
        signal?.removeEventListener('abort', onAbort);
    }
}
