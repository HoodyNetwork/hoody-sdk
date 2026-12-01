// A last result in the terminal: the tone's own mark, then the word (worked, failed, skipped and not run yet each
// have their shape), so the column reads without colour. The web leads every result with a dot (LastPill.tsx).
import { StatusPill } from '@kit';
import type * as Web from './LastPill';

export const LastPill: typeof Web.LastPill = ({ tone, children }) => <StatusPill tone={tone}>{children}</StatusPill>;
