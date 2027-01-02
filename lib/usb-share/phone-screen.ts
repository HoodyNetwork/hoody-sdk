// lib/usb-share/phone-screen.ts: the picture of a phone and the finger on it, for phone.ts.
//
// scrcpy's server is put on the phone, started as a shell command, and deletes itself. It then gives two connections: the
// picture as H.264, and one for what the finger does. Tango (@yume-chan/scrcpy) knows both languages. Its ready-made client
// (@yume-chan/adb-scrcpy) is not used: it cannot be stopped while it starts, and closing it leaves both connections, and with
// them the server on the phone, running.

import { AdbSync, type Adb, type AdbSocket } from '@yume-chan/adb';
import {
  AndroidKeyCode, AndroidKeyEventAction, AndroidMotionEventAction, h264ParseConfiguration, ScrcpyControlMessageSerializer,
  ScrcpyInstanceId, ScrcpyOptions3_3_3, ScrcpyVideoCodecId, type ScrcpyMediaStreamPacket,
} from '@yume-chan/scrcpy';
import { WebCodecsVideoDecoder, type VideoFrameRenderer } from '@yume-chan/scrcpy-decoder-webcodecs';
import { SCRCPY_SERVER_BASE64, SCRCPY_SERVER_SHA256, SCRCPY_SERVER_VERSION } from './scrcpy-server.js';
import { PhoneTrouble, type PhoneKey, type PhoneScreen, type PhoneSocket } from './types.js';

/** A name of its own for each start: a server deletes its file when it is already running, and would hit that of the next. */
const serverPath = (id: string): string => `/data/local/tmp/hoody-screen-${id}.jar`;
/** Between two tries to reach the server while it starts. */
const RETRY_MS = 100;
/** For the server to end by itself, once its connections are closed: it first does what the finger sent last. */
const SERVER_END_MS = 3_000;
/** A finger that went up so shortly before the phone turned may still be on it. */
const LIFTED_MS = 1_000;
/** Messages of the finger that may wait for the phone. Enough for all fingers moving at once; what comes on top is dropped. */
const MAX_UNDERWAY = 8;
/** The server takes no longer text in one message. */
const MAX_KEYS = 300;
/** The server's limit is 256 KiB, and a character takes at most three bytes for each unit of its length. */
const MAX_PASTE = 80_000;
/** After a paste, before anything else. An app reads the clipboard only a moment after the paste key: it would find the next text there. */
const PASTE_MS = 500;
/** No longer do Back, Home and Recents wait for text: the rest of it is dropped then, or it would go into the next app. */
const MAX_WAIT_MS = 2_000;

/** What the screen needs of phone.ts. */
export interface ScreenPhone {
  readonly adb: Adb;
  readonly usb: { readonly ended: Error | undefined; until<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> };
  open(service: string, signal: AbortSignal): Promise<PhoneSocket>;
  /** Tango's own socket, for what of Tango works on one. */
  connect(service: string): Promise<AdbSocket>;
}

type Size = PhoneScreen['size'];

