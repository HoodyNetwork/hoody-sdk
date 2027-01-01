// The keyboard stays where a person types. A note, a terminal, a desktop or a web page in a frame can finish loading at any moment and
// focus something of its own: Firefox (162) and Chromium 153 let it, and all that is typed from then on goes there. The Hub cannot
// forbid it, so it takes the keyboard back at once, for every frame on every page: no page does this by itself.
// It never takes back what the person or the Hub gave away:
//   - any key that is not writing (Enter, Tab, Escape, a shortcut) or a press on the page ends it until the next letter;
//   - a press inside a frame is not seen here, only that the frame has the focus. A hand needs a moment from the keys to the mouse:
//     within PRESS_MS of a letter it was no press. Up to PAUSE_MS it was none either, unless the pointer is on that frame, or the
//     device is worked by touch, where nothing says so.
// A screen reader or voice control that enters a frame so soon after a letter looks the same and is taken back too; a little later it stays.

const PRESS_MS = 400;
const PAUSE_MS = 3_000;

const WRITES = 'textarea, input, [contenteditable]:not([contenteditable="false"])';
const EDITS = new Set(['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Shift', 'Dead', 'Process', 'Unidentified']);

/** A letter, or a key that corrects the text. AltGr (ctrl and alt on Windows) and Option on a Mac type signs: @, €, {, ł. A shortcut with
 *  alt has the plain letter or digit of its key, and some systems call that AltGraph too: the sign decides, not the modifier. */
const writing = (e: KeyboardEvent): boolean =>
  e.isComposing || EDITS.has(e.key) || (e.key.length === 1 && !e.metaKey && (e.altKey ? !/^[a-z0-9]$/i.test(e.key) : !e.ctrlKey));

export function installTypingStays(): () => void {
  let field: HTMLElement | null = null;
  let last = 0;
  // A sign typed with ctrl and alt may be a shortcut too: Option makes ∫ of the B in Ctrl+Option+B on a Mac. Whoever ran it claimed the key.
  let sign: KeyboardEvent | null = null;

  const end = () => { field = null; };
  const giveBack = () => {
    const at = document.activeElement;
    if (!field) return;
    const paused = performance.now() - last;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    // On its way into a frame the focus is nowhere for a moment in Firefox (about 50 ms were seen), and letters typed then are lost.
    // Not with touch: Done on a phone's keyboard leaves it nowhere too.
    const nowhere = at === document.body && paused <= PRESS_MS && !touch;
    const frame = at instanceof HTMLIFrameElement ? at : null;
    if (!nowhere && !frame) return;
    if (sign?.defaultPrevented) { end(); return; }
    if (paused > PAUSE_MS || !field.isConnected || (paused > PRESS_MS && (frame?.matches(':hover') || touch))) { end(); return; }
    const text = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field : null;
    const from = text?.selectionStart ?? null, to = text?.selectionEnd ?? null;
    // Chromium leaves the keys with the frame unless it lets go first.
    frame?.blur();
    field.focus({ preventScroll: true });
    // A field that selects all its text when it gets the focus (an address line) would lose it to the next letter.
    if (text && from !== null && to !== null) text.setSelectionRange(from, to);
  };
  const onKey = (e: KeyboardEvent) => {
    // The next letter is faster than the timeout: with the field focused now, the browser still writes it there.
    if (e.target === document.body && writing(e)) giveBack();
    const back = e.target === document.body && field !== null && document.activeElement === field;
    // It keeps the body as its target, so to the Hub's own keys ("/", "?") it would not look typed.
    if (back && !e.ctrlKey && !e.altKey) e.stopImmediatePropagation();
    const at = back ? field : e.target;
    if (!writing(e) || !(at instanceof HTMLElement) || !at.matches(WRITES)) { end(); return; }
    field = at;
    last = performance.now();
    sign = e.ctrlKey && e.altKey ? e : null;
  };
  // Not inside the event: the browser is still moving the focus, and what is set there does not hold.
  const onBlur = () => { if (field) setTimeout(giveBack, 0); };

  window.addEventListener('keydown', onKey, true);
  window.addEventListener('pointerdown', end, true);
  window.addEventListener('blur', onBlur, true);
  return () => {
    end();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pointerdown', end, true);
    window.removeEventListener('blur', onBlur, true);
  };
}
