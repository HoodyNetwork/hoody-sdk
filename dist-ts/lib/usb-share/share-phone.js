// lib/usb-share/share-phone.ts: a phone that has allowed us, the device side of adb and a port in the computer, joined to one
// share with one end.
import { createAdbDevice } from './adb-device.js';
import { openPort } from './pull-streams.js';
/**
 * The label of a shared USB device, by which it is told from any other port in the tunnel's lists: `USB android: Pixel 8`.
 * `kind`: small letters, digits and `-`. The tunnel cuts a label at 64 characters, so a long name loses its end.
 */
export function usbLabel(kind, name) {
    return `USB ${kind}: ${name}`;
}
/** What usbLabel() put into a label, also of a kind that is not known here; undefined when it is no shared USB device's. */
export function sharedUsbDevice(label) {
    const [, kind, name] = /^USB ([a-z0-9-]+): (.*)$/s.exec(label ?? '') ?? [];
    return kind && name?.trim() ? { kind, name: name.trim() } : undefined;
}
/**
 * Rejects, with the phone let go and no port open, when the port cannot be opened, the phone goes meanwhile (then with its
 * PhoneTrouble), or `signal` aborts. With TunnelTooOld when the computer has to be restarted first.
 */
export async function sharePhone({ phone, onRequest, signal, label, ...options }) {
    const device = createAdbDevice({ backend: phone, ...(onRequest ? { onRequest } : {}) });
    const opening = new AbortController();
    let port;
    /** `why`: for an opening that is still under way. */
    const end = (why) => {
        void phone.release();
        opening.abort(why);
        port?.end();
    };
    const onAbort = () => { end(signal?.reason); };
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted)
        onAbort();
    let settleEnded;
    const ended = new Promise((resolve) => { settleEnded = resolve; });
    void phone.lost.then((trouble) => {
        // Before the port ends, which it then does because of us.
        settleEnded({ why: 'phone', trouble });
        end(trouble);
    });
    try {
        port = await openPort({
            ...options, label: usbLabel('android', label.trim() || 'Android phone'), signal: opening.signal,
            onStream: (stream) => { void device.serve(stream); },
        });
        // Aborted just after the port had opened: openPort() no longer listens then.
        opening.signal.throwIfAborted();
    }
    catch (error) {
        signal?.removeEventListener('abort', onAbort);
        end();
        throw error;
    }
    const open = port;
    void open.ended.then((why) => {
        signal?.removeEventListener('abort', onAbort);
        settleEnded(why);
        end();
    });
    return {
        host: open.host,
        port: open.port,
        sessionId: open.sessionId,
        get state() { return open.state; },
        onState: (listener) => open.onState(listener),
        end: () => { end(); },
        ended,
        // Asked a second time it only gives its answer again.
        phoneTold: ended.then(() => phone.release()),
    };
}
