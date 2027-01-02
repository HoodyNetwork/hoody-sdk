// The panel viewport hook tracks usable space when a mobile keyboard opens.
import { useLayoutEffect, useRef } from 'react';

/** A keyboard can pan and shrink the visible window without resizing the layout viewport.
 * Follow that window, leaving pinch zoom alone. Only the panel's own body scrolls. */
export function usePanelViewport(open: boolean, heightVar: '--panel-vv-h' | '--drawer-vv-h' = '--panel-vv-h') {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    const viewport = window.visualViewport;
    if (!open || !viewport || !panel) return;
    const reset = () => {
      panel.removeAttribute('data-panel-short');
      panel.removeAttribute('data-panel-keyboard');
      panel.style.removeProperty(heightVar);
      panel.style.removeProperty('--panel-vv-top');
    };
    let last = window.innerHeight;
    // The field one types in stays in sight: the panel gets shorter after the browser has scrolled to it.
    const keepField = () => {
      const shorter = viewport.height < last - 1;
      last = viewport.height;
      if (!shorter) return;
      requestAnimationFrame(() => {
        const field = document.activeElement;
        if (field instanceof HTMLElement && panel.contains(field) && field.matches('input, textarea, [contenteditable="true"]')) field.scrollIntoView({ block: 'nearest' });
      });
    };
    const fit = () => {
      // Zoomed in while the keyboard is open: the panel stays where it is, above the keys.
      if (viewport.scale > 1 && panel.hasAttribute('data-panel-keyboard')) return;
      if (viewport.scale > 1 || viewport.height >= window.innerHeight - 1) { last = viewport.height; return reset(); }
      panel.setAttribute('data-panel-keyboard', '');
      panel.toggleAttribute('data-panel-short', viewport.height <= 650);
      panel.style.setProperty(heightVar, viewport.height + 'px');
      panel.style.setProperty('--panel-vv-top', viewport.offsetTop + 'px');
      keepField();
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
      reset();
    };
  }, [open, heightVar]);
  // The tallest a phone's sheet was since it opened: it keeps that height while its contents change (PhoneSheet.module.css), also
  // while a question stands over it and while it slides out. The next opening starts anew.
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!open || !panel || typeof ResizeObserver === 'undefined') return;
    panel.style.removeProperty('--sheet-seen');
    let tallest = 0;
    let wide = window.innerWidth;
    const measure = () => {
      if (window.innerWidth !== wide) {
        wide = window.innerWidth;
        tallest = 0;
        panel.style.removeProperty('--sheet-seen');
      }
      // A skeleton's height is a guess at contents still being read: it is not kept. Nor is the room at the foot that a toast has for now
      // (Toast.tsx giveRoom).
      if (panel.style.paddingBlockEnd !== '' || panel.hasAttribute('data-panel-keyboard') || panel.offsetHeight <= tallest || panel.querySelector('[data-skeleton]')) return;
      tallest = panel.offsetHeight;
      panel.style.setProperty('--sheet-seen', `${tallest}px`);
    };
    const footOf = () => panel.querySelector('[data-drawer-body] [data-form-foot]');
    let foot = footOf();
    // Whether a body with a form's own foot scrolls (Drawer.module.css): the foot runs to the window's edge only while there is no
    // bar. What stands in the body is as wide either way, so nothing moves when the bar comes, and one answer never undoes the other.
    // Only a window that has such a foot, or had one a moment ago, is measured.
    const bar = () => {
      const body = foot ? foot.closest('[data-drawer-body]') : panel.querySelector('[data-body-scrolls]');
      body?.toggleAttribute('data-body-scrolls', foot !== null && body.scrollHeight > body.clientHeight);
    };
    const grown = new ResizeObserver(() => { measure(); bar(); });
    let parts: readonly Element[] = [];
    // The body's own box stands still while what is in it grows past it, and gets lower when the header grows: both are watched.
    const watchParts = () => {
      const body = foot?.closest('[data-drawer-body]');
      const now = body ? [body, ...body.children] : [];
      for (const x of parts) if (!now.includes(x)) grown.unobserve(x);
      for (const x of now) if (!parts.includes(x)) grown.observe(x);
      parts = now;
    };
    grown.observe(panel);
    watchParts();
    bar();
    // A step whose form brings its own foot in the body starts anew too: as tall as the step before, the sheet would show
    // that foot in its middle. A foot that comes by itself, under a form that stood there already (the first change of it), is no step.
    const stepped = new MutationObserver((changes) => {
      const now = footOf();
      if (now !== foot) {
        foot = now;
        bar(); // before the height is read below: the room for a bar may change how lines wrap
        const withForm = (n: Node) => n !== now && n.contains(now) && n.textContent !== now?.textContent;
        if (now && changes.some((c) => [...c.addedNodes].some(withForm))) {
          tallest = 0;
          panel.style.removeProperty('--sheet-seen');
          // Measured here: a step just as tall as the one before changes no size, so nobody else would.
          measure();
        }
      }
      watchParts();
      bar();
    });
    stepped.observe(panel, { childList: true, subtree: true });
    return () => {
      grown.disconnect();
      stepped.disconnect();
    };
  }, [open]);
  return ref;
}
