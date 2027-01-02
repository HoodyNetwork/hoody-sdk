// lib/usb-share/types.ts: how the parts of sharing a phone with a computer meet.
//
//   a program in the computer (adb) <-> tunnel <-> ComputerStream <-> adb device side <-> PhoneBackend <-> the phone
//
// Nothing here is a browser's or Node's own type: the Hub, Pipe's page and the command line build from the same files.
/** The connection is gone: cut by the program, by abort(), or with the whole share. */
export class StreamLost extends Error {
    name = 'StreamLost';
}
/**
 * The tunnel in the computer is older than phone sharing: its greeting does not name `bind-label`. No port was opened. It gets
 * the new one when the computer is restarted. Whoever shows it says so; the message is for a log.
 */
export class TunnelTooOld extends Error {
    name = 'TunnelTooOld';
    constructor() {
        super('the tunnel in the computer does not know bind-label');
    }
}
export class PhoneTrouble extends Error {
    kind;
    name = 'PhoneTrouble';
    constructor(kind, detail = '') {
        super(detail ? `${kind}: ${detail}` : kind);
        this.kind = kind;
    }
}
