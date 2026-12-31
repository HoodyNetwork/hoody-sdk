// A computer's desktop as a sample, for the wide examples of ServerPitch: the wallpaper our computers have and windows with a few
// lines of a terminal or of code on it (sampleScreens.ts). Decorative: what the sample shows is said in words beside it.
import { Wallpaper } from '@kit';
import type { ReactNode } from 'react';
import s from './Desk.module.css';
import type { Screen } from './sampleScreens';

/** `off`: the computer is stopped, so the picture is nearly out and no window is open.
 *  `sky`: only the upper part of the wallpaper, where the windows would leave no more than scraps of the Bot on it. */
export function Desk({ off = false, sky = false, children }: { off?: boolean; sky?: boolean; children?: ReactNode }) {
  return (
    <div className={s.desk} data-sky={sky ? '' : undefined} aria-hidden="true">
      <Wallpaper tone={off ? 'off' : 'rest'} />
      {!off && <div className={s.windows}>{children}</div>}
    </div>
  );
}

/** `second`: shown only where the desktop has the width for two windows side by side. */
export function DeskWindow({ screen, second = false }: { screen: Screen; second?: boolean }) {
  return (
    <div className={s.window} data-second={second ? '' : undefined}>
      <div className={s.bar}>{screen.name}</div>
      <pre className={s.lines} dir="ltr">
        {screen.lines.map((l, i) => (typeof l === 'string' ? <span key={i}>{l}</span> : <span key={i} data-tone={l[0]}>{l[1]}</span>))}
      </pre>
    </div>
  );
}
