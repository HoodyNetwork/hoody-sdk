// lib/usb-share/phone.ts: an Android phone on USB, in a browser page: picked, allowed by the person holding it, and its
// services opened for the device side of adb. Its picture: phone-screen.ts. Only ever loaded by a dynamic import.
//
// Tango (@yume-chan/adb) speaks adb with the phone. Four things it does not do are done around it:
//   - It does not look at how a USB transfer ended. Usb does, and ends everything at the first that is not whole.
//   - After the end much of it would wait for ever, or fail where nobody listens. Usb.until() tells whoever waits at once,
//     and Tango itself never hears from the phone again.
//   - It loses the last bytes of a service that a slow reader has not taken when the phone closes it, and it fails at a second
//     greeting. holdClosesDropGreetings().
//
// forget() reaches every page of the same address: it ends a share that runs in another one. So a page holds a lock for its
// address (navigator.locks) while it shares a phone or forgets phones.
//
// From its first picture until it is let go the phone stays awake, also while no picture is open: STAY_AWAKE. No setting of the
// phone is changed for it. The price: an app that hangs, or has no window yet, for more than 5 s may get Android's "isn't
// responding", because an event waits for it.

import {
  Adb, AdbCommand, AdbDaemonTransport, AdbPublicKeyAuthenticator, AdbSignatureAuthenticator,
  type AdbAuthenticator, type AdbCredentialStore, type AdbDaemonConnection, type AdbPacketData, type AdbSocket,
} from '@yume-chan/adb';
import { AdbDaemonWebUsbDevice, AdbDefaultInterfaceFilter, findUsbInterface } from '@yume-chan/adb-daemon-webusb';
import { startScreen } from './phone-screen.js';
import { ASK_ON_THE_PHONE } from './policy.js';
import { PhoneTrouble, StreamLost, type ConnectedPhone, type PhoneIdentity, type PhoneScreen, type PhoneSocket, type PhoneTroubleKind } from './types.js';

/** For the first answer. A phone that has something to ask its person says so at once. */
const GREETING_MS = 10_000;
/** For the person to press Allow. A refusal looks the same from here: the phone tells nobody of it. */
const ASKING_MS = 60_000;
const SCREEN_MS = 20_000;
/** For a write that the phone does not take, once its service is to be closed. */
const LAST_WRITE_MS = 5_000;
/** For telling the phone to stop what still runs on it for us. */
const GOODBYE_MS = 300;
/** For the browser to close the phone and to forget it, after the goodbye. */
const DROP_MS = 1_000;
/** The phone is silent for so long before it is greeted. */
const SILENCE_MS = 100;
/** What we tell the phone at the greeting (it is fixed in Tango), so no packet of it may be longer. */
const MAX_PACKET = 1024 * 1024;
const HEADER = 24;

/**
 * Run on the phone: a trackball that moves by nothing. Android takes it for its person's activity, and no app for a touch. It
 * does not wake a dark phone. Every 6 seconds: a phone goes dark after 15 s or more, some after 10. When the service is closed
 * or the cable is out, adbd closes the terminal, and that ends the loop. After a crash of the page the phone notices nothing of
 * that: so the loop asks each time, with a `+`, and ends when no line has come back after 20 seconds.
 */
const STAY_AWAKE = 'while :; do input roll 0 0 >/dev/null 2>&1; echo +; read -t 20 a || break; sleep 6; done';
const PLUS = 0x2b;
const NEWLINE = 0x0a;

/** What stands in the way before anybody presses: `no-usb`, `not-secure`, or null. */
export function phoneObstacle(
  env: { usb?: USB | undefined; secure?: boolean | undefined } = { usb: globalThis.navigator?.usb, secure: globalThis.isSecureContext },
): PhoneTroubleKind | null {
  // First, because on a page that is not secure the browser hides that it has WebUSB.
  if (env.secure === false) return 'not-secure';
  return env.usb ? null : 'no-usb';
}

