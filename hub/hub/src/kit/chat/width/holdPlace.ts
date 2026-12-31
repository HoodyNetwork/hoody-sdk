// The reader stays at the same words while a chat gets wider or narrower.

/** What a place can be held at: the pieces a message is made of, from the smallest that is still one block. */
const PIECES = 'p, li, pre, table, h1, h2, h3, h4, blockquote, figure, [data-k], [data-ask-key], [data-seq]';

/** The box a chat's messages scroll in, from the box that holds the whole chat. */
export function scrollerIn(chat: HTMLElement | null): HTMLElement | null {
  const inside = chat?.querySelector<HTMLElement>('[data-thread], [data-log-head]');
  for (let p = inside ?? null; p; p = p.parentElement) {
    if (/auto|scroll/u.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

/** Notes where the reader is. What it returns puts them back there, as often as it is called: at the end when they were at the
 *  end, else at the first piece that began in view, or as far into one that filled the view. */
export function holdPlace(sc: HTMLElement | null): () => void {
  if (!sc) return () => undefined;
  if (sc.scrollHeight - sc.clientHeight - sc.scrollTop <= 2) return () => { sc.scrollTop = sc.scrollHeight; };
  const top = sc.getBoundingClientRect().top;
  let over: { el: HTMLElement; part: number } | null = null;
  let first: { el: HTMLElement; at: number } | null = null;
  for (const el of sc.querySelectorAll<HTMLElement>(PIECES)) {
    const r = el.getBoundingClientRect();
    if (r.height === 0 || r.bottom <= top) continue;
    if (r.top < top) { over = { el, part: (top - r.top) / r.height }; continue; }
    // One that begins below the view is no place the reader sees.
    if (r.top < top + sc.clientHeight) first = { el, at: r.top - top };
    break;
  }
  return () => {
    const edge = sc.getBoundingClientRect().top;
    if (first?.el.isConnected) sc.scrollTop += first.el.getBoundingClientRect().top - edge - first.at;
    else if (over?.el.isConnected) {
      const r = over.el.getBoundingClientRect();
      sc.scrollTop += r.top - edge + r.height * over.part;
    }
  };
}