/** Aborting `signal` stops the start and leaves nothing open. `onEnd` when the picture is over, whoever ended it. */
export async function startScreen(phone: ScreenPhone, signal: AbortSignal, onEnd: () => void): Promise<PhoneScreen> {
  const id = ScrcpyInstanceId.random();
  const options = new ScrcpyOptions3_3_3<true>({
    scid: id,
    video: true,
    videoCodec: 'h264',
    videoBitRate: 4_000_000,
    maxSize: 1280,
    maxFps: 30,
    audio: false,
    clipboardAutosync: false,
    // phone.ts does it.
    stayAwake: false,
    cleanup: true,
    logLevel: 'error',
    sendDeviceMeta: false,
    // The connections are opened from this side: the other way round would need `reverse:`.
    tunnelForward: true,
  });
  const number = id.value.toString(16).padStart(8, '0');
  const path = serverPath(number);
  const connections: PhoneSocket[] = [];
  let server: Server | undefined;
  /** The picture's connection, once a Screen reads it. */
  let picture: PhoneSocket | undefined;
  /**
   * The finger's connection first: the server does what the finger sent last, and ends by itself. It also ends when it cannot send
   * its picture, or when its command is closed, but at once: a finger could stay down.
   */
  const close = (): void => {
    for (const socket of connections) if (socket !== picture) socket.close();
    if (!server) return;
    const { command, over } = server;
    const end = (): void => {
      clearTimeout(timer);
      picture?.close();
      command.close();
    };
    const timer = setTimeout(end, SERVER_END_MS);
    void over.then(end);
  };
  try {
    await putServer(phone, path, signal);
    const line = `CLASSPATH=${path} app_process / com.genymobile.scrcpy.Server ${SCRCPY_SERVER_VERSION} ${options.serialize().join(' ')}`;
    server = watchServer(await phone.open(`exec:${line}`, signal));

    const name = `localabstract:scrcpy_${number}`;
    let video: ReadableStream<Uint8Array> | undefined;
    while (!video) {
      if (server.ended) throw new Error(`the server on the phone did not start: ${server.said}`);
      video = await reach(phone, name, signal, connections);
      if (!video) await phone.usb.until(new Promise((resolve) => { setTimeout(resolve, RETRY_MS); }), signal);
    }
    const control = await phone.open(name, signal);
    connections.push(control);
    void listen(control.readable);
    const { stream, metadata } = await phone.usb.until(
      Promise.resolve(options.parseVideoStreamMetadata(video as unknown as Parameters<typeof options.parseVideoStreamMetadata>[0])), signal,
    );
    const packets = stream.pipeThrough(options.createMediaStreamTransformer()) as unknown as ReadableStream<ScrcpyMediaStreamPacket>;
    const size = { width: metadata.width ?? 0, height: metadata.height ?? 0 };
    picture = connections.at(-2);
    return new Screen(phone, control, new ScrcpyControlMessageSerializer(options), packets, size, () => { close(); onEnd(); });
  } catch (error) {
    close();
    throw phone.usb.ended ?? (error instanceof PhoneTrouble ? error : new PhoneTrouble('failed', String(error)));
  }
}

async function putServer(phone: ScreenPhone, path: string, signal: AbortSignal): Promise<void> {
  const bytes = Uint8Array.from(atob(SCRCPY_SERVER_BASE64), (char) => char.charCodeAt(0));
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  if (sum !== SCRCPY_SERVER_SHA256) throw new Error('the server for the phone is damaged');
  const opening = phone.connect('sync:');
  try {
    const sync = new AdbSync(phone.adb, await phone.usb.until(opening, signal));
    const file = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(bytes); controller.close(); } });
    await phone.usb.until(sync.write({ filename: path, file: file as unknown as Parameters<typeof sync.write>[0]['file'], permission: 0o644 }), signal);
  } finally {
    opening.then((socket) => socket.close()).catch(() => {});
  }
}

/** The picture's connection; undefined while the server does not listen yet. Its first byte only says that it is there. */
async function reach(phone: ScreenPhone, name: string, signal: AbortSignal, opened: PhoneSocket[]): Promise<ReadableStream<Uint8Array> | undefined> {
  let socket: PhoneSocket;
  try {
    socket = await phone.open(name, signal);
  } catch {
    signal.throwIfAborted();
    if (phone.usb.ended) throw phone.usb.ended;
    return undefined;
  }
  opened.push(socket);
  const chunks = socket.readable[Symbol.asyncIterator]();
  const first = await phone.usb.until(chunks.next(), signal);
  if (first.done) return undefined;
  return new ReadableStream<Uint8Array>({
    start(controller) { if (first.value.length > 1) controller.enqueue(first.value.subarray(1)); },
    async pull(controller) {
      const { done, value } = await chunks.next();
      if (done) controller.close();
      else controller.enqueue(value);
    },
  });
}

