// Whether the browser says it is online now: the activity line's first connection state (a page opened offline says so at
// once, not after its first read fails). The terminal's own copy is online.web.term.ts.
export const browserOnline = (): boolean => typeof navigator === 'undefined' || navigator.onLine !== false;
