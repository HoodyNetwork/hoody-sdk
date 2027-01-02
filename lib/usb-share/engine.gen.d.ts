// Written by scripts/usb-share/build-engine.ts from lib/usb-share/engine.ts, not by hand.

/** A phone the browser let the person choose. Only to be handed on. */
interface USBDevice {
    readonly productName?: string | null | undefined;
    readonly opened: boolean;
}
/** `navigator.usb` */
interface USB {
    getDevices(): Promise<USBDevice[]>;
    requestDevice(options: { filters: object[] }): Promise<USBDevice>;
}
/** The instance type of a global class, read from its `prototype`. */
type InstanceOf<Name extends string> = typeof globalThis extends Record<Name, {
    prototype: infer T;
}> ? T : unknown;
type DomCanvasElement = InstanceOf<'HTMLCanvasElement'>;
/**
 * JWT auth — pre-signed token, sent as `Bearer <token>` on Authorization or on a
 * custom header (the proxy's JWT rule reads a Bearer value from every header it
 * takes a token from). On a custom header, a token that already starts with
 * `Bearer ` is sent as given.
 */
interface ProxyAuthJwt {
    type: 'jwt';
    token: string;
    header?: string;
}
/** Password auth — Basic auth (Authorization: Basic base64(user:pass)) */
interface ProxyAuthPassword {
    type: 'password';
    username: string;
    password: string;
}
/**
 * Static token auth, sent as Authorization: Bearer, a custom header, or a
 * query parameter.
 *
 * Match the proxy rule's TokenAuth delivery (the proxy takes
 * a token by {param, header, cookie};
 * checked by the proxy's own token check): a rule with
 * `param` reads ONLY that query parameter, whose name the operator chose —
 * there is no fixed name.
 */
interface ProxyAuthToken {
    type: 'token';
    value: string;
    header?: string;
    /**
     * Query parameter the proxy rule reads (its TokenAuth `param`). When set,
     * the value is sent as `?<param>=<value>` on every kit request and on
     * WebSocket upgrade URLs (HttpClient.prepareUpgrade, tunnel, curl channel)
     * INSTEAD of a header — the only token form a browser WebSocket can carry.
     * The proxy strips the parameter before forwarding to the computer. The
     * HTTP clients record the name for each request
     * (`middlewareContext._credentialQueryParams`) and mask the parameter in
     * logged URLs, ApiError request context and bodies whatever it is called,
     * and they drop it when a request leaves the credential's origin. The
     * WebSocket helpers return the name as `credentialQueryParams`; pass it to
     * `redactUrl(url, names)` before such a URL reaches your own logs. Without
     * those names, `redactUrl` masks only secret-looking names (token, key,
     * auth, …).
     */
    param?: string;
}
/** Computer claim auth — sends both X-Hoody-Computer-Claim and X-Hoody-Token */
interface ProxyAuthComputerClaim {
    type: 'computerClaim';
    claim: string;
    token: string;
}
/** IP auth — no credentials, proxy checks client IP */
interface ProxyAuthIp {
    type: 'ip';
}
type ProxyAuth = ProxyAuthJwt | ProxyAuthPassword | ProxyAuthToken | ProxyAuthComputerClaim | ProxyAuthIp;
/** Known Kit program slugs (from kit-catalog). Extensible with string. */
type KitProgram = 'terminal' | 'browser' | 'code' | 'curl' | 'cron' | 'daemon' | 'display' | 'exec' | 'files' | 'notifications' | 'sqlite' | 'agent' | 'watch' | 'logs' | 'notes' | 'run' | 'pipe' | 'vm' | (string & {});
/** Per-service auth overrides. */
interface ProxyAuthPolicy {
    default?: ProxyAuth;
    services?: Partial<Record<KitProgram, ProxyAuth>>;
}
interface ConnectOptions {
    url: string;
    /**
     * Kit credential for the proxy's permission rule on the tunnel service,
     * carried on the WebSocket upgrade: headers in Node / Bun, `?token=` in a
     * browser (a computerClaim credential is Node-only). A policy selects
     * `services.tunnel`, then `default`. Never the account token.
     */
    kitAuth?: ProxyAuth | ProxyAuthPolicy;
    /**
     * Opens the WebSocket instead of this client, for `url` and with `subprotocol`: for a
     * caller with its own way to sockets. The login is then the caller's too, `kitAuth` is
     * not used. The socket may be open already when it is given.
     */
    openSocket?: (url: string, subprotocol: string) => WebSocket | Promise<WebSocket>;
    /** If set, ask the kit to resume this session (HELLO.resume.sessionId). */
    resumeSessionId?: string;
    /**
     * v2 multi-WebSocket. If >1, SDK negotiates `hoody-tunnel.v2` and opens
     * additional secondary WebSockets up to `connectionsGranted` from the
     * server. Defaults to 1 (v1 single-socket).
     */
    maxConnections?: number;
}
/** What stands in the way before anybody presses: `no-usb`, `not-secure`, or null. */
declare function phoneObstacle(env?: {
    usb?: USB | undefined;
    secure?: boolean | undefined;
}): PhoneTroubleKind | null;
/** Must be called from a click. Opens the browser's own choice, filtered to adb. */
declare function pickPhone(usb?: USB): Promise<USBDevice>;
/** Phones chosen before and still remembered by the browser. For forgetting them at the start, and for the SDK's list. */
declare function rememberedPhones(usb?: USB): Promise<USBDevice[]>;
/** Only while holding the lock for the address: it ends a share in every page of it. */
declare function forgetPhones(usb?: USB): Promise<void>;
/**
 * Only while holding the lock for the address, until the phone is let go. Rejects with a PhoneTrouble, or with the signal's
 * reason. Whatever the reason, the phone is let go then, and forgotten, but for `busy`: another page of ours may have it.
 * `onAsking` when the phone shows its question. Aborting `signal` lets go at once, also while the phone still asks; it stays
 * good for that as long as the phone is connected, and counts as release().
 */
