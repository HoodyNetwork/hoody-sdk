// lib/usb-share/adb-device.ts: the device side of adb. To the `adb` program in the computer it is the phone: it answers the
// greeting, opens what the program asks for on the real phone, and carries the bytes of all requests over one connection.
//
// The key is not asked for here: whoever shares the phone has already been let in by it.
//
// Memory per connection, at most: one packet in the making (512 KiB), one on its way out (512 KiB), 1024 short answers and on
// top of them one refusal for each opening under way; and for each open request one write the phone has not taken yet
// (512 KiB) plus what waits for the program: under 512 KiB, the one chunk that went over it, and up to one chunk more, since
// one that was sent in part stays whole in memory.

import type { ComputerStream, PhoneBackend, PhoneIdentity, PhoneSocket } from './types.js';

/** The longest payload either side may send. A whole packet always fits the tunnel's window of 1 MiB. */
export const ADB_MAX_PACKET = 512 * 1024;

const CNXN = 0x4e584e43;
const AUTH = 0x48545541;
const STLS = 0x534c5453;
const OPEN = 0x4e45504f;
const OKAY = 0x59414b4f;
const WRTE = 0x45545257;
const CLSE = 0x45534c43;
const COMMANDS: readonly number[] = [CNXN, AUTH, STLS, OPEN, OKAY, WRTE, CLSE];

const HEADER = 24;
const VERSION_MIN = 0x01000000;
/** From this version on only greetings carry the sum of their bytes, and not all of those. */
const VERSION = 0x01000001;
/** The smallest packet size a program may name. A greeting must fit it. */
const PACKET_MIN = 4096;

/**
 * What the program may use, if the phone has it. `delayed_ack` must stay out: it changes what an OKAY means. The rest needs
 * something this side does not do.
 */
const FEATURES = [
  'shell_v2', 'cmd', 'stat_v2', 'ls_v2', 'fixed_push_mkdir', 'abb', 'abb_exec',
  'sendrecv_v2', 'sendrecv_v2_brotli', 'sendrecv_v2_lz4', 'sendrecv_v2_zstd',
];

/** The requests that go to the phone. `host:`, `reverse:` and `tcpip:` are not among them, nor what is new to us. */
const ALLOWED =
  /^(?:(shell|exec)(?:,[^:]*)?:|(sync|abb|abb_exec|jdwp|framebuffer|tcp|localabstract|localreserved|localfilesystem):|(track-jdwp|track-app)$)/;

/** A local adb server takes the length of a request in four digits. */
const MAX_REQUEST = 32 * 1024;

/** With so many answers unsent the program does not read: then nothing more is read from it either. */
const MAX_ANSWERS = 1024;
/** Chunks of one request that may wait for the program, however short they are. */
const MAX_CHUNKS = 256;

export interface AdbDeviceOptions {
  readonly backend: PhoneBackend;
  /** Open requests of all connections together. Default 64. */
  readonly maxOpen?: number;
  /** A request the phone was asked for: its kind only (`shell`, `sync`), for the line "last asked for". */
  onRequest?(kind: string): void;
}

export interface AdbDevice {
  /** Serves one connection until it ends. Never rejects. */
  serve(stream: ComputerStream): Promise<void>;
  /** Closes every service on the phone and every connection, at once. Later connections are cut. */
  end(): void;
}

export function createAdbDevice(options: AdbDeviceOptions): AdbDevice {
  const connections = new Set<Connection>();
  const slots: Slots = { free: options.maxOpen ?? 64 };
  let ended = false;
  return {
    async serve(stream) {
      if (ended) {
        stream.abort('the phone is no longer shared');
        return;
      }
      const connection = new Connection(stream, options, slots);
      connections.add(connection);
      await connection.run();
      connections.delete(connection);
    },
    end() {
      if (ended) return;
      ended = true;
      for (const connection of connections) connection.cut('the phone is no longer shared');
    },
  };
}

/** How many more requests may be opened, over all connections. */
interface Slots {
  free: number;
}

