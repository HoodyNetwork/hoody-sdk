// The light under the pointer on the picture behind the page (BandLight.tsx draws its box): the band the mouse rests on
// shows its marks, or its word, in light yellow. Work happens once per frame and never renders React; a layer is one
// element, cut to its band by a mask, and is removed when it has faded.
import { motionOff } from '@kit/perf';
import { bandAt } from './bandLight.pure';

/** Over one of these the light is out, whatever its ground. */
const CONTROL = 'a, button, input, select, textarea, label, summary, iframe, [role="button"], [role="link"], [contenteditable="true"], [tabindex="0"]';
/** When a layer that went out has faded for sure (AppShell.module.css .band: 800 ms). */
const FADED_MS = 900;
/** The most layers at once: the lit one and those still fading. */
export const MOST_LAYERS = 6;

/** An element with a ground, a picture or a frame of its own: a card, a plate, a chip. */
function isSurface(el: Element): boolean {
  const c = getComputedStyle(el);
  if (c.backgroundColor && c.backgroundColor !== 'transparent' && !/[,/] ?0\)$/.test(c.backgroundColor)) return true;
  if (c.backgroundImage && c.backgroundImage !== 'none') return true;
  return parseFloat(c.borderTopWidth) > 0 && parseFloat(c.borderBottomWidth) > 0;
}

/** Whether an element shows the bare background of `area`. Each element's styles are read once (`known`). */
function isBare(el: Element, area: HTMLElement, known: WeakMap<Element, boolean>): boolean {
  if (!area.contains(el)) return false;
  const seen: Element[] = [];
  let bare = true;
  for (let at: Element | null = el; at && at !== area; at = at.parentElement) {
    const before = known.get(at);
    if (before !== undefined) {
      bare = before;
      break;
    }
    seen.push(at);
    if (at.matches(CONTROL) || isSurface(at)) {
      bare = false;
      break;
    }
  }
  for (const s of seen) known.set(s, bare);
  return bare;
}

interface Layer {
  id: number;
  el: HTMLElement;
  gone: number;
}

/** Follows the mouse over `area` (the content area) and lights its bands in `host`. Returns the clean-up. */
export function followPointer(area: HTMLElement, host: HTMLElement, css: { band: string; on: string }): () => void {
  let known = new WeakMap<Element, boolean>();
  const layers: Layer[] = [];
  let lit: Layer | null = null;
  let under: Element | null = null;
  let look = false;
  let x = 0;
  let y = 0;
  let frame = 0;

  const drop = (layer: Layer) => {
    window.clearTimeout(layer.gone);
    layer.el.remove();
    layers.splice(layers.indexOf(layer), 1);
  };
  const off = () => {
    const layer = lit;
    lit = null;
    if (!layer) return;
    if (motionOff()) return drop(layer);
    layer.el.classList.remove(css.on);
    layer.gone = window.setTimeout(() => drop(layer), FADED_MS);
  };
  const light = (id: number): Layer => {
    off();
    let layer = layers.find((l) => l.id === id);
    if (layer) window.clearTimeout(layer.gone);
    else {
      if (layers.length >= MOST_LAYERS) drop(layers[0]!);
      layer = { id, el: document.createElement('span'), gone: 0 };
      layer.el.className = css.band;
      layers.push(layer);
      host.append(layer.el);
      // Drawn dark once, so that the light fades in.
      void layer.el.offsetWidth;
    }
    layer.el.classList.add(css.on);
    lit = layer;
    return layer;
  };

  const draw = () => {
    frame = 0;
    if (look && under) under = document.elementFromPoint(x, y);
    look = false;
    if (!under || !isBare(under, area, known)) return off();
    const box = area.getBoundingClientRect();
    const px = x - box.left - area.clientLeft;
    const py = y - box.top - area.clientTop;
    if (px < 0 || py < 0 || px >= area.clientWidth || py >= area.clientHeight) return off();
    const band = bandAt(px, py + area.scrollTop, area.clientWidth);
    const { el } = lit?.id === band.id ? lit : light(band.id);
    el.style.setProperty('--from', String(band.from));
    el.style.setProperty('--to', String(band.to));
    // Down to the end of what the page shows, never past it: the light adds nothing to scroll.
    let end = area.clientHeight;
    for (const child of area.children) if (child !== host) end = Math.max(end, child.getBoundingClientRect().bottom - box.top - area.clientTop + area.scrollTop);
    host.style.setProperty('--light-h', String(Math.floor(end)));
  };
  const soon = () => {
    if (!frame) frame = window.requestAnimationFrame(draw);
  };

  const move = (e: PointerEvent) => {
    under = e.pointerType === 'mouse' ? (e.target as Element) : null;
    x = e.clientX;
    y = e.clientY;
    soon();
  };
  const leave = () => {
    under = null;
    soon();
  };
  // The page moved or changed under a mouse that rests.
  const again = () => {
    look = true;
    if (under) soon();
  };
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    known = new WeakMap();
    again();
  });
  sizes?.observe(area);
  for (const child of area.children) if (child !== host) sizes?.observe(child);
  area.addEventListener('pointermove', move, { passive: true });
  area.addEventListener('pointerleave', leave, { passive: true });
  // Also a scroll inside the page (the first screen scrolls in a box of its own): that event does not bubble.
  area.addEventListener('scroll', again, { passive: true, capture: true });
  window.addEventListener('blur', leave);

  return () => {
    window.cancelAnimationFrame(frame);
    sizes?.disconnect();
    area.removeEventListener('pointermove', move);
    area.removeEventListener('pointerleave', leave);
    area.removeEventListener('scroll', again, { capture: true });
    window.removeEventListener('blur', leave);
    for (const layer of [...layers]) drop(layer);
  };
}
