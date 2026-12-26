// The keys of a list of radios where a choice starts something (a sign-in): the arrow keys only move the focus, and Enter chooses as
// Space does. A radio group of its own chooses as it moves. For `onKeyDownCapture` on the box around the radios, in a browser; the
// terminal's group does the same by its `arrowsMove`.
import type { KeyboardEvent } from 'react';

export function radiosMoveOnly(e: KeyboardEvent<HTMLElement>): void {
  const at = e.target;
  if (!(at instanceof HTMLInputElement) || at.type !== 'radio') return;
  const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
  if (step !== 0) {
    e.preventDefault();
    // The group around it would choose the next one.
    e.stopPropagation();
    const all = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>('input[type="radio"]:not(:disabled)'));
    all[(all.indexOf(at) + step + all.length) % all.length]?.focus();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    // The card around a radio takes Enter as a press of its own: it would be pressed twice.
    e.stopPropagation();
    at.click();
  }
}
