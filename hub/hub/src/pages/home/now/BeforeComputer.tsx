// Home before the first computer, in the same form: the first steps and how the server stands, what one can do meanwhile beside them, and
// how Hoody fits together in one row under both.
import { cx } from '@kit';
import type { ReactNode } from 'react';
import s from './now.module.css';

/** `late` loads after the page, so it stays the last in order: on a wide page it stands beside the steps, where nothing is under it. */
export function BeforeComputer({ setup, needs, fits, late }: { setup: ReactNode; needs: ReactNode; fits: ReactNode; late: ReactNode }) {
  return (
    <div className={cx(s.now, s.before)}>
      <div className={s.stack}>{setup}{needs}</div>
      <div className={s.fits}>{fits}</div>
      <div className={s.meanwhile}>{late}</div>
    </div>
  );
}
