import type { ProxyAuth, ProxyAuthPolicy } from './proxy-auth.js';
import { type Phones, type UsbDevice } from './usb-share/phones.js';
import type { ShareEnd } from './usb-share/types.js';
export { UsbError, type UsbDevice, type UsbErrorCode } from './usb-share/phones.js';
/**
 * Why a share ended. `device-gone`: unplugged, or the local adb stopped. `ended-here`: `stop()` of the share, or its `signal`.
 * `ended-there`: `usb.stop()`, or somebody closed its tunnel session. `lost`: the connection did not come back, within a minute at the most.
 */
export type UsbShareEnd = ShareEnd | {
    readonly why: 'device-gone';
};
/** One USB device that this program shares with the computer. */
export interface UsbShare {
    /** What it is. Today only Android phones can be shared; other kinds can follow. */
    readonly kind: 'android';
    /** The name of the USB device, "Pixel 8". */
    readonly name: string;
    /** Where it is in the computer: `127.0.0.1:5600`. For a phone that is the address for `adb connect`. */
    readonly address: string;
    readonly port: number;
    /** `reconnecting` while a lost connection is being taken up again. */
    readonly state: 'sharing' | 'reconnecting';
    onState(listener: (state: 'sharing' | 'reconnecting') => void): () => void;
    /** Lets go of the USB device and frees the port, at once. */
    stop(): void;
    /** Settles once, whoever ended it. Never rejects. */
    readonly ended: Promise<UsbShareEnd>;
}
export interface UsbShareOptions {
    /**
     * `id` or `name` from `usb.devices.list()`. Without it: the only one that is connected, or in a page always the browser's
     * own choice.
     */
    device?: string;
    /** Good for the whole life of the share: aborting it ends the share as `stop()` does. Before the USB device is shared, `share()` rejects and leaves nothing open. */
    signal?: AbortSignal;
}
/** One USB device that is shared with the computer, whoever shares it. */
export interface UsbShareInfo {
    port: number;
    address: string;
    /** What it is: `android`, or any other kind that a newer program has shared. `stop()` works on all of them. */
    kind: 'android' | (string & {});
    name: string;
    sessionId: string;
    /** Nobody answers behind it just now. It can come back by itself, and `stop()` works on it too. */
    lost?: true;
}
/** `share()`, `list()` and `stop()` reject with the UsbError `old-computer` when the computer has to be restarted to know shared USB devices. */
export interface UsbService {
    devices: {
        /**
         * The USB devices on this machine that can be shared: Android phones. In a page: those it may use already, and mostly that
         * is none, because the browser forgets a USB device at the end of every share.
         */
        list(): Promise<UsbDevice[]>;
    };
    /**
     * Shares one USB device until `stop()`. Android phones work. Every program in the computer can then see the phone's screen,
     * type, install apps and read files on it, and so can everybody who gets into the computer: without access rules that is
     * whoever knows its address.
     *
     * In a page it needs WebUSB, which Chrome and Edge have, and a page opened over https or from localhost. Call it straight
     * from a click or a key press: the browser shows its list of USB devices first. Then the phone asks its person to allow it,
     * every time, and waits for a minute. A site shares one USB device at a time, over all its tabs.
     */
    share(options?: UsbShareOptions): Promise<UsbShare>;
    /** The USB devices shared with this computer, from this machine or another one, of every kind; the lost ones last. */
    list(): Promise<UsbShareInfo[]>;
    /** Ends the share at this port of the computer. Refused when its session holds another tunnel too. */
    stop(options: {
        port: number;
    }): Promise<void>;
}
/** A computer's tunnel, as the service needs it. */
export interface UsbComputer {
    /** `wss://…/api/v1/tunnel/connect` and the login for it. */
    connection(): Promise<{
        url: string;
        kitAuth?: ProxyAuth | ProxyAuthPolicy;
    }>;
    /** `GET /api/v1/tunnel/bindings`: also those of a session whose connection is lost just now. */
    bindings(): Promise<TunnelBindings>;
    /** `DELETE /api/v1/tunnel/sessions/{id}`. A session that is not there (404) is an error with that `status`. */
    closeSession(sessionId: string): Promise<unknown>;
}
export interface TunnelBindings {
    /** Missing at an older tunnel. */
    readonly capabilities?: readonly string[];
    readonly bindings: readonly TunnelBinding[];
}
interface TunnelBinding {
    readonly port: number;
    readonly mode: string;
    readonly kind: string;
    readonly sessionId: string;
    readonly bindAddr?: string;
    readonly label?: string;
    readonly clientLost?: boolean;
}
export declare function createUsbService(computer: UsbComputer, phones: Phones): UsbService;
declare module './hoody-client.js' {
    interface HoodyClient {
        /**
         * USB devices on this machine, shared with a computer. Android phones work, as an ordinary adb address there: in Node and
         * Bun over the local adb, in a page over WebUSB. All but `usb.devices.list()` need a computer-scoped client (`await hoody.withComputer(computer)`).
         */
        readonly usb: UsbService;
    }
}
/**
 * Define `usb` on the HoodyClient prototype, built once per client: a getter, because withComputer()/withRealm() promote
 * instances by prototype swap and no constructor runs for them.
 */
export declare function patchUsbPrototype(HoodyClientClass: {
    prototype: unknown;
}, phones: Phones): void;