/** Takes what a service says, so that it never waits for us. Settles when it has ended. */
async function listen(readable: AsyncIterable<Uint8Array>, hear = (_: Uint8Array): void => {}): Promise<void> {
  try {
    for await (const chunk of readable) hear(chunk);
  } catch { /* the phone is gone */ }
}

interface Server {
  readonly command: PhoneSocket;
  /** The last of what it said. */
  said: string;
  ended: boolean;
  readonly over: Promise<void>;
}

function watchServer(command: PhoneSocket): Server {
  const text = new TextDecoder();
  const over = listen(command.readable, (chunk) => { server.said = (server.said + text.decode(chunk, { stream: true })).slice(-500); });
  const server: Server = { command, said: '', ended: false, over };
  void over.then(() => { server.ended = true; });
  return server;
}

/** In parts of at most `length`, never between the two halves of one character. */
function cut(text: string, length: number): string[] {
  const parts: string[] = [];
  for (let at = 0, end; at < text.length; at = end) {
    end = Math.min(at + length, text.length);
    if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1]!)) end--;
    parts.push(text.slice(at, end));
  }
  return parts;
}

interface Touch {
  readonly phase: 'down' | 'move' | 'up' | 'cancel';
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly pressure: number;
}

/** `begun`: a part of the text has been pasted, so the rest is too. */
type Waiting = { text: string; begun: boolean } | { readonly touches: Touch[] } | { send(always: boolean): void };

/** The phone's key map has the letters of ASCII and little else: other text is put on its clipboard and pasted. */
// eslint-disable-next-line no-control-regex
const isTyped = ({ text, begun }: { text: string; begun: boolean }): boolean => !begun && /^[\x00-\x7f]*$/.test(text);

/** One canvas that is drawn on. */
interface View {
  readonly canvas: HTMLCanvasElement;
  readonly decoder: WebCodecsVideoDecoder;
  readonly writer: ReturnType<WebCodecsVideoDecoder['writable']['getWriter']>;
  /** A whole picture has come: only on one can the following ones build. */
  begun: boolean;
}

class Screen implements PhoneScreen {
  readonly ended: Promise<PhoneTrouble>;
  private settleEnded!: (trouble: PhoneTrouble) => void;
  private closed = false;
  private view: View | undefined;
  /** The decoder of this view has failed once. */
  private failed = false;
  /** How the pictures are made, from the phone. A decoder needs it before its first. */
  private configuration: ScrcpyMediaStreamPacket | undefined;
  private readonly listeners = new Set<(size: Size) => void>();
  private underway = 0;
  /** The fingers that are down, and where. */
  private readonly fingers = new Map<number, { x: number; y: number }>();
  /** Those that went up since the size last changed, and when. */
  private readonly lifted = new Map<number, { x: number; y: number; at: number }>();
  /** All that the person does while text is on its way, in order: nothing may overtake it. */
  private waiting: Waiting[] = [];
  /** The fingers whose `down` waits, where they are by now, and the entry that `down` is in. */
  private readonly held = new Map<number, { x: number; y: number; touches: Touch[] }>();
  /** Set for PASTE_MS after a paste. */
  private pasted: ReturnType<typeof setTimeout> | undefined;
  /** While it is there, send() only adds to it. */
  private together: Uint8Array[] | undefined;

  constructor(
    private readonly phone: ScreenPhone,
    private readonly control: PhoneSocket,
    private readonly messages: ScrcpyControlMessageSerializer,
    packets: ReadableStream<ScrcpyMediaStreamPacket>,
    public size: Size,
    private readonly onEnd: () => void,
  ) {
    this.ended = new Promise((resolve) => { this.settleEnded = resolve; });
    void this.watch(packets.getReader());
  }

