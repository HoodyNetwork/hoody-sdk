/**
 * SOCKS5 over a hoody-tunnel PULL bind.
 *
 * Binds a loopback port inside the computer and terminates SOCKS5 on every
 * connection that arrives there. Nothing listens on the local machine: the
 * tunnel WebSocket is the only transport, so there is no port to firewall and no
 * local listener to secure.
 *
 * Pair this with hoody-egress (`upstream = socks5h://127.0.0.1:<computerPort>`)
 * to get a public HTTPS proxy whose exit IP is this machine.
 */
import { TunnelSession } from './tunnel-session.js';
import { FrameType } from './tunnel-protocol-types.js';
import { withAsyncDispose } from './async-dispose.js';
import { refuseRetiredOptions } from '../generated/errors.js';
import { handleSocks5Stream, createServerState, } from './socks5-server.js';
/** Adapt one tunnel stream id to the transport seam the SOCKS5 machine expects. */
function makeStream(session, streamId, onDone) {
    let onData;
    let onEnd;
    let onReset;
    let detachClose;
    let done = false;
    /** Fires once, whichever side ends the stream, so the owner can forget it. */
    const finished = () => { if (!done) {
        done = true;
        onDone?.();
    } };
    // The stream belongs to the connection it opened on. Once the peer has reset it, or that
    // connection is gone, nothing more is sent for it: the kit has already closed it, and the
    // next connection numbers its own streams from 2 again, so a frame or a closed mark for this
    // ID would land on a different stream.
    const generationOf = () => session.getGeneration?.();
    const generation = generationOf();
    let peerEnded = false;
    const silent = () => peerEnded || generationOf() !== generation;
    const handler = (frame) => {
        switch (frame.header.frameType) {
            case FrameType.Data:
                // Returning the promise defers inbound WINDOW replenishment until the
                // sink has consumed the bytes, so credit tracks the real consumer.
                return onData?.(frame.payload);
            case FrameType.Eof:
                // A half-close: the peer is done SENDING, but the origin's response is
                // still on its way back through us. Tearing down here would drop the
                // handle from `live` and detach the session-close listener, so a
                // WebSocket drop mid-response could not collect the still-open
                // upstream socket. Cleanup belongs to our own end()/reset() or an
                // inbound RESET.
                onEnd?.();
                return;
            case FrameType.Reset:
                peerEnded = true;
                session.offStream(streamId, handler);
                detachClose?.();
                finished();
                onReset?.();
                return;
            default:
                return;
        }
    };
    session.onStream(streamId, handler);
    // An abrupt WebSocket drop produces no per-stream EOF, so without this the
    // upstream socket would linger until its own idle timeout.
    const withClose = session;
    if (typeof withClose.onClose === 'function') {
        detachClose = withClose.onClose(() => {
            peerEnded = true;
            onReset?.();
        });
    }
    // Use the session's lifecycle call, not a raw frame: it also closes this
    // stream's credit gate. A raw RESET would leave the gate allocated for the
    // life of the session, so every refused stream would leak one.
    const sendReset = (reason) => session.sendReset(streamId, reason);
    return {
        write: (bytes) => (silent()
            ? Promise.reject(new Error(`stream ${streamId} is closed`))
            : session.sendData(streamId, bytes)),
        endWrite() {
            // EOF only: the peer stops expecting data from us, but the stream stays
            // attached so its still-open direction keeps working. `end()` below is the
            // teardown; conflating the two would turn the origin's half-close into a
            // full close and drop whatever the client was still uploading.
            if (silent())
                return;
            try {
                session.sendEof(streamId);
            }
            catch { /* session already gone */ }
        },
        end() {
            try {
                if (!silent())
                    session.sendEof(streamId);
            }
            finally {
                session.offStream(streamId, handler);
                detachClose?.();
                finished();
            }
        },
        reset(reason) {
            try {
                if (!silent())
                    sendReset(reason);
            }
            catch { /* session already gone */ }
            finally {
                session.offStream(streamId, handler);
                detachClose?.();
                finished();
            }
        },
        onData(cb) { onData = cb; },
        onEnd(cb) { onEnd = cb; },
        onReset(cb) { onReset = cb; },
    };
}
/**
 * Connect, bind a loopback PULL port, and serve SOCKS5 on it.
 */
