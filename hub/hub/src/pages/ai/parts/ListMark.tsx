// The sign at the start of a chat's row: what kind of chat it is, with a dot while it needs the person or works.
import { PixelSign } from '@kit';
import type { ComponentProps } from 'react';
import s from './Pane.module.css';

export function ListMark({ sign, state, label }: { sign: ComponentProps<typeof PixelSign>['name']; state: 'needs' | 'running' | null; label?: string }) {
  if (state === null) return <PixelSign name={sign} />;
  return (
    <span className={s.lead} role="img" aria-label={label}>
      <PixelSign name={sign} />
      <span className={state === 'needs' ? s.leadNeeds : s.leadRuns} aria-hidden="true" />
    </span>
  );
}
