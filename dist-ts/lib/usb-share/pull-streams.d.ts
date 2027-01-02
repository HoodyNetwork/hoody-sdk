import { type ConnectOptions } from '../tunnel-session.js';
import { type ComputerStream, type PortShare } from './types.js';
export interface OpenPortOptions {
    /** `wss://…-tunnel-1…/api/v1/tunnel/connect` */
    readonly url: string;
    /** Gives the socket (the Hub has its own way). Without it: the tunnel client's own, with `kitAuth`. */
    readonly openSocket?: NonNullable<ConnectOptions['openSocket']>;
    readonly kitAuth?: NonNullable<ConnectOptions['kitAuth']>;
    /** Tried in this order: 5600 to 5607. */
    readonly ports: readonly number[];
    /** Shown in the tunnel's lists. */
    readonly label: string;
    /** Called for each connection, for a quick program even just before openPort() settles. */
    readonly onStream: (stream: ComputerStream) => void;
    /**
     * The caller's way to `DELETE /api/v1/tunnel/sessions/{id}`. Called once when the share is lost or ended on this side, so
     * that the port does not stay taken. Also behind a goodbye on a connection that looks healthy: it can have died without a
     * sign. If the goodbye did arrive, the tunnel no longer knows the session (404). Nothing waits for it, and its failure
     * changes nothing.
     */
    readonly endSession?: (sessionId: string) => Promise<unknown>;
    /** Aborting it before the port is open leaves nothing open. */
    readonly signal?: AbortSignal;
}
/**
 * Opens the first free one of `ports` in the computer. Rejects, with nothing left open, when that is not possible; with
 * TunnelTooOld when the tunnel there is older than phone sharing.
 */
export declare function openPort(options: OpenPortOptions): Promise<PortShare>;
