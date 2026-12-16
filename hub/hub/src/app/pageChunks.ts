// The first page's chunks load while the Hub boots (vite.config.mts pageChunkMap writes the map into a built
// index.html). main.tsx calls preloadFirstPage before it awaits @core's boot, so the files of the page the address names
// arrive during that wait instead of after it. Only fetches: a `modulepreload` link compiles a module without running
// it, and a `preload` link only fetches a stylesheet; the router still loads and runs the view when it renders the
// page (shell/preload.ts), and Vite's own loader finds these links and adds no second one. Nothing happens in dev, in
// tests or in the one-file Hub (no map there), in a framed Hub (its sensitive pages must load nothing: shell/preload.ts
// framedRefused; a framed page is left alone whatever its page), or when the address names no page.
import type { PageManifest } from '@kit/page';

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

/** The page the hash address names (the router's splat routes: the page path itself or below it; `/` is Home). */
export function pageOfHash(pages: readonly PageManifest[], hash: string): PageManifest | undefined {
  const path = (hash.split('#')[1] ?? '').split('?')[0] || '/';
  if (path === '/') return pages.find((p) => p.id === 'home') ?? pages.find((p) => p.nav) ?? pages[0];
  return pages.find((p) => path === p.path || path.startsWith(`${p.path}/`));
}

function framed(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** Fetch, without running, the view files of the page the address names. Returns the hrefs it asked for. */
export function preloadFirstPage(pages: readonly PageManifest[], doc: Document = document): string[] {
  if (framed()) return [];
  const map = readPageChunks(doc);
  const page = map && pageOfHash(pages, doc.defaultView?.location.hash ?? '');
  const list = page ? map.pages[page.id] : undefined;
  if (!map || !list) return [];
  const asked: string[] = [];
  for (const n of list) {
    const href = map.base + map.files[n]!;
    const link = doc.createElement('link');
    const css = href.endsWith('.css');
    link.rel = css ? 'preload' : 'modulepreload';
    if (css) link.as = 'style';
    // The same request mode as Vite's loader (crossorigin=""), so the browser reuses the response.
    link.crossOrigin = '';
    link.href = href;
    doc.head.appendChild(link);
    asked.push(href);
  }
  return asked;
}
