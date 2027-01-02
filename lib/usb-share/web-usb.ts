// lib/usb-share/web-usb.ts: the phones a browser page may use, over WebUSB. For the browser's entry point only.
//
// What speaks with the phone and with the tunnel is the built engine (engine.gen.js). It begins to run at the first share, and
// only after the browser's choice: that one has to open within the click, so it is made here.

import { inWords, UsbError, type Phones, type UsbDevice, type UsbErrorCode } from './phones.js';
import type { PhoneTroubleKind } from './types.js';

/**
 * The browser forgets a chosen phone for all pages of a site at once, also for one that is sharing it. So a page holds this
 * lock (navigator.locks) from before the choice until the browser has forgotten the phone: one share at a time for a site.
 * The Hub and Pipe's page hold the same one, so its name must not change here alone.
 */
export const USB_LOCK = 'hoody-usb-share';
/** A share that has just ended needs up to 1.3 s to let the phone go. A click counts for about 5 s, so there is time for this. */
const LOCK_MS = 2_000;
/** For the browser to forget a phone. */
const FORGET_MS = 1_000;
/** How adb shows itself on USB. */
const ADB = { classCode: 0xff, subclassCode: 0x42, protocolCode: 1 };

/** Of WebUSB only what is used here: TypeScript's own browser types do not have it. */
interface Chosen {
  readonly productName?: string | null;
  readonly opened: boolean;
  readonly configurations: ReadonlyArray<{
    readonly interfaces: ReadonlyArray<{
      readonly alternates: ReadonlyArray<{ readonly interfaceClass: number; readonly interfaceSubclass: number; readonly interfaceProtocol: number }>;
    }>;
  }>;
  /** Missing before Chromium 101. */
  forget?(): Promise<void>;
}
interface WebUsb {
  getDevices(): Promise<Chosen[]>;
  requestDevice(options: { filters: object[] }): Promise<Chosen>;
}

const engine = () => import('./engine.gen.js');
const usb = (): WebUsb | undefined => (globalThis.navigator as unknown as { usb?: WebUsb } | undefined)?.usb;
const nameOf = (error: unknown): unknown => (error as { name?: unknown } | undefined)?.name;

/** Every trouble of the engine, as the person in front of the page is told of it. */
const WORDS: Record<PhoneTroubleKind, readonly [UsbErrorCode, string]> = {
  'no-usb': ['no-usb', 'This browser can\'t share a USB device. Use Chrome or Edge, or run hoody usb share in a terminal.'],
  'not-secure': ['not-secure', 'This page can\'t share a USB device, because it is not secure. Open it over https or from localhost.'],
  'nothing-chosen': ['nothing-chosen', 'No USB device was chosen. Android phones work: if yours was not in the list, connect it by cable and switch on USB debugging in its developer options. Then try again.'],
  busy: ['busy', 'Another program holds the phone, or Windows has no driver for it. Close Android Studio and other programs that use the phone, or install its USB driver. Then try again.'],
  'no-access': ['no-access', 'This system does not let the browser use the phone. On Linux, install the package android-sdk-platform-tools-common, then plug the phone in again.'],
  'no-debugging': ['no-debugging', 'USB debugging is off on this phone. Switch it on in its developer options, then try again.'],
  'not-allowed': ['not-allowed', 'The phone did not allow it. Try again, and tap Allow on the phone.'],
  gone: ['no-device', 'The phone is gone: it was unplugged, or it does not answer any more. Plug it in again, then share it again.'],
  failed: ['device-failed', 'The phone did not answer as expected. Unplug it, plug it in again, then try again.'],
};
const words = (kind: PhoneTroubleKind): UsbError => new UsbError(...WORDS[kind]);
const notLet = (): UsbError => new UsbError('no-usb', 'The browser does not let this page use USB. A page inside another one needs allow="usb" on its frame.');
const noClick = (): UsbError => new UsbError('no-click', 'Call usb.share() from a click or a key press: only then does the browser show its list of USB devices.');

