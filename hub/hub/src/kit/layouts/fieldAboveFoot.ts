import { useCallback, type RefObject } from 'react';

type Edges = Pick<DOMRect, 'top' | 'bottom'>;

/** The least move that shows the field. If only part fits, keep the typing line or start at the top. */
export function fieldShift(field: Edges, top: number, bottom: number, caret?: Edges): number {
  if (bottom <= top) return 0;
  const target = field.bottom - field.top <= bottom - top ? field : caret;
  if (!target) return Math.floor(field.top - top);
  if (target.top < top) return Math.floor(target.top - top);
  return target.bottom > bottom ? Math.ceil(target.bottom - bottom) : 0;
}

const scrolls = (box: HTMLElement) => /^(auto|scroll)$/.test(getComputedStyle(box).overflowY);

export function scrollBox(el: HTMLElement) {
  for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
    if (scrolls(box)) return box;
  }
  return null;
}

/** On a phone the page scrolls, and a tab panel in it keeps its overflow without any range. */
function movingBox(el: HTMLElement) {
  const nearest = scrollBox(el);
  for (let box = nearest; box; box = scrollBox(box)) {
    if (box.scrollHeight > box.clientHeight) return box;
  }
  return nearest;
}

const fields = [
  'textarea', 'select', '[role=spinbutton]', '[role=combobox]', '[data-field-control] button[aria-haspopup=listbox]',
  'input:not([type=hidden],[type=checkbox],[type=radio],[type=button],[type=submit],[type=file],[type=range])',
].join(',');

const summary = '[data-form-section=summary]';

function fieldBox(foot: HTMLElement, el: HTMLElement, scope = foot.parentElement) {
  if (!scope?.contains(el) || foot.contains(el)) return null;
  if (getComputedStyle(foot).position === 'sticky') return scrollBox(foot);
  if (foot.matches(summary)) return null;

  // A wide pane may leave scrolling to its tab panel. Prefer the outermost box
  // that can move, keeping the outer wrapper when the whole form fits.
  let outer: HTMLElement | null = null;
  let moving: HTMLElement | null = null;
  for (let node = el.parentElement; node && node !== scope; node = node.parentElement) {
    if (!scrolls(node) || node.contains(foot)) continue;
    outer = node;
    if (node.scrollHeight > node.clientHeight) moving = node;
  }
  // A stuck summary has less room than the footer. Let it alone decide
  // whether to show the whole field or follow the caret.
  const plate = outer?.querySelector(summary);
  if (plate && getComputedStyle(plate).position === 'sticky') return null;
  return moving ?? outer;
}

export function handlesField(foot: HTMLElement | null, el: HTMLElement) {
  return !!foot && el.matches(fields) && !!fieldBox(foot, el);
}

