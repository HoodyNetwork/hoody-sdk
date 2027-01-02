/**
 * Browser types for declarations that a project without them reads too.
 *
 * The main entry exports the Pipe helpers for a web page (pipe-browser.ts, pipe-media.ts), so a Node project reads their
 * declarations. One whose tsconfig has no `DOM` library and checks libraries (`skipLibCheck: false`) stops at a name
 * such as `MediaStream`. Each type here is the browser's own where the project has it, and `unknown` where it has not.
 * Use them in what those files export; inside them the plain names are fine.
 */
/** The instance type of a global class, read from its `prototype`. */
type InstanceOf<Name extends string> = typeof globalThis extends Record<Name, {
    prototype: infer T;
}> ? T : unknown;
export type DomWindow = InstanceOf<'Window'>;
export type DomIFrameElement = InstanceOf<'HTMLIFrameElement'>;
export type DomCanvasElement = InstanceOf<'HTMLCanvasElement'>;
export type DomVideoElement = InstanceOf<'HTMLVideoElement'>;
export type DomMediaStream = InstanceOf<'MediaStream'>;
export type DomMediaRecorder = InstanceOf<'MediaRecorder'>;
/** `MediaTrackConstraints`: an interface without a global class, so it comes from the method that returns it. */
export type DomMediaTrackConstraints = InstanceOf<'MediaStreamTrack'> extends {
    getConstraints(): infer T;
} ? T : unknown;
/** `MediaTrackSettings`. */
export type DomMediaTrackSettings = InstanceOf<'MediaStreamTrack'> extends {
    getSettings(): infer T;
} ? T : unknown;
/** `DisplayMediaStreamOptions`. */
export type DomDisplayMediaStreamOptions = InstanceOf<'MediaDevices'> extends {
    getDisplayMedia(options?: infer T): unknown;
} ? NonNullable<T> : unknown;
export {};
