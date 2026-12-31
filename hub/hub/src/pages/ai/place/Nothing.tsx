// A list with nothing in it yet: our drawing, what the thing is good for with an example, and the button that makes the first one.
import type { ReactNode } from 'react';
import { EmptyScene } from '@kit/look';
import s from './place.module.css';

export interface NothingProps {
  scene: Parameters<typeof EmptyScene>[0]['scene'];
  title: string;
  body: ReactNode;
  action?: ReactNode;
  /** Other ways to the first one, quiet, under the button. */
  more?: ReactNode;
  hint?: ReactNode;
}

export function Nothing({ scene, title, body, action, more, hint }: NothingProps) {
  return (
    <div className={s.nothing}>
      <EmptyScene scene={scene} title={title} why={body} action={action} />
      {more && <div className={s.nothingMore}>{more}</div>}
      {hint && <p className={s.nothingHint}>{hint}</p>}
    </div>
  );
}
