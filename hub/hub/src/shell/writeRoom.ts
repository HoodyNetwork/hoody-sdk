// While somebody writes in a message box on a phone, the whole shell stands in the part of the window the keyboard leaves free.

/** Less than this is a browser's own bar that comes or goes, no keyboard. */
const KEYBOARD_MIN = 120;
const FIELD = 'textarea, input, [contenteditable="true"], [role="textbox"]';

/** A phone's keyboard lies over the page and tells it nothing: only the visual viewport gets smaller, and the browser moves the
 *  page up until the written line shows, with the box's buttons under the keys and the page's head outside. The shell follows
 *  that viewport instead (AppShell.module.css, data-hub-writing), without the bottom bar. Only for a message box: a form's page
 *  and the Feed's cards have their own answer (ListDetailPage, feed/room.ts), a window too (usePanelViewport).
 *  Android can make the whole window lower instead: then the keyboard is what the window lost since it was tallest at this width.
 *  Only under a finger, a window made lower with a mouse has no keyboard. */
export function followKeyboard(shell: HTMLElement): () => void {
  const view = window.visualViewport;
  if (!view) return () => {};
  const finger = window.matchMedia('(pointer: coarse)');
  let wide = window.innerWidth;
  let tall = window.innerHeight;
  let frame = 0;
  const end = () => {
    cancelAnimationFrame(frame);
    shell.removeAttribute('data-hub-writing');
    shell.style.removeProperty('--write-h');
    shell.style.removeProperty('--write-top');
  };
  const look = () => {
    const writing = shell.hasAttribute('data-hub-writing');
    // Pinched larger, the viewport is small without any keyboard: what stands stays as it is.
    if (view.scale > 1) return;
    // Turned, the phone starts a new measure.
    tall = finger.matches && window.innerWidth === wide ? Math.max(tall, window.innerHeight) : window.innerHeight;
    wide = window.innerWidth;
    if (tall - view.height < KEYBOARD_MIN) { if (writing) end(); return; }
    const at = document.activeElement;
    const box = at && shell.contains(at) ? at.closest('[data-message-box]') : null;
    // On a button, or nowhere, while the keyboard still goes: nothing moves from under the finger.
    if (!box) { if (writing && at?.matches(FIELD)) end(); return; }
    const height = `${view.height}px`;
    const lower = shell.style.getPropertyValue('--write-h') !== height;
    shell.setAttribute('data-hub-writing', '');
    shell.style.setProperty('--write-h', height);
    shell.style.setProperty('--write-top', `${view.offsetTop}px`);
    if (!lower) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest' }));
  };
  view.addEventListener('resize', look);
  view.addEventListener('scroll', look);
  shell.addEventListener('focusin', look);
  return () => {
    view.removeEventListener('resize', look);
    view.removeEventListener('scroll', look);
    shell.removeEventListener('focusin', look);
    end();
  };
}
