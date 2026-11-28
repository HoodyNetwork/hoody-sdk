// The search for the monorepo root, kept apart from monorepo.ts so that a script loaded as CommonJS (the live
// browser harness) can use it too: this file uses only `__dirname`, which both that loader and vitest provide.
// Which folders mark the root, and where each sibling tree sits under it, come from monorepo-layout.json beside this
// file. The monorepo's checkout has it; a published copy of the Hub does not, and there the root is never found.
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Where the sibling trees are under the monorepo root. */
export interface MonorepoLayout {
  /** A folder is the monorepo root when it holds every one of these folders. */
  markers: string[];
  /** A named tree or file: its `/`-separated path under the root. */
  paths: Record<string, string>;
  /** Files inside a named tree, or inside any one folder of a kind (one kit): file name to its path under that folder. */
  files: Record<string, Record<string, string>>;
}

export const LAYOUT_FILE = 'monorepo-layout.json';

/** The layout file in `dir`; null when there is none. A file that is there but malformed throws. */
export function readLayout(dir: string): MonorepoLayout | null {
  let text: string;
  try {
    text = readFileSync(join(dir, LAYOUT_FILE), 'utf8');
  } catch (e) {
    if ((e as { code?: string }).code === 'ENOENT') return null;
    throw e;
  }
  const l = JSON.parse(text) as Partial<MonorepoLayout>;
  const strings = (o: unknown): boolean => typeof o === 'object' && o !== null && Object.values(o).every((v) => typeof v === 'string' && v !== '');
  if (!Array.isArray(l.markers) || l.markers.length === 0 || !strings(l.markers) || !strings(l.paths)
    || typeof l.files !== 'object' || l.files === null || !Object.values(l.files).every(strings)) {
    throw new Error(`${join(dir, LAYOUT_FILE)} is malformed`);
  }
  return l as MonorepoLayout;
}

/** The layout file this copy would read (it may not exist); null where `__dirname` is not given. A test that watches its own
 *  file reads (a hermetic run) leaves this one out: it is the Hub's own file, not a sibling's. */
export function monorepoLayoutFile(): string | null {
  return typeof __dirname === 'string' ? join(__dirname, LAYOUT_FILE) : null;
}

let cached: MonorepoLayout | null | undefined;
/** The layout beside this file, read once; null in a copy without it. */
export function monorepoLayout(): MonorepoLayout | null {
  if (cached === undefined) cached = typeof __dirname === 'string' ? readLayout(__dirname) : null;
  return cached;
}

/** One stat of the name: nothing inside a sibling repository is listed or read to find the root. */
const isFolder = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

/**
 * `env` when set; else the first of `from` and its ancestors that holds every marker folder; else null (also when
 * there are no markers: a copy without the layout file).
 */
export function findMonorepoRoot(from: string, env: string | undefined, exists: (path: string) => boolean = isFolder, markers: readonly string[] | null = monorepoLayout()?.markers ?? null): string | null {
  if (env) return env;
  if (markers === null || markers.length === 0) return null;
  for (let dir = from; ; ) {
    if (markers.every((s) => exists(join(dir, s)))) return dir;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}
