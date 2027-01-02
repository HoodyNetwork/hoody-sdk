// The room a scroll bar takes from its box, measured in this browser and written on the root. Bars differ: the kit draws a thin
// one, Firefox draws its own, high contrast shows the system's wide one, and a bar that lies over the page takes no room at all.
// Two small boxes out of sight (base.css [data-bar-probe]); what is left inside each says how much that is:
//   --bar-room  what a box keeps free before it scrolls, as every scroll box here does
//   --bar-own   what a bar takes while it stands there. The same in Chromium and Firefox; Safari keeps nothing free for the
//               kit's own bar, which takes its room all the same.
// Until it is measured base.css says 0: the text then stands further from the bar, never under it.

/** Called once, before anything renders. The boxes are watched, so the room is measured again when the browser's zoom, its bars
 *  or high contrast change. Returns what ends it. Self-contained: a browser check runs it in a page of its own. */
export function startBarRoom(): () => void {
  const root = document.documentElement;
  const ends = ([['kept', '--bar-room'], ['own', '--bar-own']] as const).map(([kind, name]) => {
    const probe = document.createElement('div');
    const inside = document.createElement('div');
    probe.setAttribute('data-bar-probe', kind);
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
      root.style.setProperty(name, room);
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(inside);
    return () => {
      watch?.disconnect();
      probe.remove();
      root.style.removeProperty(name);
    };
  });
  return () => { for (const end of ends) end(); };
}
