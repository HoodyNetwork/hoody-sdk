// The Hub's frame. In a window wider than 2560 px the whole Hub (menu, top bar, page, side panels) keeps that width and stands in the
// middle, with a line on either side; in every other window it is the window, and nothing here changes a thing. The styles have the same
// frame as --hub-max, --hub-w and --hub-side (base.css; hubFrame.test.ts holds the two numbers together and every follower to them).
//   What is placed by the window's edge is placed by the frame's instead: `inset-inline-end: calc(var(--hub-side) + …)` in a style,
//   hubFrame() in a script, frameEdge() for a React Aria popover. A dark cover takes the whole window, and so does what is shown in full
//   screen (a display, a terminal, a film).
import { hostEnv } from '../core/host-env';

/** The widest the Hub gets, in px. The same as --hub-max. */
export const HUB_MAX = 2560;

/** Where the Hub stands in a window this wide: whole pixels, as --hub-side. */
export function frameIn(windowWidth: number): { left: number; right: number; width: number } {
  const width = Math.min(windowWidth, HUB_MAX);
  const left = Math.floor((windowWidth - width) / 2);
  return { left, right: left + width, width };
}

/** The Hub's own left and right edge now, in the window's pixels. */
export const hubFrame = (): { left: number; right: number; width: number } => frameIn(window.innerWidth);

/** What a popover keeps inside, for React Aria's `boundaryElement`: the frame without its top bar ([data-hub-room], which the shell draws and
 *  nobody sees), so no menu lies over the bar: it turns to the side with more room, or scrolls. A page without the shell: the frame where the
 *  window is wider, else React Aria's own default. */
export const frameEdge = (): { boundaryElement?: Element } => {
  if (hostEnv().browserPage !== true) return {};
  const room = document.querySelector('[data-hub-room]') ?? (window.innerWidth > HUB_MAX ? document.getElementById('root') : null);
  return room ? { boundaryElement: room } : {};
};