/** One request of the program, from its OPEN on. */
interface Service {
  /** Our number for it, and the program's. */
  readonly ours: number;
  readonly theirs: number;
  /** Ends the opening on the phone. */
  readonly opening: AbortController;
  /** Missing until the phone has opened it. */
  socket?: PhoneSocket;
  /** From the phone, not sent yet. */
  waiting: Uint8Array[];
  waitingBytes: number;
  /** The program has said OKAY to all we sent. */
  maySend: boolean;
  /** The program may not write: its opening, or its last write, has no OKAY from us yet. */
  taking: boolean;
  /** The phone sends nothing more. */
  finished: boolean;
  /** Wakes the reading from the phone when there is room again. */
  room?: () => void;
}

class Connection {
  /** 0 until the first greeting. */
  private version = 0;
  private maxPacket = 0;

  private readonly header = new Uint8Array(HEADER);
  private headerBytes = 0;
  /** The payload in the making, once its header is there. */
  private payload: Uint8Array | undefined;
  private payloadBytes = 0;

  private readonly services = new Map<number, Service>();
  /** Never used twice, also not after a second greeting: a late packet then belongs to nothing. */
  private nextNumber = 1;

  /** Greetings and refusals. An OKAY is not among them: it can still be taken back. */
  private answers: Uint8Array[] = [];
  /** Services whose opening or last write gets an OKAY next. */
  private readonly owing = new Set<Service>();
  /** Services with a packet to send, in turn. */
  private readonly ready = new Set<Service>();
  private sending = false;
  private answersRoom: (() => void) | undefined;
  private over = false;

  constructor(
    private readonly stream: ComputerStream,
    private readonly options: AdbDeviceOptions,
    private readonly slots: Slots,
  ) {}

  async run(): Promise<void> {
    try {
      for await (const chunk of this.stream.readable) {
        let rest = chunk;
        while (rest.length > 0 && !this.over) {
          rest = this.take(rest);
          while (this.answers.length >= MAX_ANSWERS) {
            await new Promise<void>((resolve) => { this.answersRoom = resolve; });
          }
        }
        if (this.over) break;
      }
      if (!this.over) {
        this.stop();
        this.stream.close();
      }
    } catch (error) {
      if (!this.over) this.cut(error instanceof Error ? error.message : String(error));
    }
    await this.stream.closed;
  }

  cut(reason: string): void {
    this.stop();
    this.stream.abort(reason);
  }

  private stop(): void {
    this.over = true;
    this.forgetAll();
  }

  /** Ends everything this connection has opened, without a word to the program. */
  private forgetAll(): void {
    for (const service of this.services.values()) this.forget(service);
    this.answers = [];
    this.answersRoom?.();
  }

  private forget(service: Service): void {
    if (!this.services.delete(service.ours)) return;
    this.slots.free++;
    this.owing.delete(service);
    this.ready.delete(service);
    service.waiting = [];
    service.room?.();
    if (service.socket) service.socket.close();
    else service.opening.abort();
  }

  private isOpen(service: Service): boolean {
    return this.services.has(service.ours);
  }

  /** Takes the next part of a packet and gives back the bytes behind it. Throws when the connection must be closed. */
  private take(chunk: Uint8Array): Uint8Array {
    let rest = chunk;
    if (!this.payload) {
      const part = rest.subarray(0, HEADER - this.headerBytes);
      this.header.set(part, this.headerBytes);
      this.headerBytes += part.length;
      rest = rest.subarray(part.length);
      if (this.headerBytes < HEADER) return rest;
      const command = this.word(0);
      const length = this.word(3);
      if (this.word(5) !== ~command >>> 0) throw new Error('adb: wrong magic');
      if (!COMMANDS.includes(command)) throw new Error('adb: unknown command');
      if (length > ADB_MAX_PACKET) throw new Error('adb: packet over our size');
      this.payload = new Uint8Array(length);
      this.payloadBytes = 0;
    }
    const payload = this.payload;
    const part = rest.subarray(0, payload.length - this.payloadBytes);
    payload.set(part, this.payloadBytes);
    this.payloadBytes += part.length;
    if (this.payloadBytes === payload.length) {
      this.payload = undefined;
      this.headerBytes = 0;
      this.handle(this.word(0), this.word(1), this.word(2), this.word(4), payload);
    }
    return rest.subarray(part.length);
  }

