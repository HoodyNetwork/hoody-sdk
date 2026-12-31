// Playwright helper for the focus ring: a ring drawn round a control may not be cut off by a box the control stands in
// (overflow, contain, clip-path). It reads boxes and styles, so it also finds a ring that is only a pixel short.
import type { Page } from '@playwright/test';

/** One control whose ring is cut. */
export interface CutRing {
  /** Its name, or its tag, at most 50 characters. */
  control: string;
  /** How far the ring stands out from the box that draws it, in CSS pixels. */
  ring: number;
  /** Each side that is cut, by which box ("DataTable.scroll": the style sheet and its class). */
  cut: { side: string; px: number; by: string }[];
}

export interface RingReading {
  /** How many controls drew a ring that stands out. None at all means that nothing was read. */
  read: number;
  cut: CutRing[];
}

/**
 * Focuses every control under `root` (and not under `skip`) that can be seen, one after another, and compares its ring with the
 * boxes round it. It runs inside the page, so it uses nothing from outside itself.
 *
 * The ring is what an outline or a spread shadow adds with the focus, on the control, on a box round it or on a part beside it (a
 * choice draws it on its label). A box that scrolls is read with the control brought to its middle: at the end of its way a ring
 * that has no room is cut for good. Not read: the slant of a cut corner, and a part that lies over the ring.
 */
