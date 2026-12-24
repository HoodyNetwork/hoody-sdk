// The browser's online state in the terminal: not known to a terminal, so it counts as online and a failed read says so
// itself (the computer not answering).
import type * as Web from './online.web';

export const browserOnline: typeof Web.browserOnline = () => true;