  private word(index: number): number {
    return new DataView(this.header.buffer).getUint32(index * 4, true);
  }

  private handle(command: number, arg0: number, arg1: number, check: number, payload: Uint8Array): void {
    if (command !== CNXN && this.version === 0) return;
    // adb leaves the sum out (0) of the greeting too when it takes up a broken connection by itself: it still knows the version.
    const withoutSum = command === CNXN ? arg0 >= VERSION && check === 0 : this.version >= VERSION;
    if (!withoutSum && sum(payload) !== check) throw new Error('adb: wrong sum');
    if (command === CNXN) this.greet(arg0, arg1);
    else if (command === STLS) throw new Error('adb: TLS is not offered');
    else if (command === OPEN) void this.open(arg0, payload);
    else if (command === AUTH) return; // no key was asked for
    else {
      const service = this.services.get(arg1);
      if (service && command === WRTE && service.taking) throw new Error('adb: a write before our OKAY');
      if (!service?.socket) return;
      if (command === WRTE) this.write(service, service.socket, payload);
      else if (command === CLSE) this.forget(service);
      else {
        service.maySend = true;
        this.wake(service);
      }
    }
  }

  private greet(version: number, maxPacket: number): void {
    if (version < VERSION_MIN) throw new Error('adb: unknown version');
    if (maxPacket < PACKET_MIN) throw new Error('adb: packet size too small');
    this.forgetAll();
    this.version = Math.min(version, VERSION);
    this.maxPacket = Math.min(maxPacket, ADB_MAX_PACKET);
    this.answer(CNXN, this.version, ADB_MAX_PACKET, new TextEncoder().encode(banner(this.options.backend.identity)));
  }

  private async open(theirs: number, payload: Uint8Array): Promise<void> {
    // Without a number of theirs there is nobody to refuse: an answer to number 0 is not allowed.
    if (theirs === 0) return;
    const { backend } = this.options;
    const bytes = payload.at(-1) === 0 ? payload.subarray(0, -1) : payload;
    const name = bytes.length <= Math.min(MAX_REQUEST, backend.maxServiceBytes) ? text(bytes) : undefined;
    const allowed = name === undefined ? null : ALLOWED.exec(name);
    if (name === undefined || !allowed || this.slots.free <= 0) {
      this.answer(CLSE, 0, theirs);
      return;
    }
    const service: Service = {
      ours: this.nextNumber++, theirs, opening: new AbortController(),
      waiting: [], waitingBytes: 0, maySend: true, taking: true, finished: false,
    };
    this.services.set(service.ours, service);
    this.slots.free--;
    let socket: PhoneSocket | undefined;
    try {
      this.options.onRequest?.((allowed[1] ?? allowed[2] ?? allowed[3])!);
      socket = await backend.open(name, service.opening.signal);
    } catch { /* refused by the phone */ }
    if (!this.isOpen(service)) {
      socket?.close();
      return;
    }
    if (!socket) {
      this.forget(service);
      this.answer(CLSE, 0, theirs);
      return;
    }
    service.socket = socket;
    this.owe(service);
    await this.readPhone(service, socket);
  }

  /** The program's write goes to the phone. Not waited for here: a slow request must not hold up the others. */
  private write(service: Service, socket: PhoneSocket, payload: Uint8Array): void {
    service.taking = true;
    socket.write(payload).then(
      () => { if (this.isOpen(service)) this.owe(service); },
      // The phone takes nothing more, but what it said last may still be on its way: the end of its reading ends the request.
      () => {},
    );
  }

