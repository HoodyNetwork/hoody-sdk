// drawn: when something is on the screen, not when it was made. A slow machine, or a slow line, can show a request long after the page
// has made it; what counts from the moment the person can see it (kit/agent/GateCard.term.tsx, useGateArm.term.ts) asks here.
import type { useRenderer } from './engine';

type Renderer = Pick<ReturnType<typeof useRenderer>, 'addPostProcessFn' | 'removePostProcessFn' | 'on' | 'off' | 'requestRender'>;

/** A frame that did not reach the terminal is asked for again after this long: a page where nothing else moves would draw none. */
export const AGAIN_MS = 250;

/** Runs `then` once, when a frame painted after this call has reached the terminal. Returns how to call it off. The step after a paint
 *  marks a frame that was painted since; the renderer's "frame" event comes only for one that was written out. A frame painted before the
 *  call and written out after it does not count. One that is never written out is not waited for alone: the next one does as well.
 *  `then` comes one turn after the frame: what was typed or clicked before it, and waited while the program stood still, is read first. */
export function onceDrawn(renderer: Renderer, then: () => void): () => void {
  let painted = false;
  let turn: ReturnType<typeof setTimeout> | undefined;
  const paint = (): void => { painted = true; };
  const deaf = (): void => { clearInterval(again); renderer.removePostProcessFn(paint); renderer.off('frame', written); };
  const written = (): void => { if (painted) { deaf(); turn = setTimeout(then, 0); } };
  const again = setInterval(() => { renderer.requestRender(); }, AGAIN_MS);
  // A card that waits for its frame does not keep the program from ending.
  again.unref?.();
  const stop = (): void => { deaf(); clearTimeout(turn); };
  renderer.addPostProcessFn(paint);
  renderer.on('frame', written);
  renderer.requestRender();
  return stop;
}
