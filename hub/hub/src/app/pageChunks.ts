// The first page's chunks load while the Hub boots (vite.config.mts pageChunkMap writes the map into a built
// index.html). main.tsx calls preloadFirstPage before it awaits @core's boot, so the files of the page the address names
// arrive during that wait instead of after it. Only fetches: a `modulepreload` link compiles a module without running
// it, and a `preload` link only fetches a stylesheet; the router still loads and runs the view when it renders the
// page (shell/preload.ts), and Vite's own loader finds these links and adds no second one. Nothing happens in dev, in
// tests or in the one-file Hub (no map there), in a framed Hub (its sensitive pages must load nothing: shell/preload.ts
// framedRefused; a framed page is left alone whatever its page), or when the address names no page.
import type { PageManifest } from '@kit/page';
import { pageOfHash } from './pageOfHash';

/** The id of the data block (vite.config.mts PAGE_CHUNKS_ID: change both together). */
export const PAGE_CHUNKS_ID = 'hub-page-chunks';

interface PageChunks {
  /** The assets folder's address (`/auth/hub/assets/`). */
  readonly base: string;
  /** File names in it. */
  readonly files: readonly string[];
  readonly pages: Readonly<Record<string, readonly number[]>>;
}

/** The map as written by the build, or null when there is none or it is not the expected shape. */
export function readPageChunks(doc: Document = document): PageChunks | null {
  const text = doc.getElementById(PAGE_CHUNKS_ID)?.textContent;
  if (!text) return null;
  try {
    const v = JSON.parse(text) as unknown;
    if (!v || typeof v !== 'object') return null;
    const { base, files, pages } = v as { base?: unknown; files?: unknown; pages?: unknown };
    // Same-origin paths only: an absolute folder, plain file names in it.
    if (typeof base !== 'string' || !/^\/(?!\/)[\w./-]*\/$/.test(base) || base.includes('..')) return null;
    if (!Array.isArray(files) || !files.every((f) => typeof f === 'string' && /^[\w.-]+\.(?:js|css)$/.test(f))) return null;
    if (!pages || typeof pages !== 'object') return null;
    for (const list of Object.values(pages)) {
      if (!Array.isArray(list) || !list.every((n) => Number.isInteger(n) && n >= 0 && n < files.length)) return null;
    }
    return { base, files, pages } as PageChunks;
  } catch {
    return null;
  }
}

function framed(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** Files asked for at once: while the menu is not there yet, and after. A browser opens six connections to one host over
 *  HTTP/1.1, so two stay free for the session's own reads, which the menu waits for. */
export const FIRST_FILES = { beforeMenu: 4, after: 6 } as const;

/** Fetch, without running, the view files of the page the address names, a few at a time. It ends when the person goes to
 *  another page. */
export function preloadFirstPage(pages: readonly PageManifest[], doc: Document = document): void {
  if (framed()) return;
  const map = readPageChunks(doc);
  const here = () => pageOfHash(pages, doc.defaultView?.location.hash ?? '')?.id;
  const id = here();
  const left = (map && id !== undefined ? map.pages[id] : undefined)?.map((n) => map!.base + map!.files[n]!) ?? [];
  let running = 0;
  const next = () => {
    const most = doc.querySelector('nav a[href]') ? FIRST_FILES.after : FIRST_FILES.beforeMenu;
    while (running < most && left.length > 0 && here() === id) {
      const link = linkFile(doc, left.shift()!);
      if (!link) continue;
      running++;
      const done = () => { running--; next(); };
      link.addEventListener('load', done, { once: true });
      link.addEventListener('error', done, { once: true });
    }
  };
  next();
}

export function alreadyLinked(doc: Document, href: string): boolean {
  const absolute = new URL(href, doc.baseURI).href;
  return !!doc.querySelector('link[href="' + href + '"],link[href="' + absolute + '"]');
}

function linkFile(doc: Document, href: string): HTMLLinkElement | null {
  if (alreadyLinked(doc, href)) return null;
  const link = doc.createElement('link');
  const css = href.endsWith('.css');
  link.rel = css ? 'preload' : 'modulepreload';
  if (css) link.as = 'style';
  // Match Vite's request mode so the browser can reuse the response.
  link.crossOrigin = '';
  // Behind every read of the session and of the page itself.
  link.fetchPriority = 'low';
  link.href = href;
  doc.head.appendChild(link);
  return link;
}
