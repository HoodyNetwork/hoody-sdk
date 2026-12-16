// A terminal line wraps where it must: the text is drawn whole (the web's break hints after "/" and "." have no meaning here).
import type * as Web from './Breakable';

export const Breakable: typeof Web.Breakable = ({ text }) => <>{text}</>;
