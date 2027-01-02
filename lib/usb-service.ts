/**
 * `box.usb`: a USB device on this machine, shared with a computer. Today that is an Android phone, which is an ordinary adb
 * address on 127.0.0.1 there.
 *
 * `usb-share/share-phone.ts` opens the port in the computer and answers the adb programs there, and `Phones` reaches the
 * phone. In Node and Bun that is the local adb (`usb-share/adb-server.ts`), in a page WebUSB (`usb-share/web-usb.ts`). Each
 * entry point hands in its own, and this file imports neither.
 */
import type { HoodyClient } from './hoody-client.js';
import { isBrowserRuntime, kitAuthForNamespace } from './kit-ws-auth.js';
import type { ProxyAuth, ProxyAuthPolicy } from './proxy-auth.js';
import { OLD_COMPUTER, UsbError, type Phones, type UsbDevice } from './usb-share/phones.js';
import { sharedUsbDevice } from './usb-share/share-phone.js';
import type { ShareEnd } from './usb-share/types.js';

export { UsbError, type UsbDevice, type UsbErrorCode } from './usb-share/phones.js';

/** Where sharing looks for a free port in the computer. No sign of a USB device: other programs can have these ports too. */
const PORTS: readonly number[] = [5600, 5601, 5602, 5603, 5604, 5605, 5606, 5607];
const HOST = '127.0.0.1';

/**
 * Why a share ended. `device-gone`: unplugged, or the local adb stopped. `ended-here`: `stop()` of the share, or its `signal`.
 * `ended-there`: `usb.stop()`, or somebody closed its tunnel session. `lost`: the connection did not come back, within a minute at the most.
 */
export type UsbShareEnd = ShareEnd | { readonly why: 'device-gone' };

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
  stop(options: { port: number }): Promise<void>;
}