/** Must be called from a click. Opens the browser's own choice, filtered to adb. */
export async function pickPhone(usb = globalThis.navigator?.usb): Promise<USBDevice> {
  const obstacle = phoneObstacle({ usb, secure: globalThis.isSecureContext });
  if (obstacle) throw new PhoneTrouble(obstacle);
  try {
    return await usb.requestDevice({ filters: [AdbDefaultInterfaceFilter] });
  } catch (error) {
    // Chromium: "No device selected." The same name in the specification (requestDevice, step 9).
    throw new PhoneTrouble(nameOf(error) === 'NotFoundError' ? 'nothing-chosen' : 'failed', String(error));
  }
}

/** Phones chosen before and still remembered by the browser. For forgetting them at the start, and for the SDK's list. */
export async function rememberedPhones(usb = globalThis.navigator?.usb): Promise<USBDevice[]> {
  return usb ? usb.getDevices() : [];
}

/** Only while holding the lock for the address: it ends a share in every page of it. */
export async function forgetPhones(usb = globalThis.navigator?.usb): Promise<void> {
  await Promise.all((await rememberedPhones(usb)).map(forget));
}

/**
 * Only while holding the lock for the address, until the phone is let go. Rejects with a PhoneTrouble, or with the signal's
 * reason. Whatever the reason, the phone is let go then, and forgotten, but for `busy`: another page of ours may have it.
 * `onAsking` when the phone shows its question. Aborting `signal` lets go at once, also while the phone still asks; it stays
 * good for that as long as the phone is connected, and counts as release().
 */
export async function connectPhone(
  device: USBDevice,
  { signal, onAsking, keyName = 'hoody' }: { signal: AbortSignal; onAsking?(): void; keyName?: string },
): Promise<ConnectedPhone> {
  const usb = new Usb(device);
  const onAbort = (): void => { void usb.end(signal.reason); };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = (ms: number, kind: PhoneTroubleKind): void => {
    clearTimeout(timer);
    timer = setTimeout(() => { usb.fail(new PhoneTrouble(kind, 'no answer in time')); }, ms);
  };
  signal.addEventListener('abort', onAbort, { once: true });
  void usb.over.then(() => signal.removeEventListener('abort', onAbort));
  if (signal.aborted) onAbort();
  try {
    if (usb.ended) throw usb.ended;
    const place = findUsbInterface(await usb.until(usb.find()), AdbDefaultInterfaceFilter);
    if (!place) throw new PhoneTrouble('no-debugging', 'it has no adb interface');
    // Tango listens for `disconnect` there. Not needed: a transfer is always under way, and it fails with the phone.
    const nobody = { addEventListener() {}, removeEventListener() {} } as unknown as USB;
    const connection = await usb.until(new AdbDaemonWebUsbDevice(usb.asDevice, place, nobody).connect());
    const asking: AdbAuthenticator = async function* (store, next) {
      for await (const answer of AdbPublicKeyAuthenticator(store, next)) {
        if (usb.ended) return;
        limit(ASKING_MS, 'not-allowed');
        onAsking?.();
        yield answer;
      }
      // Asked for a key once more: the phone did not want this one.
      usb.fail(new PhoneTrouble('not-allowed', 'the phone did not take the key'));
    };
    limit(GREETING_MS, 'gone');
    const transport = await usb.until(AdbDaemonTransport.authenticate({
      serial: '',
      connection: holdClosesDropGreetings(connection),
      credentialStore: keyStore(keyName),
      authenticators: [AdbSignatureAuthenticator, asking],
      // Otherwise the phone may send 32 MiB of each service ahead of its reader.
      initialDelayedAckBytes: 0,
    }));
    if (transport.banner.state !== ('device' as string)) throw new PhoneTrouble('failed', `it greets as "${transport.banner.state}"`);
    return new Phone(usb, transport);
  } catch (error) {
    usb.fail(error instanceof PhoneTrouble ? error : new PhoneTrouble('failed', String(error)));
    throw usb.ended;
  } finally {
    clearTimeout(timer);
  }
}

