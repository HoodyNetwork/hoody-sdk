/**
 * Browser types for declarations that a project without them reads too.
 *
 * The main entry exports the Pipe helpers for a web page (pipe-browser.ts, pipe-media.ts), so a Node project reads their
 * declarations. One whose tsconfig has no `DOM` library and checks libraries (`skipLibCheck: false`) stops at a name
 * such as `MediaStream`. Each type here is the browser's own where the project has it, and `unknown` where it has not.
 * Use them in what those files export; inside them the plain names are fine.
 */
export {};