  onSize(listener: (size: Size) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  show(canvas: HTMLCanvasElement | null): void {
    this.failed = false;
    if (canvas !== (this.view?.canvas ?? null)) this.liftAll();
    this.draw(canvas);
  }

  touch(phase: Touch['phase'], id: number, x: number, y: number, pressure = 1): void {
    const touch = { phase, id, x, y, pressure };
    const held = this.held.get(id);
    if (held) return this.hold(touch, held.touches);
    if (phase !== 'down' || !this.textUnderway()) return this.put(touch);
    const last = this.waiting.at(-1);
    if (last && 'touches' in last) return this.hold(touch, last.touches);
    const touches: Touch[] = [];
    this.waiting.push({ touches });
    this.hold(touch, touches);
  }

  /** A finger stays together with its `down`, also behind later text: kept apart, a tap would become a long press. */
  private hold(touch: Touch, touches: Touch[]): void {
    const { phase, id, x, y } = touch;
    if (phase === 'move') {
      // Of moves in a row only the last of each finger counts.
      for (let at = touches.length - 1; touches[at]?.phase === 'move'; at--) if (touches[at]!.id === id) touches.splice(at, 1);
    }
    touches.push(touch);
    if (phase === 'up' || phase === 'cancel') this.held.delete(id);
    else this.held.set(id, { x, y, touches });
  }

  private put({ phase, id, x, y, pressure }: Touch, always = false): void {
    // A finger whose first touch was dropped does not exist on the phone.
    if (phase !== 'down' && !this.fingers.has(id)) return;
    if (phase === 'up' || phase === 'cancel') {
      this.fingers.delete(id);
      this.lifted.set(id, { x, y, at: performance.now() });
      // Never dropped, or the finger would stay on the phone. The server forgets a finger only at `Up`, not at `Cancel`.
      const up = this.finger(AndroidMotionEventAction.Up, id, x, y, 0);
      this.send(phase === 'cancel' ? [this.finger(AndroidMotionEventAction.Cancel, id, x, y, 0), up] : [up], true);
    } else if (this.send([this.finger(phase === 'down' ? AndroidMotionEventAction.Down : AndroidMotionEventAction.Move, id, x, y, pressure)], always)) {
      this.fingers.set(id, { x, y });
      // A mouse has the same number every time.
      this.lifted.delete(id);
    }
  }

  private finger(action: AndroidMotionEventAction, id: number, x: number, y: number, pressure: number): Uint8Array {
    return this.messages.injectTouch({ action, pointerId: BigInt(id), ...this.at(x, y), pressure, actionButton: 0, buttons: 0 });
  }

  /** The browser does not tell of a finger that leaves a canvas which is no longer there. */
  private liftAll(): void {
    for (const [id, { x, y }] of [...this.held, ...this.fingers]) this.touch('up', id, x, y);
  }

  /** The server drops a touch that was made for another size than it now has, also the `Up`. */
  private liftAgain(): void {
    const late = [...this.lifted].filter(([, { at }]) => performance.now() - at < LIFTED_MS);
    this.lifted.clear();
    if (late.length > 0) this.send(late.map(([id, { x, y }]) => this.finger(AndroidMotionEventAction.Up, id, x, y, 0)), true);
  }

  /** In steps of a mouse wheel, with the signs of the browser's WheelEvent: positive goes right and down. */
  scroll(x: number, y: number, dx: number, dy: number): void {
    const send = (always: boolean): void => {
      this.send([this.messages.injectScroll({ ...this.at(x, y), scrollX: dx, scrollY: -dy, buttons: 0 })!], always);
    };
    if (this.textUnderway()) this.waiting.push({ send });
    else send(false);
  }

  key(key: PhoneKey): boolean {
    if (!this.textUnderway()) {
      this.press(key);
      return false;
    }
    const pastes = this.waiting.reduce((sum, one) => sum + ('text' in one && !isTyped(one) ? Math.ceil(one.text.length / MAX_PASTE) : 0), 0);
    if (key === 'enter' || key === 'delete' || (pastes + 1) * PASTE_MS <= MAX_WAIT_MS) {
      this.waiting.push({ send: () => { this.press(key, true); } });
      return false;
    }
    // Also what was done behind the text: it was meant for the whole of it.
    this.waiting = [];
    this.held.clear();
    this.press(key, true);
    return true;
  }

  private press(key: PhoneKey, always = false): void {
    const press = [AndroidKeyEventAction.Down, AndroidKeyEventAction.Up];
    // Back also wakes a dark screen: nothing else here could.
    this.send(press.map((action) => (key === 'back' ? this.messages.backOrScreenOn(action)! : this.messages.injectKeyCode({
      action, keyCode: KEYS[key], repeat: 0, metaState: 0,
    }))), always);
  }

  text(text: string): void {
    if (!text) return;
    const last = this.waiting.at(-1);
    if (last && 'text' in last) last.text += text;
    else this.waiting.push({ text, begun: false });
    this.goOn();
  }

  /** Something waits, or an app may not have read the last paste yet. */
  private textUnderway(): boolean {
    return this.waiting.length > 0 || this.pasted !== undefined;
  }

  /** What waited goes in one write: many would fill MAX_UNDERWAY, and what the person does next would be dropped. */
  private pasteIsTaken(): void {
    this.pasted = undefined;
    const together: Uint8Array[] = [];
    this.together = together;
    this.goOn(true);
    this.together = undefined;
    if (together.length > 0) this.send(together, true);
  }

  /** Sends what waits, up to the next paste. Text that did not have to wait is dropped, whole, when the phone does not keep up. */
  private goOn(waited = false): void {
    while (this.pasted === undefined && this.waiting.length > 0) {
      const next = this.waiting[0]!;
      if ('text' in next && !isTyped(next)) {
        const part = cut(next.text, MAX_PASTE)[0]!;
        const sent = this.send([paste(part)], waited);
        next.text = next.text.slice(part.length);
        next.begun = true;
        if (!sent || !next.text) this.waiting.shift();
        if (sent) this.pasted = setTimeout(() => { this.pasteIsTaken(); }, PASTE_MS);
        continue;
      }
      this.waiting.shift();
      if ('text' in next) this.send(cut(next.text, MAX_KEYS).map((part) => this.messages.injectText(part)), waited);
      else if ('send' in next) next.send(true);
      else {
        for (const [id, { touches }] of [...this.held]) if (touches === next.touches) this.held.delete(id);
        for (const touch of next.touches) this.put(touch, true);
      }
    }
  }

  close(): void {
    if (this.closed) return;
    this.liftAll();
    this.draw(null);
    this.closed = true;
    clearTimeout(this.pasted);
    this.pasted = undefined;
    this.waiting = [];
    this.held.clear();
    this.listeners.clear();
    this.onEnd();
  }

  /** The picture has ended by itself. */
  private fail(why: string): void {
    if (this.closed) return;
    this.close();
    const { ended } = this.phone.usb;
    if (ended instanceof PhoneTrouble) this.settleEnded(ended);
    // Any other end of the phone was somebody's wish.
    else if (!ended) this.settleEnded(new PhoneTrouble('failed', why));
  }

  private at(x: number, y: number): { pointerX: number; pointerY: number; videoWidth: number; videoHeight: number } {
    const { width, height } = this.size;
    const pixel = (part: number, length: number): number => Math.min(Math.max(Math.round(part * length), 0), length - 1);
    return { pointerX: pixel(x, width), pointerY: pixel(y, height), videoWidth: width, videoHeight: height };
  }

  /** All in one write. False: dropped, the phone does not keep up. */
  private send(messages: readonly Uint8Array[], always = false): boolean {
    if (this.closed || (!always && this.underway >= MAX_UNDERWAY)) return false;
    if (this.together) {
      this.together.push(...messages);
      return true;
    }
    const bytes = new Uint8Array(messages.reduce((length, message) => length + message.length, 0));
    let at = 0;
    for (const message of messages) {
      bytes.set(message, at);
      at += message.length;
    }
    this.underway++;
    const done = (): void => { this.underway--; };
    // Without this connection the server ends, and the picture tells.
    this.control.write(bytes).then(done, done);
    return true;
  }

  /** Reads as long as there is a picture, whether it is shown or not: the phone must not wait for us. */
  private async watch(packets: ReadableStreamDefaultReader<ScrcpyMediaStreamPacket>): Promise<void> {
    let why = 'the phone sends no more';
    try {
      for (;;) {
        const { done, value } = await packets.read();
        if (done) break;
        this.take(value);
      }
    } catch (error) {
      why = String(error);
    }
    this.fail(why);
  }

  private take(packet: ScrcpyMediaStreamPacket): void {
    if (packet.type === 'configuration') {
      this.configuration = packet;
      const { croppedWidth: width, croppedHeight: height } = h264ParseConfiguration(packet.data);
      if (width !== this.size.width || height !== this.size.height) {
        this.size = { width, height };
        this.liftAgain();
        for (const listener of [...this.listeners]) {
          try { listener(this.size); } catch { /* a listener's own fault does not end the picture */ }
        }
      }
    }
    const { view } = this;
    if (!view) return;
    // A write that fails is told by `writer.closed`.
    const decode = (part: ScrcpyMediaStreamPacket): void => { view.writer.write(part).catch(() => {}); };
    if (!view.begun) {
      if (packet.type !== 'data' || !packet.keyframe || !this.configuration) return;
      view.begun = true;
      decode(this.configuration);
    }
    decode(packet);
  }

  private draw(canvas: HTMLCanvasElement | null): void {
    this.view?.decoder.dispose();
    this.view = undefined;
    if (!canvas || this.closed) return;
    try {
      const renderer = drawOn(canvas, () => this.view === view);
      const decoder = new WebCodecsVideoDecoder({ codec: ScrcpyVideoCodecId.H264, renderer });
      const view: View = { canvas, decoder, writer: decoder.writable.getWriter(), begun: false };
      this.view = view;
      view.writer.closed.catch((error: unknown) => { this.decoderFailed(view, error); });
    } catch (error) {
      return this.fail(`no decoder: ${String(error)}`);
    }
    // A whole picture comes by itself only every ten seconds, and of a still screen none at all.
    this.send([this.messages.resetVideo()], true);
  }

  private decoderFailed(view: View, error: unknown): void {
    if (this.view !== view) return;
    if (this.failed) return this.fail(`the picture cannot be decoded: ${String(error)}`);
    this.failed = true;
    this.draw(view.canvas);
  }
}

const KEYS = {
  home: AndroidKeyCode.AndroidHome,
  recents: AndroidKeyCode.AndroidAppSwitch,
  enter: AndroidKeyCode.Enter,
  delete: AndroidKeyCode.Backspace,
} as const;

/** Tango's own renderers bring a second decoder along, with a worker in a file of its own, and draw after the end. */
function drawOn(canvas: HTMLCanvasElement, isShown: () => boolean): VideoFrameRenderer {
  const context = canvas.getContext('bitmaprenderer', { alpha: false });
  if (!context) throw new Error('the canvas is used for something else');
  return {
    setSize(width, height) {
      // Tango still hands on a picture it has closed, of 0 x 0.
      if (!isShown()) return;
      // Setting it empties the canvas, also to the same size.
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    },
    async draw(frame) {
      const picture = await createImageBitmap(frame);
      if (isShown()) context.transferFromImageBitmap(picture);
      else picture.close();
    },
  };
}

/** scrcpy's SET_CLIPBOARD with the paste key behind it. Tango's own form needs the clipboard's way back, which is off. */
function paste(text: string): Uint8Array {
  const bytes = new TextEncoder().encode(text);
  const message = new Uint8Array(14 + bytes.length);
  message[0] = 9;
  // 1 to 8: a number for an answer. 0 asks for none.
  message[9] = 1;
  new DataView(message.buffer).setUint32(10, bytes.length);
  message.set(bytes, 14);
  return message;
}
