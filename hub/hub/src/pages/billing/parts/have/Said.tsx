// Words with more to say on hover; a screen reader gets it as their description. No line under them, so a list stays calm.
import type { ReactNode } from 'react';
import { useHoverTip } from '@kit/overlays/hoverTip';
import s from './facts.module.css';

export function Said({ tip, className, children }: { tip?: string | undefined; className?: string | undefined; children: ReactNode }) {
  const { on, tip: shown } = useHoverTip<HTMLSpanElement>(tip || undefined);
  return <><span {...on} className={[s.said, className].filter(Boolean).join(' ')} data-tip={tip ? '' : undefined}>{children}</span>{shown}</>;
}
