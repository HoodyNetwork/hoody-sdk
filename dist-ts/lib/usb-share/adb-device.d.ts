import type { ComputerStream, PhoneBackend } from './types.js';
/** The longest payload either side may send. A whole packet always fits the tunnel's window of 1 MiB. */
export declare const ADB_MAX_PACKET: number;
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
export declare function createAdbDevice(options: AdbDeviceOptions): AdbDevice;