  /**
   * Reads on while a packet has no OKAY yet, up to one more packet: over a long way many short chunks then travel as one.
   */
  private async readPhone(service: Service, socket: PhoneSocket): Promise<void> {
    try {
      for await (const chunk of socket.readable) {
        if (!this.isOpen(service)) return;
        if (chunk.length === 0) continue;
        service.waiting.push(chunk);
        service.waitingBytes += chunk.length;
        this.wake(service);
        while (this.isOpen(service) && (service.waitingBytes >= this.maxPacket || service.waiting.length >= MAX_CHUNKS)) {
          await new Promise<void>((resolve) => { service.room = resolve; });
        }
        if (!this.isOpen(service)) return;
      }
    } catch { /* cut on the phone: for the program an end like any other */ }
    service.finished = true;
    this.wake(service);
  }

  private wake(service: Service): void {
    if (!this.isOpen(service)) return;
    if (service.waitingBytes > 0 ? service.maySend : service.finished) this.ready.add(service);
    void this.send();
  }

  private owe(service: Service): void {
    this.owing.add(service);
    void this.send();
  }

  private answer(command: number, arg0: number, arg1: number, payload?: Uint8Array): void {
    this.answers.push(this.packet(command, arg0, arg1, payload ? [payload] : []));
    void this.send();
  }

  /** One packet after the other. What waits stays with its request until its turn, so that it can still be dropped. */
  private async send(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      for (let packet = this.nextPacket(); packet; packet = this.nextPacket()) await this.stream.write(packet);
    } catch {
      if (!this.over) this.cut('the connection is gone');
    }
    this.sending = false;
  }

  private nextPacket(): Uint8Array | undefined {
    if (this.over) return undefined;
    const answer = this.answers.shift();
    if (answer) {
      this.answersRoom?.();
      return answer;
    }
    // Before the data: a program must have the OKAY for its opening before the first bytes, and every OKAY before our close.
    const [owed] = this.owing;
    if (owed) {
      this.owing.delete(owed);
      owed.taking = false;
      return this.packet(OKAY, owed.ours, owed.theirs, []);
    }
    const [service] = this.ready;
    if (!service) return undefined;
    this.ready.delete(service);
    if (service.waitingBytes === 0) {
      this.forget(service);
      return this.packet(CLSE, service.ours, service.theirs, []);
    }
    const parts: Uint8Array[] = [];
    let space = this.maxPacket;
    while (space > 0 && service.waiting.length > 0) {
      const chunk = service.waiting[0]!;
      const part = chunk.subarray(0, space);
      parts.push(part);
      space -= part.length;
      if (part.length < chunk.length) service.waiting[0] = chunk.subarray(part.length);
      else service.waiting.shift();
    }
    service.waitingBytes -= this.maxPacket - space;
    service.maySend = false;
    service.room?.();
    if (service.finished && service.waitingBytes === 0) this.ready.add(service);
    return this.packet(WRTE, service.ours, service.theirs, parts);
  }

  private packet(command: number, arg0: number, arg1: number, parts: readonly Uint8Array[]): Uint8Array {
    const length = parts.reduce((bytes, part) => bytes + part.length, 0);
    const packet = new Uint8Array(HEADER + length);
    let at = HEADER;
    for (const part of parts) {
      packet.set(part, at);
      at += part.length;
    }
    const check = command === CNXN || this.version < VERSION ? sum(packet.subarray(HEADER)) : 0;
    const view = new DataView(packet.buffer);
    [command, arg0, arg1, length, check, ~command].forEach((word, index) => view.setUint32(index * 4, word, true));
    return packet;
  }
}

/** adb calls it a crc32; it is the sum of the bytes. */
function sum(bytes: Uint8Array): number {
  let total = 0;
  for (const byte of bytes) total += byte;
  return total;
}

/** Undefined for bytes that are no UTF-8: read loosely, the phone would be asked for something else than the program meant. */
function text(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

function banner({ product, model, device, features }: PhoneIdentity): string {
  // `:`, `;` and `=` part the greeting: one of them in a name would cost the program all features. Cut so that it fits 4096.
  const name = (value: string): string => value.replace(/[\p{Cc}:;=]/gu, '_').slice(0, 128);
  const shared = FEATURES.filter((feature) => features.includes(feature));
  return `device::ro.product.name=${name(product)};ro.product.model=${name(model)};ro.product.device=${name(device)};features=${shared.join(',')}`;
}
