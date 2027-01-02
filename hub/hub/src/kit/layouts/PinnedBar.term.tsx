// The terminal's lists scroll inside themselves: what stands over them never moves.
import type { ReactNode } from 'react';
import type * as Web from './PinnedBar';

export const pinScope: typeof Web.pinScope = '';
export const PinnedBar: typeof Web.PinnedBar = ({ children }: { children: ReactNode }) => <>{children}</>;