/** Where the key comes from: the only place that depends on ASK_ON_THE_PHONE. */
function keyStore(name: string): AdbCredentialStore {
  if (ASK_ON_THE_PHONE !== 'every-time') throw new PhoneTrouble('failed', 'keeping the key is not built');
  return {
    iterateKeys: () => [],
    // Used once, and held by nobody afterwards.
    async generateKey() {
      const pair = await crypto.subtle.generateKey(
        { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-1' }, true, ['sign', 'verify'],
      );
      return { buffer: new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)), name };
    },
  };
}

/** Of any object: an error that comes from the frame is no Error of this page. */
const nameOf = (error: unknown): string => String((error as { name?: unknown } | null | undefined)?.name ?? '');
const quietly = async (step: () => unknown): Promise<void> => { try { await step(); } catch { /* it is over anyway */ } };
/** Missing before Chromium 101. */
const forget = (device: USBDevice): Promise<void> => quietly(() => (device as Partial<USBDevice>).forget?.());

/**
 * What an OPEN carries after the end instead of the name of its service. The phone finds no service without a name, starts
 * nothing and says so, and whoever waits for its answer gets one. `summed`: a phone older than Android 9 compares a sum of
 * the bytes, which it already has. Its names end with a zero: that one goes to the front, where the name then ends.
 */
function nameless(name: Uint8Array, summed: boolean): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(name.length);
  if (summed) {
    bytes[0] = name.at(-1)!;
    bytes.set(name.subarray(0, -1), 1);
  }
  return bytes;
}

/** The calls of a USBDevice that Tango makes, each answer looked at; and the end of all of it. */
class Usb {
  /** Why it is over, for everybody but Tango: it still says goodbye. */
  ended: Error | undefined;
  /** What is open on the phone for us, or being opened, until the phone has closed it. */
  readonly running = new Set<Promise<AdbSocket>>();
  /** Closes what is open on the phone. Settles when that is out. */
  goodbye: (() => Promise<void>) | undefined;
  /** Over for Tango too. */
  private closed = false;
  private cutGoodbye = (): void => {};
  /** The browser says that the phone is not connected any more. */
  private gone = false;
  private frame: HTMLIFrameElement | undefined;
  /** The phone as the frame has it: see find(). */
  private device!: USBDevice;
  /** Settles at any end; `lost` only when the phone went by itself. */
  readonly over: Promise<void>;
  readonly lost: Promise<PhoneTrouble>;
  private settleOver!: () => void;
  private settleLost!: (trouble: PhoneTrouble) => void;
  private readonly waiting = new Set<(error: Error) => void>();
  private letGo: Promise<boolean> | undefined;
  /** An opening or claiming under way. The browser refuses to close a device meanwhile. */
  private changing: Promise<void> | undefined;
  private greeted = false;
  private heard = true;
  /** Length of the payload that comes next; 0: a header comes. */
  private payload = 0;
  /** The same for the packet that goes out, and whether it is left out. */
  private payloadOut = 0;
  private leftOut = false;
  /** It is an OPEN; and one with a sum of its bytes. */
  private openOut = false;
  private summedOut = false;

  constructor(private readonly chosen: USBDevice) {
    this.over = new Promise((resolve) => { this.settleOver = resolve; });
    this.lost = new Promise((resolve) => { this.settleLost = resolve; });
  }

