// lib/usb-share/types.ts: how the parts of sharing a phone with a computer meet.
//
//   a program in the computer (adb) <-> tunnel <-> ComputerStream <-> adb device side <-> PhoneBackend <-> the phone
//
// Nothing here is a browser's or Node's own type: the Hub, Pipe's page and the command line build from the same files.

import type { DomCanvasElement } from '../dom-types.js';

/** One connection a program in the computer has opened to the shared port. */
export interface ComputerStream {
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
export class StreamLost extends Error {
  override readonly name = 'StreamLost';
}

/** What a phone says about itself, for the greeting. Never its serial number. */
export interface PhoneIdentity {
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
export interface PhoneSocket {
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
export interface PhoneBackend {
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
export type ShareEnd =
  /** end() on this side. */
  | { readonly why: 'ended-here' }
  /** Somebody ended it from the tunnel's list (Hub, command line, `DELETE /sessions/{id}`) while the connection stood. */
  | { readonly why: 'ended-there' }
  /** The tunnel in the computer stopped. */
  | { readonly why: 'tunnel-restarted' }
  /** The connection was lost and the same session did not come back in time, or was ended there meanwhile. */
  | { readonly why: 'lost' }
  /** The tunnel broke the agreement or refused for good. `message` is for a log, not for a person. */
  | { readonly why: 'refused'; readonly message: string };

/**
 * The tunnel in the computer is older than phone sharing: its greeting does not name `bind-label`. No port was opened. It gets
 * the new one when the computer is restarted. Whoever shows it says so; the message is for a log.
 */
export class TunnelTooOld extends Error {
  override readonly name = 'TunnelTooOld';
  constructor() {
    super('the tunnel in the computer does not know bind-label');
  }
}

/** The port in the computer, held open by this side. */
export interface PortShare {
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
export type PhoneTroubleKind =
  /** This browser has no WebUSB, or the page is not a secure one. */
  | 'no-usb'
  | 'not-secure'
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

export class PhoneTrouble extends Error {
  override readonly name = 'PhoneTrouble';
  constructor(readonly kind: PhoneTroubleKind, detail = '') {
    super(detail ? `${kind}: ${detail}` : kind);
  }
}

/** A phone that has allowed this page. */
export interface ConnectedPhone extends PhoneBackend {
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

export type PhoneKey = 'back' | 'home' | 'recents' | 'enter' | 'delete';

/** The picture of a phone, and the finger on it. It outlives the page's view: show() can move it to another canvas. */
export interface PhoneScreen {
  /** In pixels of the picture. Changes when the phone is turned. */
  readonly size: { readonly width: number; readonly height: number };
  onSize(listener: (size: { readonly width: number; readonly height: number }) => void): () => void;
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