export async function readRings({ root, skip }: { root: string; skip?: string }): Promise<RingReading> {
  const FOCUSABLE = 'a[href], button, input:not([type=hidden]), textarea, select, summary, [tabindex], [contenteditable=true]';
  const px = (v: string): number => Number.parseFloat(v) || 0;
  const round = (v: number): number => Math.round(v * 10) / 10;
  // The state a control writes on itself with the focus (data-focus-visible) is there a frame later, not at once.
  const frame = (): Promise<void> => new Promise((done) => { setTimeout(() => requestAnimationFrame(() => done()), 0); });
  /** How far an outline or a spread shadow stands out. */
  const reach = (s: CSSStyleDeclaration): number => {
    let out = s.outlineStyle === 'none' ? 0 : px(s.outlineWidth) + px(s.outlineOffset);
    for (const part of s.boxShadow === 'none' ? [] : s.boxShadow.split(/,(?![^(]*\))/)) {
      if (part.includes('inset')) continue;
      const [x = 0, y = 0, blur = 0, spread = 0] = (part.replace(/[a-z-]+\([^)]*\)/g, '').match(/-?[\d.]+px/g) ?? []).map(px);
      if (x === 0 && y === 0 && blur === 0) out = Math.max(out, spread);
    }
    return out;
  };
  // What a placed box is placed in: it cuts that box, and the boxes between the two do not.
  const holdsFixed = (s: CSSStyleDeclaration): boolean => s.transform !== 'none' || s.translate !== 'none' || s.scale !== 'none' || s.rotate !== 'none' || s.perspective !== 'none'
    || s.filter !== 'none' || (s.backdropFilter || 'none') !== 'none' || /transform|filter|perspective/.test(s.willChange) || /layout|paint|strict|content/.test(s.contain);
  const holdsAbsolute = (s: CSSStyleDeclaration): boolean => s.position !== 'static' || holdsFixed(s);
  type Edges = Readonly<Record<'left' | 'top' | 'right' | 'bottom', number>>;
  /** Where a placed pseudo-element of a box stands: its insets count from the box it is placed in, and may reach out of it. */
  const partBox = (e: Element, s: CSSStyleDeclaration): Edges => {
    let at = e;
    while (at.parentElement && !holdsAbsolute(getComputedStyle(at))) at = at.parentElement;
    const g = at.getBoundingClientRect();
    const left = g.left + at.clientLeft, top = g.top + at.clientTop;
    return { left: left + px(s.left), top: top + px(s.top), right: left + (at.clientWidth || g.width) - px(s.right), bottom: top + (at.clientHeight || g.height) - px(s.bottom) };
  };
  /** Faded out whole, as the real input of a choice laid over its card is. Asked at rest and with the focus: some come only with it. */
  const faded = (e: Element): boolean => {
    for (let up: Element | null = e; up; up = up.parentElement) if (px(getComputedStyle(up).opacity) === 0) return true;
    return false;
  };
  /** The ring of a box, the box it stands round, and whether a placed pseudo-element of it draws it. */
  const drawn = (e: Element): { ring: number; box: Edges; inside: boolean } => {
    let best = { ring: 0, box: e.getBoundingClientRect() as Edges, inside: false };
    if (faded(e)) return best;
    best.ring = reach(getComputedStyle(e));
    for (const p of ['::before', '::after']) {
      const s = getComputedStyle(e, p);
      if (s.content === 'none' || s.position !== 'absolute' || px(s.opacity) === 0) continue;
      const ring = reach(s);
      if (ring > best.ring) best = { ring, box: partBox(e, s), inside: true };
    }
    return best;
  };
  /** In a text for screen readers, as the real input of a switch, a tick or a choice is: nobody sees a ring there. */
  const unseen = (e: Element): boolean => {
    for (let up: Element | null = e; up; up = up.parentElement) if (/^inset\(50%/.test(getComputedStyle(up).clipPath)) return true;
    return false;
  };
  const nameOf = (e: Element): string => (e.getAttribute('aria-label') || (e as HTMLInputElement).placeholder || e.textContent?.trim() || (e as HTMLInputElement).labels?.[0]?.textContent?.trim() || e.getAttribute('name') || e.tagName).replace(/\s+/g, ' ').slice(0, 50);
  const classOf = (e: Element): string => {
    const first = (e.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)[0] ?? e.tagName.toLowerCase();
    const parts = /^(.+?)-module_{1,2}(.+?)_[A-Za-z0-9_-]{5,6}$/.exec(first);
    return parts ? `${parts[1]!}.${parts[2]!}` : first;
  };
  const near = (e: Element): Element[] => {
    const list: Element[] = [e];
    for (let up = e.parentElement, i = 0; up && i < 4; up = up.parentElement, i++) list.push(up);
    const beside = e.closest('label') ?? e.parentElement;
    if (beside) list.push(...[...beside.querySelectorAll('*')].slice(0, 40));
    return [...new Set(list)].filter((x) => !unseen(x));
  };

  const still = document.createElement('style');
  still.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }';
  document.head.append(still);
  const out: RingReading = { read: 0, cut: [] };
  try {
    const usable = (x: Element): boolean => x.isConnected && !x.matches(':disabled') && !x.closest('[inert]') && x.checkVisibility({ visibilityProperty: true });
    const all = [...document.querySelectorAll<HTMLElement>(`${root} :is(${FOCUSABLE})`)];
    for (const el of all) {
      if ((skip && el.closest(skip)) || !usable(el)) continue;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      (document.activeElement as HTMLElement | null)?.blur();
      await frame();
      // A window takes a lost focus back to one of its controls. Is it this one, the focus waits on another while this one is read at rest.
      if (document.activeElement === el) {
        all.find((x) => x !== el && !x.contains(el) && !el.contains(x) && usable(x))?.focus({ preventScroll: true });
        await frame();
      }
      const list = near(el);
      const rest = list.map((e) => drawn(e).ring);
      el.focus({ preventScroll: true });
      await frame();
      if (document.activeElement !== el) continue;
      let ringed: Element | null = null, ring = 0, inside = false, a: Edges = { left: 0, top: 0, right: 0, bottom: 0 };
      list.forEach((e, i) => {
        const now = drawn(e);
        if (now.ring > rest[i]! && now.ring > ring) { ring = now.ring; ringed = e; inside = now.inside; a = now.box; }
      });
      if (!ringed || ring <= 0) continue;
      const from: Element = ringed;
      if (a.right - a.left < 2 || a.bottom - a.top < 2) continue;
      out.read += 1;
      const cut: CutRing['cut'] = [];
      let place = inside ? 'absolute' : 'static';
      // The box itself first: its clip-path cuts its own ring, its overflow only the one a part placed in it draws.
      for (let e: Element | null = from; e && e !== document.documentElement; e = e.parentElement) {
        const self = e === from;
        const s = getComputedStyle(e);
        const free = place === 'fixed' ? !holdsFixed(s) : place === 'absolute' && !holdsAbsolute(s);
        const boxed = !free && (!self || inside);
        const paint = boxed && /paint|strict|content/.test(s.contain);
        const shape = s.clipPath !== 'none';
        const inset = /^inset\(([^)]*)\)/.exec(s.clipPath)?.[1]?.split(' round ')[0]!.trim().split(/\s+/);
        const g = e.getBoundingClientRect();
        const margin = s.overflowX === 'clip' && s.overflowY === 'clip' ? px(s.getPropertyValue('overflow-clip-margin').match(/[\d.]+px/)?.[0] ?? '') : 0;
        const [t = '0', r = t, b = t, l = r] = inset ?? [];
        const sides: [string, boolean, number, number][] = [
          ['left', s.overflowX !== 'visible', g.left + e.clientLeft - margin - (a.left - ring), g.left + px(l) - (a.left - ring)],
          ['right', s.overflowX !== 'visible', a.right + ring - (g.left + e.clientLeft + e.clientWidth + margin), a.right + ring - (g.right - px(r))],
          ['top', s.overflowY !== 'visible', g.top + e.clientTop - margin - (a.top - ring), g.top + px(t) - (a.top - ring)],
          ['bottom', s.overflowY !== 'visible', a.bottom + ring - (g.top + e.clientTop + e.clientHeight + margin), a.bottom + ring - (g.bottom - px(b))],
        ];
        for (const [side, clips, byBox, byShape] of sides) {
          const lost = Math.max((clips && boxed) || paint ? byBox : 0, shape ? byShape : 0);
          // More than the ring is gone: the control itself runs out of the box, which is another fault (or a box that scrolls).
          if (lost > 0.4 && lost <= ring + 0.5) cut.push({ side, px: round(lost), by: classOf(e) });
        }
        if (!free) place = s.position;
      }
      if (cut.length > 0) out.cut.push({ control: nameOf(el), ring: round(ring), cut });
    }
  } finally { still.remove(); }
  return out;
}

/** Reads the rings under `root` as a person who uses the keyboard sees them. */
export async function ringsOf(page: Page, root = 'body', skip?: string): Promise<RingReading> {
  // The ring shows only while the last thing pressed was a key.
  await page.keyboard.press('Tab');
  return page.evaluate(readRings, { root, ...(skip ? { skip } : {}) });
}
