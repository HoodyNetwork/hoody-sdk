// The frame around New chat's no-computer state. The state says its own title, so the frame has none: a titled section
// here said the same sentence twice. The terminal draws the state without a frame (NeedsCard.term.tsx).
import { CardScope, CutFrame } from '@kit';
import type { ReactNode } from 'react';
import s from './NewChat.module.css';

export function NeedsCard({ children }: { children: ReactNode }) {
  return (
    <CutFrame innerClassName={s.needs}>
      <CardScope>{children}</CardScope>
    </CutFrame>
  );
}