/** The phones of this page. */
export function webPhones(): Phones {
  /**
   * The browser gives the same object for a phone as long as the cable stays and somebody holds the object: it does not hold it
   * itself. So this is no WeakMap, or an id from list() could stop working with the phone still connected.
   */
  const ids = new Map<Chosen, string>();
  let count = 0;

  function idOf(phone: Chosen): string {
    let id = ids.get(phone);
    if (id === undefined) ids.set(phone, id = `usb-${++count}`);
    return id;
  }

  async function allowed(): Promise<Array<{ phone: Chosen; id: string; name: string }>> {
    const all = await there().getDevices().catch((error: unknown) => { throw nameOf(error) === 'SecurityError' ? notLet() : error; });
    // A page can use other USB devices too.
    return all.filter(isPhone).map((phone) => ({ phone, id: idOf(phone), name: phone.productName?.trim() || 'Android phone' }));
  }

  async function find(device: string): Promise<Chosen> {
    const all = await allowed();
    const wanted = device.trim().toLowerCase();
    const byId = all.filter(({ id }) => id === wanted);
    const fits = byId.length > 0 ? byId : all.filter(({ name }) => name.toLowerCase() === wanted);
    if (fits.length === 0) throw new UsbError('no-device', 'This page may not use that USB device any more, or it is not connected. Call usb.share() without device, so that it can be chosen again.');
    if (fits.length > 1) throw new UsbError('which-device', `Several USB devices have this name. Give the id of one: ${fits.map(({ id }) => id).join(', ')}.`);
    return fits[0]!.phone;
  }

  return {
    async list() {
      return (await allowed()).map(({ id, name }): UsbDevice => ({ id, kind: 'android', name, state: 'ready' }));
    },

    async open(device, { ready, signal } = {}) {
      there();
      // The engine reaches the phone through a frame of the page. A worker may list phones and has none.
      if (typeof document === 'undefined') throw new UsbError('no-usb', 'Call usb.share() from the page itself, not from a worker.');
      signal?.throwIfAborted();
      if (device === undefined && (navigator as Partial<Navigator>).userActivation?.isActive === false) throw noClick();
      const unlock = await lock(signal);
      const choosing = device === undefined ? choose() : find(device);
      let phone: Chosen;
      try {
        phone = await unlessAborted(choosing, signal);
      } catch (error) {
        // Nobody but its person can close the browser's choice. What is still chosen there is forgotten, and locked until then.
        void choosing.then(forget).then(unlock, unlock);
        throw error;
      }
      try {
        // The computer can take half a minute to answer, or longer: the next click must not find the lock still held.
        await unlessAborted(Promise.resolve(ready?.()), signal);
        const parts = await engine();
        const connected = await inWords(parts.connectPhone(phone, { signal: signal ?? new AbortController().signal }), parts, words);
        return {
          identity: connected.identity,
          maxServiceBytes: connected.maxServiceBytes,
          lost: connected.lost,
          open: (service, stop) => connected.open(service, stop),
          // It has made the browser forget the phone when it settles.
          release: () => connected.release().finally(unlock),
        };
      } catch (error) {
        // Not when another program has it: that can be a page of this site with WebUSB code of its own, which does not know the
        // lock, and it would lose its phone.
        if (error instanceof UsbError && error.code === 'busy') unlock();
        else void forget(phone).then(unlock);
        throw error;
      }
    },

    async share(options) {
      const parts = await engine();
      return inWords(parts.sharePhone(options), parts, words);
    },
  };
}

/** WebUSB, or what stands in the way. */
function there(): WebUsb {
  // First, because on a page that is not secure the browser hides that it has WebUSB.
  if (globalThis.isSecureContext === false) throw words('not-secure');
  const found = usb();
  // A browser without locks (Chrome before 69) is refused: another tab could end a share there without knowing it.
  if (!found || !(navigator as Partial<Navigator>).locks) throw words('no-usb');
  return found;
}

const isPhone = ({ configurations }: Chosen): boolean => configurations.some(({ interfaces }) => interfaces.some(({ alternates }) => alternates.some(
  (one) => one.interfaceClass === ADB.classCode && one.interfaceSubclass === ADB.subclassCode && one.interfaceProtocol === ADB.protocolCode,
)));

/** The browser's own choice. */
async function choose(): Promise<Chosen> {
  try {
    return await there().requestDevice({ filters: [ADB] });
  } catch (error) {
    // Chromium says SecurityError for a page that may not use USB, and for one without a click.
    if (nameOf(error) === 'SecurityError') throw (navigator as Partial<Navigator>).userActivation?.isActive ? notLet() : noClick();
    throw words(nameOf(error) === 'NotFoundError' ? 'nothing-chosen' : 'failed');
  }
}

/** Gives the function that gives it back. */
function lock(signal: AbortSignal | undefined): Promise<() => void> {
  return new Promise((resolve, reject) => {
    const giveUp = new AbortController();
    const stop = (): void => { giveUp.abort(); };
    const timer = setTimeout(stop, LOCK_MS);
    const waited = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    };
    signal?.addEventListener('abort', stop, { once: true });
    navigator.locks.request(USB_LOCK, { signal: giveUp.signal }, () => {
      waited();
      return new Promise<void>((unlock) => { resolve(unlock); });
    }).catch((error: unknown) => {
      waited();
      if (signal?.aborted) return reject(signal.reason);
      reject(nameOf(error) === 'AbortError'
        ? new UsbError('already-sharing', 'This page or another tab of this site already shares a USB device. End that share first.')
        // A page without an origin of its own, as in a sandboxed frame: it gets no lock and no USB.
        : notLet());
    });
  });
}

/** Never rejects, and does not wait for a browser that does not answer. */
async function forget(phone: Chosen): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    (async () => phone.forget?.())().catch(() => {}),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, FORGET_MS); }),
  ]);
  clearTimeout(timer);
}

function unlessAborted<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = (): void => { reject(signal!.reason); };
    if (signal?.aborted) stop();
    signal?.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => { signal?.removeEventListener('abort', stop); });
  });
}
