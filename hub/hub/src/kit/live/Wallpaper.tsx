// The desktop's own wallpaper, behind every place that shows a computer's screen and has no picture of it: a screen that waits, not
// a hole. It is the picture our computers really have (container-scripts/vendor/hoody-wallpaper, set for XFCE by setup-desktop.sh),
// made small. Its parent is positioned; what stands on it stands above it.
import w from './Wallpaper.module.css';

export interface WallpaperProps {
  /** 'rest': it waits for a press. 'off': the computer is off or does not answer, so the picture is nearly out.
   *  'under': bare words stand on it, so it is dark enough for them everywhere. */
  tone?: 'rest' | 'off' | 'under';
  /** The desktop's bar along the upper edge; left out where the screen is only a small sign. */
  bar?: boolean;
}

export function Wallpaper({ tone = 'rest', bar = false }: WallpaperProps) {
  return <span className={w.wall} data-tone={tone} data-bar={bar ? '' : undefined} aria-hidden="true" />;
}