  /**
   * The chosen phone once more, from an empty frame of this page. Chromium keeps one object for a phone as long as the page
   * and the cable stay, gives it out again at the next choice, and after a forget() it is dead ("The device was
   * disconnected."). A new frame has none yet. When it is taken away, the browser lets go of whatever still hangs in it.
   */
  async find(): Promise<USBDevice> {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    this.frame = frame;
    document.documentElement.append(frame);
    const all = await this.answer(async () => frame.contentWindow!.navigator.usb.getDevices(), 'failed');
    // The one place where the serial number is read. It goes nowhere.
    const { vendorId, productId, serialNumber } = this.chosen;
    const same = all.filter((one) => one.vendorId === vendorId && one.productId === productId && one.serialNumber === serialNumber);
    if (same.length === 0) throw new PhoneTrouble('gone', 'the browser does not have it any more');
    if (same.length > 1) throw new PhoneTrouble('failed', 'two phones look the same');
    this.device = same[0]!;
    return this.device;
  }

  /** For whoever waits for the phone through Tango: rejects as soon as it is over, or `signal` aborts. */
  until<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
    return new Promise((resolve, reject) => {
      const stop = signal?.aborted ? signal.reason as Error : this.ended;
      const onAbort = (): void => { leave(signal!.reason as Error); };
      const done = (): void => {
        this.waiting.delete(leave);
        signal?.removeEventListener('abort', onAbort);
      };
      const leave = (error: Error): void => { done(); reject(error); };
      work.then((value) => { done(); resolve(value); }, leave);
      if (stop) return reject(stop);
      this.waiting.add(leave);
      signal?.addEventListener('abort', onAbort);
    });
  }

  fail(trouble: PhoneTrouble): void {
    if (this.ended) return this.cutGoodbye();
    this.settleLost(trouble);
    this.goodbye = undefined;
    void this.end(trouble);
  }

  /**
   * Over for all who wait before it returns, and the phone let go too, unless there is a goodbye to say first. The promise:
   * the browser has done its part. False: something may still run on the phone for us.
   */
  end(why: Error): Promise<boolean> {
    if (this.letGo) return this.letGo;
    this.ended = why;
    const idle = this.running.size === 0;
    const told = this.goodbye ? this.dropAfter(this.goodbye) : this.drop().then(() => false);
    this.letGo = told.then((yes) => yes || idle || this.gone);
    for (const leave of [...this.waiting]) leave(why);
    this.settleOver();
    return this.letGo;
  }

  private async dropAfter(goodbye: () => Promise<void>): Promise<boolean> {
    const cut = new Promise<boolean>((resolve) => { this.cutGoodbye = () => { resolve(false); }; });
    const timer = setTimeout(this.cutGoodbye, GOODBYE_MS);
    const told = await Promise.race([goodbye().then(() => true, () => false), cut]);
    clearTimeout(timer);
    await this.drop();
    return told;
  }

  /** Not named close(): Tango would call it, and finds none, which it takes for a device that is gone. */
  private async drop(): Promise<void> {
    this.closed = true;
    const close = (): Promise<void> => quietly(() => (this.device as USBDevice | undefined)?.close());
    const steps = [this.changing ? this.changing.then(close) : close()];
    // Does not wait for the closing: in Chromium it closes the device by itself, also in the middle of a change.
    // Not when the phone is busy: another page of this address may be sharing it, and would lose it.
    if (!(this.ended instanceof PhoneTrouble && this.ended.kind === 'busy')) steps.push(forget(this.chosen));
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.all(steps), new Promise((resolve) => { timer = setTimeout(resolve, DROP_MS); })]);
    clearTimeout(timer);
    this.frame?.remove();
  }

  // From here on: what Tango sees.

  get asDevice(): USBDevice { return this as unknown as USBDevice; }
  get opened(): boolean { return this.device.opened; }
  get configuration(): USBConfiguration | null { return this.device.configuration; }
  // Tango makes up a name from these where it finds no serial number, and it finds none.
  get vendorId(): number { return this.device.vendorId; }
  get productId(): number { return this.device.productId; }

  // The names of the errors are Chromium's (blink/renderer/modules/webusb/usb_device.cc).
  open(): Promise<void> {
    // "Access denied.": the only one it has for open(). On Linux the file of the device may not be opened: no udev rule.
    return this.change(() => this.device.open(), 'SecurityError', 'no-access');
  }
  selectConfiguration(value: number): Promise<void> {
    return this.change(() => this.device.selectConfiguration(value));
  }
  claimInterface(number: number): Promise<void> {
    // "Unable to claim interface.": somebody else has it. On Windows the same when the phone has no WinUSB driver.
    return this.change(() => this.device.claimInterface(number), 'NetworkError', 'busy');
  }
  selectAlternateInterface(number: number, alternate: number): Promise<void> {
    return this.change(() => this.device.selectAlternateInterface(number, alternate));
  }

  async transferIn(endpoint: number, length: number): Promise<USBInTransferResult> {
    for (;;) {
      const result = await this.answer(() => this.device.transferIn(endpoint, length), 'gone');
      const wrong = result.status === 'ok' ? this.greeted && this.fault(result.data) : `a transfer ended with "${result.status}"`;
      if (wrong) this.fail(new PhoneTrouble('failed', wrong));
      else if (this.greeted) return result;
      this.heard = true;
    }
  }

  async transferOut(endpoint: number, data: Uint8Array<ArrayBuffer>): Promise<USBOutTransferResult> {
    if (this.payloadOut > 0) {
      this.payloadOut = 0;
      if (this.openOut && this.ended) data = nameless(data, this.summedOut);
    } else if (data.byteLength === HEADER) {
      const header = new DataView(data.buffer, data.byteOffset);
      const command = header.getUint32(0, true);
      this.payloadOut = header.getUint32(12, true);
      this.openOut = command === AdbCommand.Open as number;
      this.summedOut = header.getUint32(16, true) !== 0;
      // After the end a packet that has begun is finished, and none begins but the closes, and an OPEN without a name.
      this.leftOut = this.ended !== undefined && !this.openOut && command !== AdbCommand.Close as number;
    }
    if (this.leftOut) return { status: 'ok', bytesWritten: data.byteLength } as USBOutTransferResult;
    // Left over in the phone from an earlier connection: answers nobody has read, or an Allow that came after the end.
    // Tango would take that one for the answer to its own greeting.
    while (this.heard && !this.greeted) {
      this.heard = false;
      await this.answer(() => new Promise<void>((resolve) => { setTimeout(resolve, SILENCE_MS); }), 'failed');
    }
    this.greeted = true;
    const result = await this.answer(() => this.device.transferOut(endpoint, data), 'gone');
    if (result.status !== 'ok' || result.bytesWritten !== data.byteLength) {
      this.fail(new PhoneTrouble('failed', `a transfer of ${data.byteLength} bytes ended with "${result.status}" after ${result.bytesWritten}`));
    }
    return this.answer(async () => result, 'failed');
  }

  /** adb sends each packet as a header of 24 bytes and its payload, if it has one, in a transfer of its own. */
  private fault(data: DataView | undefined): string | undefined {
    const length = data?.byteLength ?? 0;
    const awaited = this.payload;
    this.payload = 0;
    if (awaited > 0) return length === awaited ? undefined : `${length} bytes came of ${awaited}`;
    // An empty transfer can stand between two packets. Tango skips it.
    if (length === 0) return undefined;
    if (length !== HEADER || data!.getUint32(20, true) !== ~data!.getUint32(0, true) >>> 0) return 'no packet begins where one must';
    this.payload = data!.getUint32(12, true);
    return this.payload > MAX_PACKET ? 'a packet over our size' : undefined;
  }

  private change(step: () => Promise<void>, name?: string, kind: PhoneTroubleKind = 'failed'): Promise<void> {
    return this.answer(() => {
      const work = step();
      const changing = quietly(() => work).then(() => { if (this.changing === changing) this.changing = undefined; });
      this.changing = changing;
      return work;
    }, (error) => (error === name ? kind : error === 'NotFoundError' ? 'gone' : 'failed'));
  }

  /** The browser's answer; none, for ever, once it is over: Tango stops where it is and is dropped with everything it holds. */
  private answer<T>(step: () => Promise<T>, kind: PhoneTroubleKind | ((name: string) => PhoneTroubleKind)): Promise<T> {
    return new Promise((resolve) => {
      if (this.closed) return;
      step().then(
        (value) => { if (!this.closed) resolve(value); },
        (error) => {
          // What our own closing and forgetting makes of the calls under way says nothing.
          if (this.closed) return;
          const name = nameOf(error);
          if (name === 'NotFoundError') this.gone = true;
          this.fail(new PhoneTrouble(typeof kind === 'string' ? kind : kind(name), String(error)));
        },
      );
    });
  }
}

