// A computer's screen that shows nothing now, outside the Hub's frame for live views (LiveView has the same inside): the desktop's
// wallpaper, and on it a plate with the words and the one way on. A place shorter than its words scrolls them, not the picture.
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { Wallpaper, type WallpaperProps } from './Wallpaper';
import w from './Wallpaper.module.css';

export interface WaitingScreenProps {
  tone?: WallpaperProps['tone'];
  className?: string | undefined;
  children: ReactNode;
}

export function WaitingScreen({ tone = 'off', className, children }: WaitingScreenProps) {
  return (
    <div className={cx(w.waiting, className)}>
      <Wallpaper bar tone={tone} />
      <div className={w.room}><div className={w.plate}>{children}</div></div>
    </div>
  );
}
