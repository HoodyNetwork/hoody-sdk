// The windows and parts of a page whose code comes only when they are drawn (lazyPanel): each one is named here when the page's
// own code runs, so that the shell can fetch them once the page has come to rest (shell/preload.ts), before anybody presses.
// Nothing here loads by itself, and every loader is handed out once: one that fails is asked for again by the window's own open.
type Load = () => Promise<unknown>;

const waiting: Load[] = [];
const heard = new Set<() => void>();

/** A part that may be opened on a page whose code has just run. */
export function comesAhead(load: Load): void {
  waiting.push(load);
  for (const tell of heard) tell();
}

export const partsWait = (): boolean => waiting.length > 0;

/** The next part to fetch, in the order the pages name them. */
export function nextPart(): Load | undefined {
  return waiting.shift();
}

/** Calls `tell` when a page names more parts; returns the stop. */
export function hearParts(tell: () => void): () => void {
  heard.add(tell);
  return () => { heard.delete(tell); };
}

/** Test files start without the parts that their imports named. */
export function resetPartsForTests(): void {
  waiting.length = 0;
}
