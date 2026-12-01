// The page body's stack: the writes' outcomes, then the state's blocks, with the kit's spacing between them. Its .term
// sibling spaces them by the terminal's height.
import { Stack } from '@kit';
import type { ReactNode } from 'react';

export function PageStack({ children }: { children: ReactNode }) {
  return <Stack gap={6}>{children}</Stack>;
}