declare function connectPhone(device: USBDevice, { signal, onAsking, keyName }: {
    signal: AbortSignal;
    onAsking?(): void;
    keyName?: string;
}): Promise<ConnectedPhone>;
/** Whether the phone asks its person at every share, or once for this browser, which then has to keep a key. */
declare const ASK_ON_THE_PHONE: 'every-time' | 'remember';
/** What stands before the button when anybody who knows the computer's address could use the phone: a warning with a box to tick, the warning alone, or no button. */
declare const COMPUTER_WITHOUT_ACCESS_RULES: 'warn-and-tick' | 'warn' | 'refuse';
interface OpenPortOptions {
    /** `wss://…-tunnel-1…/api/v1/tunnel/connect` */
    readonly url: string;
    /** Gives the socket (the Hub has its own way). Without it: the tunnel client's own, with `kitAuth`. */
    readonly openSocket?: NonNullable<ConnectOptions['openSocket']>;
    readonly kitAuth?: NonNullable<ConnectOptions['kitAuth']>;
    /** Tried in this order: 5600 to 5607. */
    readonly ports: readonly number[];
    /** Shown in the tunnel's lists. */
    readonly label: string;
    /** Called for each connection, for a quick program even just before openPort() settles. */
    readonly onStream: (stream: ComputerStream) => void;
    /**
     * The caller's way to `DELETE /api/v1/tunnel/sessions/{id}`. Called once when the share is lost or ended on this side, so
     * that the port does not stay taken. Also behind a goodbye on a connection that looks healthy: it can have died without a
     * sign. If the goodbye did arrive, the tunnel no longer knows the session (404). Nothing waits for it, and its failure
     * changes nothing.
     */
    readonly endSession?: (sessionId: string) => Promise<unknown>;
    /** Aborting it before the port is open leaves nothing open. */
    readonly signal?: AbortSignal;
}
/**
 * The label of a shared USB device, by which it is told from any other port in the tunnel's lists: `USB android: Pixel 8`.
 * `kind`: small letters, digits and `-`. The tunnel cuts a label at 64 characters, so a long name loses its end.
 */
declare function usbLabel(kind: string, name: string): string;
/** What usbLabel() put into a label, also of a kind that is not known here; undefined when it is no shared USB device's. */
declare function sharedUsbDevice(label: string | undefined): {
    kind: string;
    name: string;
} | undefined;
interface SharePhoneOptions extends Omit<OpenPortOptions, 'onStream' | 'signal' | 'label'> {
    /** The phone's name, for the tunnel's lists. usbLabel() makes the label of it, with the kind `android`. */
    readonly label: string;
    /** The screen is not needed here. The share takes the phone over: whatever happens, it is let go at the end. */
    readonly phone: PhoneBackend & Pick<ConnectedPhone, 'release' | 'lost'>;
    /** Aborting it ends the share, as end() does, also while the port is still being opened. */
    readonly signal?: AbortSignal;
    /** A program asked the phone for something: its kind only (`shell`, `sync`), for the line "last asked for". */
    onRequest?(kind: string): void;
}
/** Why it ended: as the port says, or the phone went by itself. */
type PhoneShareEnd = ShareEnd | {
    readonly why: 'phone';
    readonly trouble: PhoneTrouble;
};
interface PhoneShare extends Omit<PortShare, 'ended'> {
    /** Final, and at once: first the phone is let go, then the port, before this returns. */
    end(): void;
    /** Settles once, whoever ended it. Never rejects. */
    readonly ended: Promise<PhoneShareEnd>;
    /** Settles after `ended`, with what release() gave. False: what was running on the phone may still run. Never rejects. */
    readonly phoneTold: Promise<boolean>;
}
/**
 * Rejects, with the phone let go and no port open, when the port cannot be opened, the phone goes meanwhile (then with its
 * PhoneTrouble), or `signal` aborts. With TunnelTooOld when the computer has to be restarted first.
 */