/** A computer's tunnel, as the service needs it. */
export interface UsbComputer {
  /** `wss://…/api/v1/tunnel/connect` and the login for it. */
  connection(): Promise<{ url: string; kitAuth?: ProxyAuth | ProxyAuthPolicy }>;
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

/** The tunnel's list, from a tunnel that keeps labels: an older one does not say which port is a USB device's. `tooOld`: what to say then. */
async function bindingsOf(computer: UsbComputer, tooOld: string): Promise<readonly TunnelBinding[]> {
  const { capabilities, bindings } = await computer.bindings();
  if (!capabilities?.includes('bind-label')) throw new UsbError('old-computer', tooOld);
  return bindings;
}

function sharesIn(bindings: readonly TunnelBinding[]): UsbShareInfo[] {
  return bindings.flatMap(({ port, mode, kind, bindAddr, label, sessionId, clientLost }) => {
    const device = sharedUsbDevice(label);
    if (device === undefined || mode !== 'pull' || kind !== 'tcp' || (bindAddr ?? HOST) !== HOST) return [];
    return [{ port, address: `${HOST}:${port}`, kind: device.kind, name: device.name, sessionId, ...(clientLost ? { lost: true as const } : {}) }];
  });
}

export function createUsbService(computer: UsbComputer, phones: Phones): UsbService {
  return {
    devices: { list: () => phones.list() },
    share: (options = {}) => share(computer, phones, options),
    async list() {
      return sharesIn(await bindingsOf(computer, OLD_COMPUTER.find))
        .sort((a, b) => Number(a.lost ?? false) - Number(b.lost ?? false) || a.port - b.port);
    },
    async stop({ port }) {
      const bindings = await bindingsOf(computer, OLD_COMPUTER.find);
      const shared = sharesIn(bindings).find((share) => share.port === port);
      if (!shared) throw new UsbError('not-shared', `No USB device is shared at port ${port} of this computer.`);
      if (bindings.filter(({ sessionId }) => sessionId === shared.sessionId).length > 1) {
        throw new UsbError('other-tunnels', `The session that holds port ${port} holds another tunnel too, so this is no shared USB device. Nothing was ended.`);
      }
      try {
        await computer.closeSession(shared.sessionId);
      } catch (error) {
        // It has ended meanwhile, which is what was asked for.
        if ((error as { status?: unknown } | undefined)?.status !== 404) throw error;
      }
    },
  };
}

async function share(computer: UsbComputer, phones: Phones, { device, signal }: UsbShareOptions): Promise<UsbShare> {
  // Says at once when the client has no computer, or no login for it. It asks nobody, so a click still counts after it.
  let connection = await computer.connection();
  const phone = await phones.open(device, {
    signal,
    async ready() {
      await bindingsOf(computer, OLD_COMPUTER.share);
      // Once more: the login can have been renewed meanwhile.
      connection = await computer.connection();
    },
  });
  const name = phone.identity.model;
  const shared = await phones.share({
    ...connection, phone, ports: PORTS, label: name, endSession: (id) => computer.closeSession(id), ...(signal ? { signal } : {}),
  });
  return {
    kind: 'android',
    name,
    address: `${shared.host}:${shared.port}`,
    port: shared.port,
    get state() { return shared.state; },
    onState: (listener) => shared.onState(listener),
    stop: () => shared.end(),
    ended: shared.ended.then((end) => (end.why === 'phone' ? { why: 'device-gone' } : end)),
  };
}

// ─── On a client ──────────────────────────────────────────────────────────────

declare module './hoody-client.js' {
  interface HoodyClient {
    /**
     * USB devices on this machine, shared with a computer. Android phones work, as an ordinary adb address there: in Node and
     * Bun over the local adb, in a page over WebUSB. All but `usb.devices.list()` need a computer-scoped client (`await hoody.withComputer(computer)`).
     */
    readonly usb: UsbService;
  }
}

function computerOf(client: HoodyClient): UsbComputer {
  const { tunnel } = client;
  // The bare path when the client has no computer to fill the host with.
  const url = (): string => (tunnel as unknown as { buildTemplateUrl(path: string, vars: object): string })
    .buildTemplateUrl('/api/v1/tunnel/connect', {});
  const check = (): void => {
    if (!/^https?:\/\//i.test(url())) {
      throw new UsbError('no-computer', 'usb needs a computer-scoped client: const box = await hoody.withComputer(computer), then box.usb.');
    }
  };
  return {
    async connection() {
      check();
      // Read for each use: onKitAuthExpired replaces the client's kitAuth in place.
      const { kitAuth } = client as unknown as { kitAuth?: ProxyAuth | ProxyAuthPolicy };
      // The tunnel would refuse it too, but only after the phone has asked its person.
      if (isBrowserRuntime() && kitAuthForNamespace(kitAuth, 'tunnel')?.type === 'computerClaim') {
        throw new UsbError('wrong-login', 'A page cannot share a USB device with a computerClaim login. Give the client a kitAuth of the type token or jwt.');
      }
      return { url: url().replace(/^http/i, 'ws'), ...(kitAuth ? { kitAuth } : {}) };
    },
    async bindings() {
      check();
      return (await tunnel.bindings.list()).data as TunnelBindings;
    },
    closeSession: (sessionId) => tunnel.sessions.close(sessionId),
  };
}

const USB_BY_CLIENT = new WeakMap<object, UsbService>();

/**
 * Define `usb` on the HoodyClient prototype, built once per client: a getter, because withComputer()/withRealm() promote
 * instances by prototype swap and no constructor runs for them.
 */
export function patchUsbPrototype(HoodyClientClass: { prototype: unknown }, phones: Phones): void {
  Object.defineProperty(HoodyClientClass.prototype, 'usb', {
    configurable: true,
    enumerable: false,
    get(this: HoodyClient): UsbService {
      let usb = USB_BY_CLIENT.get(this);
      if (usb === undefined) {
        usb = createUsbService(computerOf(this), phones);
        USB_BY_CLIENT.set(this, usb);
      }
      return usb;
    },
  });
}
