// browserReads.web.ts: the browser globals the kit's data pieces read, in one place: the history entry's own state
// (DataTableView keeps a table's held row there), a canvas to measure text (DataTableLayout) and the browser's agent
// (Steps picks the reader's system). Callers ask only where hostEnv().browserPage says the Hub is a web page; the
// terminal sibling (browserReads.web.term.ts) answers "none" to each, so no browser global is read there.

/** The browser's own state of the current history entry; null when there is none. */
export function browserEntryState(): unknown {
  return typeof window === 'undefined' ? null : (window.history.state as unknown);
}

/** Replaces the browser's own state of the current history entry, keeping its address, through the prototype's
 *  replaceState, which the router's wrapper does not see: the router is told nothing (no navigation, no reload). */
export function replaceBrowserEntryState(state: unknown): void {
  if (typeof window === 'undefined') return;
  History.prototype.replaceState.call(window.history, state, '');
}

/** A 2D canvas context to measure text with; null when the page has none (a test without canvas). */
export function measuringCanvas(): CanvasRenderingContext2D | null {
  return typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
}

/** One face a table draws its words in, as this page computes it: weight, px size, family stack and letter spacing
 *  (px per character; 0 for normal). `tnum`: the advance of one digit drawn with tabular figures (an end-aligned cell,
 *  a MarkCell's text: font-variant-numeric: tabular-nums), which a canvas cannot draw; absent when not measured. */
export interface DrawnFace {
  weight: number;
  size: number;
  family: string;
  tracking: number;
  tnum?: number;
}

/** The faces drawnType.ts reads, as the kit's CSS draws them: the plain cell (DataTable.module.css .table: --t-body),
 *  the semibold cell (cells.module.css .markedStrong: --fw-semibold), the name a step up (--t-group), the mono cell
 *  (--t-mono) and the header (.thead th: --t-small at --fw-semibold). */
const DRAWN_PROBES = {
  body: 'font: var(--t-body)',
  strong: 'font: var(--t-body); font-weight: var(--fw-semibold)',
  group: 'font: var(--t-group)',
  mono: 'font: var(--t-mono)',
  head: 'font: var(--t-small); font-weight: var(--fw-semibold)',
} as const;
export type DrawnFaceName = keyof typeof DRAWN_PROBES;

/** The tokens a probe reads (each var() in its declarations). */
const tokensOf = (css: string): string[] => [...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1] as string);

/** Ten digits drawn with tabular figures: their width over ten is one tabular digit's advance (DrawnFace.tnum). */
const TNUM_RUN = '0123456789';

/** The faces the page draws now, read from the computed style of hidden probes under <body> (so the look, the theme, a
 *  made theme's inline tokens and the language all count), with each face's tabular digit advance from a laid-out run
 *  of digits. A face the page cannot resolve is left out: a token it reads is declared nowhere (a test DOM without
 *  the kit's stylesheets, where the probe would read the user agent's 16 px serif), or it computes no size, weight or
 *  family. Null with no document. */
export function drawnFaces(): Partial<Record<DrawnFaceName, DrawnFace>> | null {
  if (typeof document === 'undefined' || !document.body || typeof getComputedStyle !== 'function') return null;
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:absolute;inset-block-start:0;inset-inline-start:0;inline-size:0;block-size:0;overflow:hidden;visibility:hidden;pointer-events:none';
  const probes = (Object.keys(DRAWN_PROBES) as DrawnFaceName[]).map((name) => {
    const span = document.createElement('span');
    span.style.cssText = `${DRAWN_PROBES[name]}; position: absolute; white-space: nowrap; font-variant-numeric: tabular-nums`;
    span.textContent = TNUM_RUN;
    host.appendChild(span);
    return [name, span] as const;
  });
  document.body.appendChild(host);
  const out: Partial<Record<DrawnFaceName, DrawnFace>> = {};
  try {
    for (const [name, span] of probes) {
      const cs = getComputedStyle(span);
      if (tokensOf(DRAWN_PROBES[name]).some((p) => cs.getPropertyValue(p).trim() === '')) continue;
      const size = Number.parseFloat(cs.fontSize);
      const weight = cs.fontWeight === 'bold' ? 700 : cs.fontWeight === 'normal' ? 400 : Number.parseFloat(cs.fontWeight);
      const family = cs.fontFamily.trim();
      if (!(size > 0) || !(weight > 0) || !family) continue;
      const ls = Number.parseFloat(cs.letterSpacing);
      const tracking = Number.isFinite(ls) ? ls : 0;
      // The run's own width, less the letter spacing the canvas measure adds per character on its own.
      const run = span.getBoundingClientRect().width;
      const tnum = run > 0 ? run / TNUM_RUN.length - tracking : undefined;
      out[name] = tnum !== undefined && tnum > 0 ? { weight, size, family, tracking, tnum } : { weight, size, family, tracking };
    }
  } finally {
    host.remove();
  }
  return out;
}

/** Calls `onChange` whenever <html> changes what the drawn faces may depend on (its look, theme, inline tokens,
 *  language or direction), and whenever web fonts finish loading or fail: a face read before its font was in measured
 *  the fallback's digits (DrawnFace.tnum). Returns the stop. A no-op without a document. */
export function watchRootLook(onChange: () => void): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => undefined;
  const observer = new MutationObserver(() => onChange());
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-hx-look', 'data-hx-theme', 'style', 'lang', 'dir', 'class'] });
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  const settled = () => onChange();
  fonts?.addEventListener?.('loadingdone', settled);
  fonts?.addEventListener?.('loadingerror', settled);
  // Fonts that were already loading when the watch began settle without a later event of their own.
  void fonts?.ready?.then(settled, () => undefined);
  return () => {
    observer.disconnect();
    fonts?.removeEventListener?.('loadingdone', settled);
    fonts?.removeEventListener?.('loadingerror', settled);
  };
}

/** The browser's agent (its user agent and touch points); undefined outside a browser. */
export function browserAgent(): Pick<Navigator, 'userAgent' | 'maxTouchPoints'> | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator;
}
