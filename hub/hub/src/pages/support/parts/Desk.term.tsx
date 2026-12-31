// The terminal has no first screen of its own: it keeps the list with its thread (view.tsx).
import type { Desk as Web } from './Desk';

export const Desk: typeof Web = ({ children }) => <>{children}</>;