declare function sharePhone({ phone, onRequest, signal, label, ...options }: SharePhoneOptions): Promise<PhoneShare>;
/** One connection a program in the computer has opened to the shared port. */
interface ComputerStream {
    /**
     * What the program sends, in order. A chunk counts as taken when the next one is asked for (or the loop is left): only
     * then does the tunnel let the program send as much again. Whoever reads must therefore take chunks as they come and never
     * wait with one in hand for more to arrive.
     * Ends when the program has sent everything (its own direction only: whoever is done answers with close()). Throws
     * StreamLost when the connection was cut. Can be read once, and must be: to its end, or until the loop is left. A chunk may
     * share its memory with others that still wait: copy what you keep, never hand the memory itself on.
     */
    readonly readable: AsyncIterable<Uint8Array>;
    /**
     * Sends bytes of any length, in the order of the calls. Settles when the tunnel has taken all of them, which is when the
     * program's side has room: waiting for it is the back-pressure. Rejects with StreamLost once the connection is gone.
     */
    write(bytes: Uint8Array): Promise<void>;
    /** Orderly end: what was written before still goes out. Calling it again does nothing. */
    close(): void;
    /** Cuts the connection at once; what waits is dropped. The program sees a reset. Does nothing on one that is gone. */
    abort(reason: string): void;
    /** Settles once, when both directions have ended or the connection was cut. Never rejects. */
    readonly closed: Promise<void>;
}
/** The connection is gone: cut by the program, by abort(), or with the whole share. */
declare class StreamLost extends Error {
    readonly name = "StreamLost";
}
/** What a phone says about itself, for the greeting. Never its serial number. */
interface PhoneIdentity {
    /** `ro.product.name` */
    readonly product: string;
    /** `ro.product.model`, "Pixel 8" */
    readonly model: string;
    /** `ro.product.device` */
    readonly device: string;
    /** The features the phone's own adb named. */
    readonly features: readonly string[];
}
/** One service running on the phone. The same rules as ComputerStream. */
interface PhoneSocket {
    readonly readable: AsyncIterable<Uint8Array>;
    /**
     * Settles when the next write may come. It does not say that the phone has read the bytes. They can be none. When it
     * rejects, `readable` ends too, once what the phone had said before is read.
     */
    write(bytes: Uint8Array): Promise<void>;
    /**
     * Orderly end. A write that still waits for the phone's answer 5 seconds later is dropped, so that nothing is held for a
     * stuck one. What USB has already begun to send cannot be taken back: that ends only with the phone or the whole share.
     */
    close(): void;
}
/** The phone, as the adb device side sees it: over WebUSB in a page, over the local adb server in the command line. */
interface PhoneBackend {
    readonly identity: PhoneIdentity;
    /** The longest service name this way to the phone can carry, in UTF-8 bytes. */
    readonly maxServiceBytes: number;
    /**
     * Opens a service on the phone (`shell:ls`). `service` has no zero byte at its end, and may have some inside.
     * Rejects when the phone refuses it. When `signal` aborts before it is open, the backend closes whatever still opens and
     * rejects.
     */
    open(service: string, signal: AbortSignal): Promise<PhoneSocket>;
}
/** Why a share ended. Only `lost` and `tunnel-restarted` were nobody's wish. */
type ShareEnd = 
/** end() on this side. */
{
    readonly why: 'ended-here';
}
/** Somebody ended it from the tunnel's list (Hub, command line, `DELETE /sessions/{id}`) while the connection stood. */
 | {
    readonly why: 'ended-there';
}
/** The tunnel in the computer stopped. */
 | {
    readonly why: 'tunnel-restarted';
}
/** The connection was lost and the same session did not come back in time, or was ended there meanwhile. */
 | {
    readonly why: 'lost';
}
/** The tunnel broke the agreement or refused for good. `message` is for a log, not for a person. */
 | {
    readonly why: 'refused';
    readonly message: string;
};
/**
 * The tunnel in the computer is older than phone sharing: its greeting does not name `bind-label`. No port was opened. It gets
 * the new one when the computer is restarted. Whoever shows it says so; the message is for a log.
 */
