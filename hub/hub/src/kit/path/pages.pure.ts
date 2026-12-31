// The addresses of the Scripts and Board pages, and the few rules a script's path follows: light, so a page that only links there
// does not load what those pages themselves need (Home would wait for all of it before its first drawing). Each page's own links.ts
// hands these on; a page that is weighed (scripts/page-weight.ts: Home) takes them from here. Pure: no texts, no read.
import { EXEC_DEFAULT, execIndex, execRoot, handleOfSel, namesOneComputer, stringOrEmpty as str } from '@core';

export const boardLinks = {
  board: '/board',
  /** One Board of the current realm (an unknown id shows the active Board). */
  boardById: (id: string) => `/board?b=${encodeURIComponent(id)}`,
  /** One Board with one of its tiles (its slot) brought on screen. */
  boardTile: (id: string, slot: string) => `/board?${new URLSearchParams({ b: id, slot }).toString()}`,
  /** Makes a Board and shows it. */
  newBoard: '/board?new=1',
  /** An app as a tile of the Board shown: its key on the shelf (pages/apps), or `run:<key>` for one opened app. The address
   *  alone opens nothing that does not run: its tile offers Open. A press in this Hub (pressedApp) opens it at once. */
  app: (computer: string, key: string) => `/board?${new URLSearchParams({ app: key, cid: computer }).toString()}`,
} as const;

// ── a script's path ──────────────────────────────────────────────────────────────────────────────

const MAX_PATH = 512;
/** Folders whose files are no scripts of the person's. */
export const EXCLUDED = ['_hoody', '_sdk', 'node_modules', '.git', '.hoody-cache'];

/** The kit's own normalisation: forward slashes, no leading `/`, no `./`, no empty, `.` or `..` segment. */
export function normRel(p: unknown): string | null {
  if (typeof p !== 'string' || !p || p.length > MAX_PATH || /[\u0000-\u001f\u007f\\]/.test(p)) return null;
  let s = p.replace(/^\/+/, '');
  while (s.startsWith('./')) s = s.slice(2).replace(/^\/+/, '');
  for (const part of s.split('/')) if (!part || part === '.' || part === '..') return null;
  return s;
}

/** The Exec folder a root-relative path is in (`default/<n>/…`, n 1..9999 without a leading zero), or null. */
export function execOf(p: unknown): number | null {
  const m = /^default\/([1-9][0-9]{0,3})\//.exec(str(p));
  const n = m ? Number(m[1]) : NaN;
  return execIndex(n) ? n : null;
}

/** A file inside one Exec folder: normalised, under `default/<n>/`, and not the folder itself. */
export function isRootRel(p: unknown): p is string {
  const n = execOf(p);
  return typeof p === 'string' && n !== null && normRel(p) === p && p.length > execRoot(n).length;
}

/** The path inside its folder (`default/3/a/b.ts` → `a/b.ts`), or null. */
export const inFolder = (rootRel: string): string | null => {
  const n = execOf(rootRel);
  return n !== null && isRootRel(rootRel) ? rootRel.slice(execRoot(n).length) : null;
};

export const isScript = (p: unknown): boolean => /\.(?:ts|js)$/.test(str(p));

export function excluded(rel: string): boolean {
  return str(rel)
    .split('/')
    .some((part) => EXCLUDED.includes(part));
}

/** The selection value in the URL: `<computer handle>~<script path inside its folder>`; the folder is the page's (?exec=). */
export const itemId = (handle: string, rootRel: string): string => `${handle}~${inFolder(rootRel) ?? rootRel}`;

export const scriptLinks = {
  list: '/scripts',
  new: '/scripts/new',
  item: (id: string) => `/scripts?sel=${encodeURIComponent(id)}`,
  /** One script selected on the page: `handle` is its computer's (core computerSel: the link then carries `computer=`, and the page shows
   *  that computer first; a computerHandle selects on the computer shown), `rootRel` its root-relative path;
   *  a folder other than 1 adds ?exec=. null when it could not select a script: no handle, or a path the page does not list as a
   *  script (outside a folder, not .ts/.js, or under a reserved folder: the same filter as scriptRows). */
  script: (handle: string, rootRel: string): string | null => {
    const n = execOf(rootRel);
    if (!handle || n === null || inFolder(rootRel) === null || !isScript(rootRel) || excluded(rootRel)) return null;
    return `/scripts?sel=${encodeURIComponent(itemId(handleOfSel(handle), rootRel))}${n !== EXEC_DEFAULT ? `&exec=${n}` : ''}${namesOneComputer(handle) ? `&computer=${encodeURIComponent(handle)}` : ''}`;
  },
} as const;
