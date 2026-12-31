import type { ReactNode } from 'react';
import s from './WithSide.module.css';

export interface WithSideProps {
  children: ReactNode;
  side?: ReactNode;
  sideLabel: string;
  /** Use the height supplied by the host, with a separate scroll area for each part. */
  sideFill?: boolean;
  /** With `sideFill`, the panel is only as high as its content, up to the host's height. */
  sideFits?: boolean;
}

export function WithSide({ children, side, sideLabel, sideFill, sideFits }: WithSideProps) {
  return (
    <div className={s.room} data-fill={sideFill || undefined} data-fits={sideFits || undefined}>
      <div className={s.grid} data-side={side != null || undefined}>
        <div className={s.main}>{children}</div>
        {side != null && <aside className={s.side} aria-label={sideLabel}>{side}</aside>}
      </div>
    </div>
  );
}