// Textareas expose a character offset, not a line rectangle. Only a tall one needs a copy
// to wrap the text at its actual width. Prepare it before the input event's geometry reads.
function caretLine(area: HTMLTextAreaElement) {
  const css = getComputedStyle(area);
  const line = parseFloat(css.lineHeight);
  if (!line) return;
  const inset = area.clientTop + (parseFloat(css.paddingTop) || 0);
  const at = () => area.selectionDirection === 'backward' ? area.selectionStart : area.selectionEnd;
  const rect = (start: number, offset: number) => {
    const top = start + inset + offset - area.scrollTop;
    return { top, bottom: top + line };
  };
  // Code can be long. It never wraps, so count newlines without laying it out again.
  if (area.wrap === 'off') {
    return {
      rect(start: number) {
        const text = area.value;
        const end = at();
        let offset = 0;
        for (let i = text.indexOf('\n'); i >= 0 && i < end; i = text.indexOf('\n', i + 1)) offset += line;
        return rect(start, offset);
      },
    };
  }
  const copy = document.createElement('div');
  copy.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;contain:strict';
  for (const key of ['fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'lineHeight', 'letterSpacing', 'wordSpacing', 'whiteSpace', 'overflowWrap', 'wordBreak', 'tabSize', 'direction'] as const) {
    copy.style[key] = css[key];
  }
  copy.style.width = `${area.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)}px`;
  const marker = document.createElement('span');
  marker.style.verticalAlign = 'top';
  document.body.append(copy);
  return {
    update() {
      const i = at();
      const text = area.value;
      marker.textContent = text.slice(i) || '\u200b';
      copy.replaceChildren(text.slice(0, i), marker);
    },
    rect: (start: number) => rect(start, marker.offsetTop),
    remove: () => copy.remove(),
  };
}

function follow(scope: HTMLElement, foot: HTMLElement | null, header?: RefObject<HTMLElement | null>) {
  let box: HTMLElement | null = null;
  let field: HTMLElement | null = null;
  let copy: ReturnType<typeof caretLine>;
  let pressed = false;
  let pending = false;
  let composing = false;
  let away = false;
  let typed = false;
  let from = 0;
  let last = 0;
  let intent: AbortController | undefined;
  // Scroll anchoring and page landings also change scrollTop. Only a person's gesture opts out.
  const leave = () => { if (field) away = true; };
  const listen = (target: HTMLElement, signal: AbortSignal) => {
    const options = { capture: true, passive: true, signal };
    target.addEventListener('wheel', leave, options);
    target.addEventListener('touchmove', leave, options);
    target.addEventListener('pointerdown', (e) => {
      if (field && (box ? e.target === box : e.target instanceof HTMLElement && scrolls(e.target))) leave();
    }, options);
    target.addEventListener('keydown', (e) => {
      if (e.key === 'PageUp' || e.key === 'PageDown' || (e.target !== field && /^(ArrowUp|ArrowDown|Home|End| )$/.test(e.key))) leave();
    }, options);
  };
  const reveal = (input = false, retry = true): void => {
    if (!field || field !== document.activeElement || pressed || composing || away || field.closest('[aria-expanded=true], [aria-activedescendant]')) return;
    if (!box || !box.contains(field)) return;
    if (!document.hasFocus()) {
      // Browser search can scroll to a match while the field stays active.
      if (box.scrollTop !== last) leave();
      return;
    }
    if (input) copy?.update?.();
    const view = box.getBoundingClientRect();
    const style = getComputedStyle(box);
    const gap = parseFloat(style.getPropertyValue('--sp-2')) || 0;
    const viewport = window.visualViewport;
    const rect = field.getBoundingClientRect();
    const strip = header?.current?.getBoundingClientRect();
    // Settings navigation can be beside the form or across its top.
    const above = strip && strip.left < rect.right && strip.right > rect.left ? strip.bottom : 0;
    const top = Math.max(above, view.top + (parseFloat(style.scrollPaddingBlockStart) || 0), viewport?.offsetTop ?? 0) + gap;
    const end = foot ? foot.getBoundingClientRect().top : view.bottom - (parseFloat(style.scrollPaddingBlockEnd) || 0);
    const bottom = Math.min(view.bottom, end, viewport ? viewport.offsetTop + viewport.height : window.innerHeight) - gap;
    if (!input) {
      copy?.remove?.();
      copy = field instanceof HTMLTextAreaElement && rect.height > bottom - top ? caretLine(field) : undefined;
      copy?.update?.();
    }
    const caret = rect.height > bottom - top ? copy?.rect(rect.top) : undefined;
    const shift = fieldShift(rect, top, bottom, caret);
    last = box.scrollTop;
    if (!shift) return;
    // Opening can shrink the page and clamp our first move. If still covered,
    // choose the nearest visible position to where we started, before that move.
    const origin = typed ? last : from;
    const delta = origin - last;
    const move = delta ? fieldShift(rect, top + delta, bottom + delta, caret) : shift;
    const before = last;
    box.scrollTo({ top: origin + move, behavior: 'instant' });
    last = box.scrollTop;
    // Bringing a card into view can make its footer stick over the field. Correct once.
    if (retry && last !== before && foot && foot.getBoundingClientRect().top !== end) reveal(false, false);
  };
  // A narrow detail switches from its own scroll box to the page.
  const resize = () => {
    if (!field) return;
    const next = foot ? fieldBox(foot, field, scope) : movingBox(scope);
    if (box !== next) {
      intent?.abort();
      box = next;
      if (box) {
        from = last = box.scrollTop;
        watch?.observe(box);
        // A heading outside the form can grow without changing the form's size.
        if (box !== scope && box.contains(scope)) {
          intent = new AbortController();
          listen(box, intent.signal);
          for (let node = scope.parentElement; node && node !== box; node = node.parentElement) watch?.observe(node);
        }
      }
    }
    reveal();
  };
  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
  const focus = () => {
    const el = document.activeElement;
    if (el === field) {
      // The page gets the focus back: browser search may have scrolled to a match meanwhile.
      if (box && box.scrollTop !== last) leave();
      return;
    }
    field = el instanceof HTMLElement && scope.contains(el) && !foot?.contains(el) && el.matches(fields) ? el : null;
    composing = away = typed = false;
    copy?.remove?.();
    copy = undefined;
    watch?.disconnect();
    intent?.abort();
    box = null;
    if (!field) return;
    if (pressed) pending = true;
    // Focus can arrive mid-render. The first observation runs after layout, before paint.
    if (foot) watch?.observe(foot);
    if (header?.current) watch?.observe(header.current);
    watch?.observe(scope);
    // A row can grow inside a form whose outer height stays fixed.
    for (let node: HTMLElement | null = field; node && node !== scope; node = node.parentElement) watch?.observe(node);
  };
  const press = (e: PointerEvent) => {
    pressed = true;
    pending = e.target === field;
  };
  const release = (e: PointerEvent) => {
    if (!pressed) return;
    pressed = false;
    if (pending && e.type === 'pointerup') resize();
  };
  const input = (e: Event) => {
    if (e.target !== field) return;
    away = false;
    typed = true;
    if ((e as InputEvent).isComposing) return;
    if (box) reveal(true);
    else resize();
  };
  const start = () => { composing = true; };
  // Composed letters count as typing in `input`. The end can also come without a letter, after scrolling away.
  const end = () => { composing = false; resize(); };
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  // A form can start scrolling before the next resize tells us which box moves.
  listen(scope, events.signal);
  scope.addEventListener('focusin', focus, options);
  scope.addEventListener('focusout', focus, options);
  scope.addEventListener('pointerdown', press, options);
  document.addEventListener('pointerup', release, options);
  document.addEventListener('pointercancel', release, options);
  scope.addEventListener('input', input, options);
  scope.addEventListener('compositionstart', start, options);
  scope.addEventListener('compositionend', end, options);
  window.addEventListener('resize', resize, options);
  window.visualViewport?.addEventListener('resize', resize, options);
  focus();
  return () => {
    events.abort();
    watch?.disconnect();
    intent?.abort();
    copy?.remove?.();
  };
}

/** Attach to the sticky footer. A callback ref also catches a footer that arrives after focus. */
export function useFieldAboveFoot<T extends HTMLElement = HTMLElement>(
  ref?: RefObject<T | null>,
  { within, header }: { within?: string; header?: RefObject<HTMLElement | null> } = {},
) {
  return useCallback((foot: T | null) => {
    if (ref) ref.current = foot;
    if (!foot || typeof document === 'undefined') return;
    const scope = within ? foot.closest<HTMLElement>(within) : foot.parentElement;
    // A page with per-section saves has only the shell bar, already in the box's scroll padding.
    const stop = scope && follow(scope, scope === foot ? null : foot, header);
    return () => {
      stop?.();
      if (ref) ref.current = null;
    };
  }, [ref, within, header]);
}