/**
 * The phone closes a service right behind its last bytes, while Tango throws away what still waits for the reader when it
 * hears of the close. So it hears of it only after it has said OKAY to the bytes, which is when they are safe with it.
 *
 * And a phone older than Android 11 can greet twice: an Allow for an earlier question connects us, the question for this
 * connection stays on its screen, and its Allow is the second. Nothing has changed for us then. A new question is another
 * matter: the phone has dropped us before it asks, and Tango ends everything.
 */
function holdClosesDropGreetings({ readable, writable }: AdbDaemonConnection): AdbDaemonConnection {
  const reader = readable.getReader();
  const writer = writable.getWriter();
  const unanswered = new Set<number>();
  const held = new Map<number, AdbPacketData>();
  let greeted = false;
  let toTango!: ReadableStreamDefaultController<AdbPacketData>;
  return {
    readable: new ReadableStream<AdbPacketData>({
      start(controller) { toTango = controller; },
      async pull() {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return toTango.close();
          if (value.command === AdbCommand.Connect) {
            if (greeted) continue;
            greeted = true;
          }
          if (value.command === AdbCommand.Write) unanswered.add(value.arg1);
          if (value.command !== AdbCommand.Close || !unanswered.has(value.arg1)) return toTango.enqueue(value);
          held.set(value.arg1, value);
        }
      },
    }, { highWaterMark: 0 }),
    writable: new WritableStream<Parameters<typeof writer.write>[0]>({
      write(packet) {
        const { command, arg0 } = packet!.value;
        if (command === AdbCommand.Okay) {
          unanswered.delete(arg0);
          const close = held.get(arg0);
          // At the goodbye Tango may have stopped listening.
          if (held.delete(arg0)) void quietly(() => { toTango.enqueue(close!); });
        }
        return writer.write(packet);
      },
      // Settles when everything is out.
      close: () => writer.close(),
    }),
  } as AdbDaemonConnection;
}

