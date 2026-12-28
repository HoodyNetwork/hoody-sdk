// The room a scroll bar takes from its box, measured in this browser and written on the root as --bar-room. Bars differ: the
// kit draws a thin one, Firefox draws its own, high contrast shows the system's wide one, and a bar that lies over the page
// takes no room at all. So a small box out of sight keeps a bar's room as every scroll box here does (base.css
// [data-bar-probe]), and what is left inside it says how much that is. Until it is measured base.css says 0: the text then
// stands further from the bar, never under it.

/** Called once, before anything renders. The box is watched, so the room is measured again when the browser's zoom, its bars
 *  or high contrast change. Returns what ends it. Self-contained: a browser check runs it in a page of its own. */
export function startBarRoom(): () => void {
  const probe = document.createElement('div');
  const inside = document.createElement('div');
  probe.setAttribute('data-bar-probe', '');
  probe.setAttribute('aria-hidden', 'true');
  probe.append(inside);
  document.body.append(probe);
  let said = '';
  const measure = (): void => {
    const whole = probe.getBoundingClientRect().width;
    // Not drawn (the passcode lock hides the page): what was measured before stands.
    if (whole === 0) return;
    const room = `${Math.max(0, Math.round((whole - inside.getBoundingClientRect().width) * 100) / 100)}px`;
    if (room === said) return;
    said = room;
    document.documentElement.style.setProperty('--bar-room', room);
  };
  measure();
  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
  watch?.observe(inside);
  return () => {
    watch?.disconnect();
    probe.remove();
    document.documentElement.style.removeProperty('--bar-room');
  };
}
