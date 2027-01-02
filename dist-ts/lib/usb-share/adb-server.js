// lib/usb-share/adb-server.ts: a phone reached through the adb server on this machine. Node and Bun only.
//
// One phone is fixed by the server's own number for it (`transport_id`). A server never gives a number twice, not to the
// same phone at the same cable either; only a new server starts at 1 again. So the share ends with the phone and with the
// server, and never goes on with another phone.
//
// After `host:transport-id:<number>` the server answers only requests that begin with `host` itself. adb-device.ts lets
// none of those through, so everything it opens here goes to this one phone.
import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { inWords, UsbError } from './phones.js';
import { sharePhone } from './share-phone.js';
import { PhoneTrouble, StreamLost, TunnelTooOld } from './types.js';
const START_MS = 30_000;
/** A closed service gets this long to take what was written to it before. */
const CLOSE_MS = 5_000;
/** The phones of the adb server on this machine, which is started if none runs. */
export function adbPhones(env = process.env) {
    return {
        async list() {
            const wire = await reach(env);
            try {
                await wire.ask('host:devices-l');
                return parseDevices((await wire.block()).toString()).map(({ id, kind, name, state }) => ({ id, kind, name, state }));
            }
            catch (error) {
                throw notAsExpected(error);
            }
            finally {
                wire.socket.destroy();
            }
        },
        async open(device, { ready } = {}) {
            await ready?.();
            // Kept open: it tells when the phone goes, and it ends with the server.
            const watch = await reach(env);
            try {
                await watch.ask('host:track-devices-l');
                const phone = choose(parseDevices((await watch.block()).toString()), device);
                const wire = await reach(env);
                try {
                    await wire.ask(`host-transport-id:${phone.id}:features`);
                    return new AdbPhone(env, watch, phone, (await wire.block()).toString().split(','));
                }
                finally {
                    wire.socket.destroy();
                }
            }
            catch (error) {
                watch.socket.destroy();
                throw notAsExpected(error);
            }
        },
        share: (options) => inWords(sharePhone(options), { PhoneTrouble, TunnelTooOld }, () => new UsbError('no-device', 'The phone is gone: it was unplugged, or the adb on this machine stopped. It was not shared.')),
    };
}
class AdbPhone {
    env;
    watch;
    phone;
    identity;
    /**
     * The server takes a length in four digits, and hands the request to the phone in one packet: one that is too long for
     * the phone would stop the person's adb server. Phones without `shell_v2` can be so old that they take 4096 bytes,
     * with a zero byte at the end.
     */
    maxServiceBytes;
    lost;
    settleLost;
    wires = new Set();
    over = false;
    constructor(env, watch, phone, features) {
        this.env = env;
        this.watch = watch;
        this.phone = phone;
        this.identity = { product: phone.product, model: phone.name, device: phone.device, features };
        this.maxServiceBytes = features.includes('shell_v2') ? 0xffff : 4095;
        this.lost = new Promise((resolve) => { this.settleLost = resolve; });
        void this.follow();
    }
    async open(service, signal) {
        signal.throwIfAborted();
        if (this.over)
            throw new StreamLost('the phone is gone');
        const wire = new Wire(serverOf(this.env));
        const stop = () => { wire.socket.destroy(); };
        signal.addEventListener('abort', stop, { once: true });
        this.wires.add(wire);
        wire.socket.once('close', () => { this.wires.delete(wire); });
        try {
            await wire.ask(`host:transport-id:${this.phone.id}`);
            // Should this be a new server already, the end of the old one has been heard by now.
            if (this.over)
                throw new StreamLost('the phone is gone');
            await wire.ask(service);
            signal.throwIfAborted();
            return phoneSocket(wire);
        }
        catch (error) {
            stop();
            throw error;
        }
        finally {
            signal.removeEventListener('abort', stop);
        }
    }
    /** Always true: the server tells the phone as soon as these connections close, and when the server ends it closes them itself. */
    async release() {
        this.over = true;
        this.watch.socket.destroy();
        for (const wire of this.wires)
            wire.socket.destroy();
        return true;
    }
    async follow() {
        try {
            for (;;) {
                const now = parseDevices((await this.watch.block()).toString());
                // Also for a phone that is only away for a moment: over Wi-Fi another one can answer at the same address then.
                if (now.find(({ id }) => id === this.phone.id)?.state !== 'ready')
                    break;
            }
        }
        catch { /* the server has ended, or release() */ }
        if (this.over)
            return;
        void this.release();
        this.settleLost(new PhoneTrouble('gone'));
    }
}
/** One connection to the adb server. */
class Wire {
    socket;
    waiting = [];
    wake = () => { };
    over = false;
    error;
    dropping = false;
    constructor(server) {
        this.socket = connect({ host: server.host ?? '127.0.0.1', port: server.port, noDelay: true });
        this.socket.on('data', (chunk) => {
            if (this.dropping)
                return;
            this.waiting.push(chunk);
            this.socket.pause();
            this.wake();
        });
        const end = () => { this.over = true; this.wake(); };
        this.socket.on('error', (error) => { this.error = error; });
        this.socket.on('end', end);
        this.socket.on('close', end);
    }
    /** The next bytes as they come, undefined at the end. */
    async next() {
        while (this.waiting.length === 0 && !this.over && !this.dropping) {
            await new Promise((resolve) => {
                this.wake = resolve;
                this.socket.resume();
            });
        }
        const chunk = this.waiting.shift();
        if (!chunk && this.error)
            throw this.error;
        return chunk;
    }
    /** Exactly `length` bytes. */
    async take(length) {
        const parts = [];
        for (let missing = length; missing > 0;) {
            const chunk = await this.next();
            if (!chunk)
                throw new StreamLost('adb closed the connection');
            if (chunk.length > missing)
                this.waiting.unshift(chunk.subarray(missing));
            parts.push(chunk.subarray(0, missing));
            missing -= Math.min(missing, chunk.length);
        }
        return Buffer.concat(parts);
    }
    /** A text or list of the server: its length in four hex digits, then the bytes. */
    async block() {
        const length = (await this.take(4)).toString('latin1');
        if (!/^[0-9a-f]{4}$/i.test(length))
            throw new Error('adb sent no length');
        return this.take(parseInt(length, 16));
    }
    /** Sends one request and waits for the server to take it. */
    async ask(request) {
        const bytes = Buffer.from(request);
        this.socket.write(Buffer.concat([Buffer.from(bytes.length.toString(16).padStart(4, '0')), bytes]));
        if ((await this.take(4)).toString('latin1') !== 'OKAY')
            throw new Error('adb refused the request');
    }
    /** Orderly end. What still comes is read and dropped: closed with bytes unread, the socket would cut off our last ones. */
    close() {
        if (this.dropping)
            return;
        this.dropping = true;
        this.waiting = [];
        this.wake();
        this.socket.resume();
        this.socket.end();
        const late = setTimeout(() => { this.socket.destroy(); }, CLOSE_MS);
        late.unref();
        this.socket.once('close', () => { clearTimeout(late); });
    }
}
function phoneSocket(wire) {
    return {
        readable: (async function* () {
            try {
                for (let chunk = await wire.next(); chunk; chunk = await wire.next())
                    yield chunk;
            }
            catch {
                throw new StreamLost('the phone cut the connection');
            }
        })(),
        write: (bytes) => new Promise((resolve, reject) => {
            wire.socket.write(bytes, (error) => { if (error)
                reject(new StreamLost('the phone is gone'));
            else
                resolve(); });
        }),
        close: () => { wire.close(); },
    };
}
/**
 * Lines of `adb devices -l`: `<serial>  <state> usb:1-2 product:shiba model:Pixel_8 device:shiba transport_id:3`. The serial
 * number is left out here, so that it can get nowhere. A state we do not know counts as offline. Throws for a phone without
 * a number, which an old adb does not give: to leave it out would say that there is none.
 */