class Phone implements ConnectedPhone {
  readonly identity: PhoneIdentity;
  /** A phone older than Android 9 gets a zero byte behind the name. */
  readonly maxServiceBytes: number;
  readonly lost: Promise<PhoneTrouble>;
  readonly adb: Adb;
  private hasScreen = false;
  private staysAwake = false;

  constructor(readonly usb: Usb, transport: AdbDaemonTransport) {
    const { product = '', model = '', device = '', features } = transport.banner;
    this.identity = { product, model, device, features };
    this.maxServiceBytes = transport.maxPayloadSize - 1;
    this.lost = usb.lost;
    this.adb = new Adb(transport);
    // At the goodbye Tango stops listening before everything is out: no failure then.
    const broken = (error?: unknown): void => { if (!usb.ended) usb.fail(new PhoneTrouble('failed', `adb: ${String(error)}`)); };
    transport.disconnected.then(broken, broken);
    usb.goodbye = async () => {
      // One by one first: Tango's own close() stops listening, and would miss a service that opens only now.
      await Promise.all([...usb.running].map((opening) => quietly(async () => (await opening).close())));
      await this.adb.close();
    };
  }

  connect(service: string): Promise<AdbSocket> {
    const opening = this.adb.createSocket(service);
    const done = (): void => { this.usb.running.delete(opening); };
    this.usb.running.add(opening);
    opening.then((socket) => socket.closed).then(done, done);
    return opening;
  }

