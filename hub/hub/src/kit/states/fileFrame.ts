// fileFrame.ts: the one case where a browser leaves a program's frame empty: a Hub opened from a file, in Safari's engine
// (core/frame-list.ts says why).
//
// Before the frame is made, not after: the refused frame tells the page that it has loaded, like any other. The engine is told by a
// style only it knows, not by its name; every browser on an iPhone has this engine too. Firefox takes some of its styles, so
// that one is left out by a style of its own.
import { framedByList } from '@core';

/** A saved Board has no script and asks the same in its style (pages/board/boardHtml.ts). */
const SAFARI_ENGINE = '(-webkit-hyphens:none) and (not (-moz-appearance:none))';

/** Whether this browser leaves the frame of this address empty. */
export function shutFromFile(url: string): boolean {
  if (typeof window === 'undefined' || window.location.protocol !== 'file:') return false;
  return typeof CSS !== 'undefined' && CSS.supports(SAFARI_ENGINE) && framedByList(url);
}