function parseDevices(list) {
    return list.split('\n').flatMap((line) => {
        // Empty, or what adb says around a list.
        if (/^\s*$|^(\* |adb |List of devices)/.test(line))
            return [];
        const id = /\btransport_id:(\d+)\s*$/.exec(line)?.[1];
        if (id === undefined)
            throw new Error('a phone without a number');
        const state = /\s(device|unauthorized|authorizing|no permissions)(?![\w:])/.exec(line)?.[1];
        const field = (key) => new RegExp(` ${key}:(\\S*)`).exec(line)?.[1] ?? '';
        return [{
                id,
                kind: 'android',
                // adb puts `_` in place of whatever is no letter or digit.
                name: field('model').replaceAll('_', ' ').trim() || 'Android phone',
                state: state === 'device' ? 'ready' : state === 'no permissions' ? 'no-access' : state ? 'not-allowed' : 'offline',
                product: field('product'),
                device: field('device'),
            }];
    });
}
/** The phone that is meant: the one named by number or name, else the only one. Throws a UsbError when it is not that clear, or cannot be used. */
function choose(phones, wanted) {
    const named = wanted === undefined ? phones : phones.filter(({ id }) => id === wanted);
    const fits = named.length > 0 ? named : phones.filter(({ name }) => name.toLowerCase() === wanted?.toLowerCase());
    const ready = fits.filter(({ state }) => state === 'ready');
    const [phone] = ready.length > 0 ? ready : fits;
    if (!phone) {
        throw new UsbError('no-device', wanted === undefined || phones.length === 0
            ? 'No USB device found that can be shared. Android phones work: connect one by cable and switch on USB debugging in its developer options.'
            : `No USB device "${wanted}" is connected. There is: ${names(phones)}.`);
    }
    if ((ready.length > 0 ? ready : fits).length > 1) {
        throw new UsbError('which-device', `Several USB devices are connected. Name one by its number: ${names(fits)}.`);
    }
    switch (phone.state) {
        case 'ready': return phone;
        case 'not-allowed': throw new UsbError('not-allowed', 'The phone has not allowed USB debugging from this machine yet. Unlock it, tap Allow, then try again.');
        case 'offline': throw new UsbError('offline', `${phone.name} does not answer. Unplug it, plug it in again, then try again.`);
        case 'no-access': throw new UsbError('no-access', 'This system does not let adb use the phone. On Linux, add yourself to the group plugdev and install the udev rules for phones (package android-sdk-platform-tools-common), sign in again, then plug the phone in again.');
    }
}
const names = (phones) => phones.map(({ id, name }) => `${id} (${name})`).join(', ');
/** Where adb itself would look, in the same order. */
function serverOf(env) {
    if (env.ADB_SERVER_SOCKET) {
        const [, host, port] = /^tcp:(?:\[?(.+?)\]?:)?(\d+)$/.exec(env.ADB_SERVER_SOCKET) ?? [];
        if (port === undefined)
            throw new UsbError('adb-failed', 'ADB_SERVER_SOCKET names a kind of address that does not work here. Use tcp:<port> or tcp:<host>:<port>.');
        return { ...(host === undefined ? {} : { host }), port: portOf('ADB_SERVER_SOCKET', port) };
    }
    return {
        ...(env.ANDROID_ADB_SERVER_ADDRESS ? { host: env.ANDROID_ADB_SERVER_ADDRESS } : {}),
        port: env.ANDROID_ADB_SERVER_PORT ? portOf('ANDROID_ADB_SERVER_PORT', env.ANDROID_ADB_SERVER_PORT) : 5037,
    };
}
function portOf(name, value) {
    const port = /^\d+$/.test(value) ? Number(value) : 0;
    if (port < 1 || port > 65535)
        throw new UsbError('adb-failed', `${name} is not a port number.`);
    return port;
}
/** A connection to the server, which is started when nothing listens there. */
async function reach(env) {
    const server = serverOf(env);
    const first = new Wire(server);
    if (await connected(first))
        return first;
    if (server.host !== undefined)
        throw new UsbError('adb-failed', `No adb server answers at ${server.host}, port ${server.port}.`);
    await startServer(env);
    const second = new Wire(server);
    if (await connected(second))
        return second;
    throw new UsbError('adb-failed', 'adb was started, but does not answer. Run "adb devices" to see why.');
}
function connected({ socket }) {
    return new Promise((resolve) => {
        socket.once('connect', () => resolve(true));
        socket.once('close', () => resolve(false));
    });
}
async function startServer(env) {
    const adb = await findAdb(env);
    if (adb === undefined) {
        throw new UsbError('no-adb', 'adb was not found on this machine. Get it from https://developer.android.com/tools/releases/platform-tools (on Debian and Ubuntu: sudo apt install adb).');
    }
    const started = await new Promise((resolve) => {
        // Its output is not taken: the server it leaves behind would hold the pipe.
        const child = spawn(adb, ['start-server'], { env: { ...env }, stdio: 'ignore', windowsHide: true, timeout: START_MS });
        child.once('error', () => resolve(false));
        child.once('exit', (code) => resolve(code === 0));
    });
    if (!started)
        throw new UsbError('adb-failed', 'adb could not be started. Run "adb devices" to see why.');
}
/** On the PATH, else where Android Studio puts it. Entries of the PATH that depend on the current folder are left out. */
async function findAdb(env) {
    const windows = process.platform === 'win32';
    const sdks = [
        env.ANDROID_HOME, env.ANDROID_SDK_ROOT,
        windows ? env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Android', 'Sdk')
            : join(env.HOME || homedir(), ...(process.platform === 'darwin' ? ['Library', 'Android', 'sdk'] : ['Android', 'Sdk'])),
    ];
    const folders = [
        ...(env.PATH ?? env.Path ?? '').split(delimiter),
        ...sdks.map((sdk) => (sdk ? join(sdk, 'platform-tools') : '')),
    ];
    for (const folder of folders.filter(isAbsolute)) {
        const file = join(folder, windows ? 'adb.exe' : 'adb');
        try {
            await access(file);
            return file;
        }
        catch { /* not there */ }
    }
    return undefined;
}
function notAsExpected(error) {
    return error instanceof UsbError ? error : new UsbError('adb-failed', 'The adb on this machine did not answer as expected. An old one can be the reason: update it, then try again.');
}