  async open(service: string, signal: AbortSignal): Promise<PhoneSocket> {
    signal.throwIfAborted();
    if (this.usb.ended) throw new StreamLost(this.usb.ended.message);
    const opening = this.connect(service);
    try {
      return new Service(this.usb, await this.usb.until(opening, signal));
    } catch (error) {
      void quietly(async () => (await opening).close());
      throw error;
    }
  }

  async openScreen(): Promise<PhoneScreen> {
    if (this.hasScreen) throw new PhoneTrouble('failed', 'it already sends its picture');
    this.hasScreen = true;
    // Once for all pictures, and again when it has ended. Without it there is a picture all the same.
    if (!this.staysAwake) void this.keepAwake();
    const limit = new AbortController();
    const timer = setTimeout(() => { limit.abort(new PhoneTrouble('failed', 'no picture in time')); }, SCREEN_MS);
    const onEnd = (): void => { this.hasScreen = false; };
    try {
      return await startScreen(this, limit.signal, onEnd);
    } catch (error) {
      onEnd();
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Answers the loop until it ends. By USB alone: in a tab that nobody looks at, a timer may run only once a minute. */
  private async keepAwake(): Promise<void> {
    this.staysAwake = true;
    await quietly(async () => {
      const loop = new Service(this.usb, await this.connect(`exec:${STAY_AWAKE}`));
      for await (const said of loop.readable) {
        // Only for a `+`: a terminal that gave our own lines back would else ask without end.
        const asked = said.filter((byte) => byte === PLUS).length;
        if (asked > 0) await loop.write(new Uint8Array(asked).fill(NEWLINE));
      }
    });
    this.staysAwake = false;
  }

  release(): Promise<boolean> {
    return this.usb.end(new StreamLost('the phone was let go'));
  }
}

/**
 * One service, over Tango's socket. Of a service whose reader does not read, Tango holds two packets, 2 MiB at most: one it
 * has said OKAY to, and the next. The phone sends no third.
 */
class Service implements PhoneSocket {
  readonly readable: AsyncIterable<Uint8Array>;
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private readonly writer: ReturnType<AdbSocket['writable']['getWriter']>;
  private lastWrite: Promise<void> = Promise.resolve();
  private closing = false;

  constructor(private readonly usb: Usb, private readonly socket: AdbSocket) {
    this.reader = socket.readable.getReader() as ReadableStreamDefaultReader<Uint8Array>;
    this.writer = socket.writable.getWriter();
    this.readable = this.read();
  }

  write(bytes: Uint8Array): Promise<void> {
    if (this.closing) return Promise.reject(new StreamLost('the service was closed on this side'));
    // Settles when USB has taken it. The next one waits in Tango until the phone has said OKAY to this one.
    const sent = this.usb.until(this.writer.write(bytes)).catch((error: unknown) => { throw new StreamLost(String(error)); });
    this.lastWrite = sent.catch(() => {});
    return sent;
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    void quietly(() => this.reader.cancel());
    const end = (): void => {
      clearTimeout(timer);
      void quietly(() => this.socket.close());
    };
    const timer = setTimeout(end, LAST_WRITE_MS);
    void this.lastWrite.then(end);
  }

  private async *read(): AsyncGenerator<Uint8Array, void, void> {
    try {
      for (;;) {
        const { done, value } = await this.usb.until(this.reader.read());
        if (done) return;
        yield value;
      }
    } catch (error) {
      throw new StreamLost(String(error));
    } finally {
      // Whatever still comes is taken unread, so that the phone gets to its own end.
      void quietly(() => this.reader.cancel());
    }
  }
}
