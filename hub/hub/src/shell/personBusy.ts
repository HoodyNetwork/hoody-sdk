// Whether the person is in the middle of something a page that changes by itself would take away: an open dialog, drawer or
// menu, or text typed into a field of the page. The terminal has its own (personBusy.term.ts).
import { overlayOpen, typing } from './keygate';

function busyNow(): boolean {
  if (overlayOpen()) return true;
  const el = document.activeElement;
  // Only a field of the page itself: the shell's own (Ask, the search) stay when the page changes.
  if (!(el instanceof HTMLElement) || !typing(el) || !el.closest('#hub-main')) return false;
  // A switch, a checkbox and a radio are inputs too, but hold no typed text (their value is always "on").
  if (el instanceof HTMLInputElement && /^(checkbox|radio|button|submit|reset|range|color|file|image)$/.test(el.type)) return false;
  // An empty field holds nothing to lose: a page that puts the cursor in its search would wait without end.
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value !== '' : el instanceof HTMLSelectElement || (el.textContent ?? '') !== '';
}

/** A function that answers it at the time of the call (one identity for the life of the caller). */
export function usePersonBusy(): () => boolean {
  return busyNow;
}

/** The same for an open dialog, drawer or menu alone, whatever is typed into the page. */
export function useLayerOpen(): () => boolean {
  return overlayOpen;
}