export async function startTunnelSocks5(opts) {
    // The `token` option is refused; the proxy credential is `kitAuth`.
    refuseRetiredOptions(opts, 'startTunnelSocks5', [['token', 'kitAuth']]);
    if (!opts.url)
        throw new Error('startTunnelSocks5: `url` is required');
    if (!opts.auth?.username || !opts.auth?.password) {
        // Refuse rather than default to anonymous: this port is reachable by every
        // process in the computer.
        throw new Error('startTunnelSocks5: `auth` with username and password is required');
    }
    // Validate BEFORE connecting. `handleSocks5Stream` throws on a bad
    // maxConcurrent, but by then makeStream() has already registered onStream and
    // onClose for that id, and the throw escapes the WebSocket message handler —
    // so the stream is never reset or deregistered and every open leaks a
    // listener. Fail at the call that can still report it to the caller.
    if (opts.maxConcurrent !== undefined
        && (!Number.isInteger(opts.maxConcurrent) || opts.maxConcurrent < 1)) {
        throw new Error(`startTunnelSocks5: maxConcurrent must be a positive integer, got ${String(opts.maxConcurrent)}`);
    }
    const session = new TunnelSession({
        url: opts.url,
        ...(opts.kitAuth ? { kitAuth: opts.kitAuth } : {}),
        ...(opts.resumeSessionId !== undefined && { resumeSessionId: opts.resumeSessionId }),
    });
    const state = createServerState();
    const live = new Map();
    // Installed before connect(): a resumed session's PULL bind is restored before HELLO_OK,
    // so the kit can send a waiting connection's STREAM_OPEN in the same read as HELLO_OK, and
    // both are handled before the code after `await connect()` runs. The router also covers
    // every socket the session opens, secondaries included.
    session.setInboundRouter((frame, ws) => {
        if (frame.header.frameType !== FrameType.StreamOpen) {
            session.dispatchFrame(frame, ws);
            return;
        }
        const streamId = frame.header.streamId;
        let payload;
        try {
            payload = JSON.parse(new TextDecoder().decode(frame.payload));
        }
        catch {
            // Peer-controlled JSON: a throw here would kill the message loop
            // for every other stream on this socket.
            session.sendReset(streamId, "malformed-stream-open");
            return;
        }
        if (payload.kind === 'tcp') {
            // `live` exists so close() can tear down conversations still in
            // progress. Each one removes itself when it ends, so memory follows
            // CONCURRENT connections, not the total served, which matters on a
            // long-running exit proxy.
            // An over-cap stream is refused synchronously inside
            // handleSocks5Stream, so its onDone runs BEFORE the set below.
            // Inserting unconditionally would file an already-dead handle
            // that nothing ever removes: the same unbounded growth, reached
            // from the refusal path.
            let doneEarly = false;
            const handle = handleSocks5Stream(makeStream(session, streamId, () => {
                doneEarly = true;
                live.delete(streamId);
            }), opts, state);
            if (!doneEarly)
                live.set(streamId, handle);
            return;
        }
        // Only TCP conversations belong on this session: the bind below is
        // `kind: 'tcp'`. Refuse anything else HERE rather than passing it to
        // the generic dispatcher: that pins the stream id in the session's
        // `streamWs` map, which is unpinned only on EOF or RESET, and a peer
        // farming stream ids sends neither. Admission control does not catch
        // it either, because no SOCKS stream is constructed and `state.active`
        // never moves, so `maxConcurrent` would be bypassed and the map would
        // grow for the life of the tunnel. Mirrors the malformed-JSON arm.
        session.sendReset(streamId, "unsupported-stream-kind");
    });
    try {
        await session.connect();
        const bind = await session.bind({
            kind: 'tcp',
            mode: 'pull',
            computerPort: opts.computerPort ?? 0,
            ...(opts.host !== undefined && { host: opts.host }),
        });
        let closingByCaller = false;
        // Remember that the session was lost. startLocalExit subscribes only
        // after several awaited calls, and a drop inside that window would otherwise
        // fire into an empty listener set and be forgotten, leaving a dead exit that
        // reports itself healthy.
        let sessionLost = false;
        const lostListeners = new Set();
        const announceLost = () => {
            for (const cb of lostListeners) {
                try {
                    cb();
                }
                catch { /* listener's problem */ }
            }
            lostListeners.clear();
        };
        session.onClose(() => {
            if (closingByCaller)
                return;
            sessionLost = true;
            announceLost();
        });
        const close = async () => {
            closingByCaller = true;
            for (const handle of live.values()) {
                try {
                    handle.close('tunnel closing');
                }
                catch { /* best effort */ }
            }
            live.clear();
            await session.close();
        };
        return withAsyncDispose({
            session,
            bind,
            computerPort: bind.computerPort,
            getActiveStreamCount: () => state.active,
            onSessionLost(cb) {
                if (sessionLost) {
                    queueMicrotask(() => { try {
                        cb();
                    }
                    catch { /* listener's problem */ } });
                    return () => { };
                }
                lostListeners.add(cb);
                return () => { lostListeners.delete(cb); };
            },
            close,
        }, close);
    }
    catch (err) {
        await session.close().catch(() => { });
        throw err;
    }
}
