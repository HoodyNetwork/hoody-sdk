import { type OpenPortOptions } from './pull-streams.js';
import type { ConnectedPhone, PhoneBackend, PhoneTrouble, PortShare, ShareEnd } from './types.js';
/**
 * The label of a shared USB device, by which it is told from any other port in the tunnel's lists: `USB android: Pixel 8`.
 * `kind`: small letters, digits and `-`. The tunnel cuts a label at 64 characters, so a long name loses its end.
 */
export declare function usbLabel(kind: string, name: string): string;
/** What usbLabel() put into a label, also of a kind that is not known here; undefined when it is no shared USB device's. */
export declare function sharedUsbDevice(label: string | undefined): {
    kind: string;
    name: string;
} | undefined;
export interface SharePhoneOptions extends Omit<OpenPortOptions, 'onStream' | 'signal' | 'label'> {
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
export type PhoneShareEnd = ShareEnd | {
    readonly why: 'phone';
    readonly trouble: PhoneTrouble;
};
export interface PhoneShare extends Omit<PortShare, 'ended'> {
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
export declare function sharePhone({ phone, onRequest, signal, label, ...options }: SharePhoneOptions): Promise<PhoneShare>;