declare class TunnelTooOld extends Error {
    readonly name = "TunnelTooOld";
    constructor();
}
/** The port in the computer, held open by this side. */
interface PortShare {
    /** Always `127.0.0.1`. */
    readonly host: string;
    readonly port: number;
    /** The tunnel's session, for ending it from outside. */
    readonly sessionId: string;
    /** `sharing`, or `reconnecting` while the same session is being taken back. */
    readonly state: 'sharing' | 'reconnecting';
    onState(listener: (state: 'sharing' | 'reconnecting') => void): () => void;
    /** Final, and at once: every stream is cut before this returns, nothing is waited for, nothing comes back. */
    end(): void;
    /** Settles once, whoever ended it. Never rejects. */
    readonly ended: Promise<ShareEnd>;
}
/** What went wrong with the phone. Whoever shows it has a sentence for each; `detail` is for a log only. */
type PhoneTroubleKind = 
/** This browser has no WebUSB, or the page is not a secure one. */
'no-usb' | 'not-secure'
/** The browser's choice was closed without choosing. */
 | 'nothing-chosen'
/** Another program, or another tab, holds the phone. On Windows also: it has no driver a browser can use. */
 | 'busy'
/** The system does not let the browser at the phone (udev rule, driver). */
 | 'no-access'
/** Chosen, but USB debugging is off on it. */
 | 'no-debugging'
/** Refused on the phone, or the question was not answered in time. */
 | 'not-allowed'
/** Pulled out, or it answers no more. */
 | 'gone'
/** The phone does something we did not expect. */
 | 'failed';
declare class PhoneTrouble extends Error {
    readonly kind: PhoneTroubleKind;
    readonly name = "PhoneTrouble";
    constructor(kind: PhoneTroubleKind, detail?: string);
}
/** A phone that has allowed this page. */
interface ConnectedPhone extends PhoneBackend {
    /** Starts the picture. One at a time; the phone shows no sign of it. */
    openScreen(): Promise<PhoneScreen>;
    /**
     * The end. From this moment nothing new reaches the phone and nothing of it comes back; only a piece of data whose sending
     * had begun is finished, and no service is started any more. What still runs on it for us, shells and the picture's server,
     * is told to stop: a phone does not notice by itself that we are gone while the cable is in, and would stay awake. USB gets
     * 0.3 s for that, not more; then the device is closed and the browser's choice dropped, within one second more. The promise
     * settles after that; nobody has to wait for it.
     * False: something of ours may still run on the phone, until the cable is out. That is so when USB took nothing any more,
     * and after a trouble with the cable still in, whatever its kind, for then nobody could tell it. True: it was told, or
     * nothing ran on it for us, or the browser says that it is no longer connected. Never rejects. Calling it again does nothing
     * and gives the same answer.
     */
    release(): Promise<boolean>;
    /** Settles once, when the phone went by itself (`gone`, `failed`), not after release(). Never rejects. */
    readonly lost: Promise<PhoneTrouble>;
}
type PhoneKey = 'back' | 'home' | 'recents' | 'enter' | 'delete';
/** The picture of a phone, and the finger on it. It outlives the page's view: show() can move it to another canvas. */
interface PhoneScreen {
    /** In pixels of the picture. Changes when the phone is turned. */
    readonly size: {
        readonly width: number;
        readonly height: number;
    };
    onSize(listener: (size: {
        readonly width: number;
        readonly height: number;
    }) => void): () => void;
    /** Draws on `canvas` from the next whole picture on; null: no view is open, nothing is decoded. */
    show(canvas: DomCanvasElement | null): void;
    /** `x`, `y` from 0 to 1 of the picture. `id` tells fingers apart. */
    touch(phase: 'down' | 'move' | 'up' | 'cancel', id: number, x: number, y: number, pressure?: number): void;
    /** `dx`, `dy` in steps of a mouse wheel, with the signs of the browser's WheelEvent, at most 16 each way. */
    scroll(x: number, y: number, dx: number, dy: number): void;
    /**
     * True: text was cut. Back, Home and Recents wait for text that is still on its way, but not for more than 2 seconds: then the
     * key goes at once, and what had not reached the phone yet is dropped. That takes a very long text, or several short ones within
     * a moment ("да", Enter, "нет", Enter, and so on). Tell the person.
     */
    key(key: PhoneKey): boolean;
    /** Types it where the phone's cursor is. What is done after it, by finger or key, comes after it on the phone too. */
    text(text: string): void;
    close(): void;
    /** Settles once, when the picture ended by itself. The phone may still be shared. Never rejects. */
    readonly ended: Promise<PhoneTrouble>;
}
export { ASK_ON_THE_PHONE, COMPUTER_WITHOUT_ACCESS_RULES, ConnectedPhone, PhoneBackend, PhoneIdentity, PhoneKey, PhoneScreen, PhoneShare, PhoneShareEnd, PhoneSocket, PhoneTrouble, PhoneTroubleKind, PortShare, ShareEnd, SharePhoneOptions, StreamLost, TunnelTooOld, connectPhone, forgetPhones, phoneObstacle, pickPhone, rememberedPhones, sharePhone, sharedUsbDevice, usbLabel, type USB, type USBDevice };
