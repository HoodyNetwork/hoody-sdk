// The type a table really draws its words in, as the look in use sets it. A look (kit/themes/<name>.css) or a made
// theme's inline tokens may draw --t-body at 15 px where the default draws 13 px; a 'fit' column measured in the
// default's type is then too narrow in that look, and its words wrap inside a word or end in an ellipsis (Billing >
// Bare metal, List, in a look with a larger body type). DataTable and a page's own column floors measure in this type
// instead.
// Read from the computed tokens (browserReads.web.ts drawnFaces), and again whenever <html> changes its look, theme,
// inline tokens or language, or web fonts finish loading. Off a web page (the terminal, a test DOM that computes no
// tokens) it is the default type (DataTableLayout.ts DEFAULT_DRAWN), and so is a page that draws the default look's
// faces: every measure there is what it always was.
import { useSyncExternalStore } from 'react';
import { hostEnv } from '../../core/host-env';
import { drawnFaces, watchRootLook, type DrawnFace } from './browserReads.web';
import { DEFAULT_DRAWN, drawnKey, type DrawnType } from './DataTableLayout';

const FACES = ['body', 'strong', 'group', 'mono', 'head'] as const;

/** A family stack's first family, as a name ('"Geist", system-ui' and 'Geist, …' are both "geist"). */
const firstFamily = (stack: string): string => (stack.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, '').toLowerCase();

/** A face the page draws as the default look draws it: the same weight, size, spacing and first family. Its fallback
 *  stack as the browser writes it and its tabular digit advance are left out, so the default look measures exactly as
 *  it did before the look was read (in proportional figures, its headers in the kit's label measure). */
const asDefault = (f: DrawnFace, d: DrawnFace): boolean =>
  f.weight === d.weight && f.size === d.size && f.tracking === d.tracking && firstFamily(f.family) === firstFamily(d.family);

let current: DrawnType | null = null;
const listeners = new Set<() => void>();
let unwatch: (() => void) | null = null;

/** The drawn type on the page now. A face the page cannot resolve keeps the default's; faces drawn as the default's
 *  (asDefault) are the default itself. */
function read(): DrawnType {
  if (hostEnv().browserPage !== true) return DEFAULT_DRAWN;
  const got = drawnFaces();
  if (!got) return DEFAULT_DRAWN;
  const d = {
    body: got.body ?? DEFAULT_DRAWN.body,
    strong: got.strong ?? DEFAULT_DRAWN.strong,
    group: got.group ?? DEFAULT_DRAWN.group,
    mono: got.mono ?? DEFAULT_DRAWN.mono,
    head: got.head ?? DEFAULT_DRAWN.head,
  };
  return FACES.every((k) => asDefault(d[k], DEFAULT_DRAWN[k])) ? DEFAULT_DRAWN : { ...d, key: drawnKey(d) };
}

/** The type now. While nothing watches the page a kept read may be stale, so it reads afresh, keeping the same object
 *  while the type is the same (useSyncExternalStore asks for a stable snapshot). */
function snapshot(): DrawnType {
  if (current !== null && unwatch !== null) return current;
  const next = read();
  if (current === null || next.key !== current.key) current = next;
  return current;
}

function refresh(): void {
  const next = read();
  if (current !== null && next.key === current.key) return;
  current = next;
  for (const l of listeners) l();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  if (!unwatch && hostEnv().browserPage === true) {
    unwatch = watchRootLook(refresh);
    // The look may have changed between the first render's read and this watch.
    refresh();
  }
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) {
      unwatch?.();
      unwatch = null;
    }
  };
}

/** The type the page's tables draw in now (DrawnType), with a re-render when a look, theme or language changes it.
 *  The same object while it is the same, so it can go in a memo's dependencies. The default type off a web page. */
export function useDrawnType(): DrawnType {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULT_DRAWN);
}

/** The drawn type outside React (a measure run once, a test). */
export function drawnTypeNow(): DrawnType {
  return snapshot();
}
