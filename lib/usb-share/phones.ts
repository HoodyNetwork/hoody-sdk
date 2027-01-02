// lib/usb-share/phones.ts: what the USB service needs from a way to phones, the same in Node (the local adb) and in a page (WebUSB).

import type { PhoneShare, SharePhoneOptions } from './share-phone.js';
import type { PhoneTrouble, PhoneTroubleKind, TunnelTooOld } from './types.js';

/** A USB device on this machine that can be shared. */
export interface UsbDevice {
  /** Names it for `share()` as long as it stays connected. Not its serial number, and not made from it. */
  readonly id: string;
  /** What it is. Today only Android phones can be shared; other kinds can follow. */
  readonly kind: 'android';
  /** "Pixel 8". Two USB devices can have the same one. */
  readonly name: string;
  /**
   * `ready` can be shared. `not-allowed`: the question on the phone is not answered yet. `no-access`: this system does not
   * let programs at it. `offline`: connected, but it does not answer. A page cannot know the last three before it shares the
   * USB device: there it is always `ready`.
   */
  readonly state: 'ready' | 'not-allowed' | 'no-access' | 'offline';
}

export interface Phones {
  list(): Promise<UsbDevice[]>;
  /**
   * By id or name; without one: the only phone there is, or in a page the one its person chooses. `ready` settles when the
   * computer can take a phone. Nothing is asked on the phone before that; but a page opens the browser's choice first, while
   * the click still counts.
   */
  open(device?: string, options?: { ready?(): Promise<void>; signal?: AbortSignal | undefined }): Promise<SharePhoneOptions['phone']>;
  /** sharePhone() of this side, for a phone of open(). Rejects with a UsbError when the phone or an older tunnel is the reason. */
  share(options: SharePhoneOptions): Promise<PhoneShare>;
}

export type UsbErrorCode =
  /** There is no adb on this machine. */
  | 'no-adb'
  /** The local adb does not start or does not answer as it should. */
  | 'adb-failed'
  /** No USB device is there that can be shared, or not the one that was named, or it is gone. */
  | 'no-device'
  /** Several USB devices fit. */
  | 'which-device'
  | 'not-allowed'
  | 'no-access'
  | 'offline'
  /** In a page: this browser has no WebUSB, or does not let this page use it. */
  | 'no-usb'
  /** In a page: it was not opened over https or from localhost. */
  | 'not-secure'
  /** In a page: `share()` was not called from a click or a key press. */
  | 'no-click'
  /** In a page: the browser's choice was closed without choosing. */
  | 'nothing-chosen'
  /** In a page: another share of the same site is running. */
  | 'already-sharing'
  /** In a page: another program holds the USB device. */
  | 'busy'
  /** In a page: USB debugging is off on the phone. */
  | 'no-debugging'
  /** In a page: the USB device did something unexpected. */
  | 'device-failed'
  /** In a page: its tunnel cannot carry the client's login. */
  | 'wrong-login'
  /** The client is not made for one computer. */
  | 'no-computer'
  /** The tunnel of the computer is older than this: it opens no port for a USB device, and cannot tell whether one is shared. */
  | 'old-computer'
  /** No USB device is shared at this port. */
  | 'not-shared'
  /** The session that holds the port holds something else too. */
  | 'other-tunnels';

/** What `old-computer` says: to somebody who wants to share a USB device, and to somebody who looks for a shared one. */
export const OLD_COMPUTER = {
  share: 'This computer runs an older Hoody version that cannot use a shared USB device. Restart it to update, then try again.',
  find: 'No shared USB device found. This computer may still run an older Hoody version that cannot tell: restart it to update.',
};

/** Its message is a whole sentence for a person. */
export class UsbError extends Error {
  override readonly name = 'UsbError';
  constructor(readonly code: UsbErrorCode, message: string) {
    super(message);
  }
}

/**
 * The errors of connecting and sharing as UsbErrors. `classes` must come from where the work does: a built engine has classes
 * of its own, and `instanceof` with those of `types.ts` is false for its errors.
 */
export async function inWords<T>(
  work: Promise<T>,
  classes: { PhoneTrouble: typeof PhoneTrouble; TunnelTooOld: typeof TunnelTooOld },
  words: (kind: PhoneTroubleKind) => UsbError,
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof classes.TunnelTooOld) throw new UsbError('old-computer', OLD_COMPUTER.share);
    throw error instanceof classes.PhoneTrouble ? words(error.kind) : error;
  }
}
