// The small pictures of a folder's photos: the computer makes them, one request each, so they are asked for sparingly.
//   - Only for rows in sight (FileTile.tsx), a few at a time, and one alone until the first answer is here: a computer whose small
//     pictures are switched off is asked once, not once for each photo.
//   - Refused (403, or no sign-in): nothing more is asked in this folder while the Hub is open.
//   - No picture, too big, or gone: the photo keeps its sign, and is not asked for again while it stays the same file. A read that
//     failed in another way is asked again the next time the folder is opened.
//   - Leaving the folder ends what is under way and forgets what waits.
import { onAuthPurge } from '@core';
import { useEffect, useMemo } from 'react';
import type { FilesComputer } from '../data';
import { readThumb } from '../ro.data';

/** Requests under way at once in one folder. */
export const AT_ONCE = 4;
/** Pictures kept; the ones looked at longest ago go first. */
const KEPT = 300;

/** A photo's picture as a data: URL; null: it has none to show. */
type Picture = string | null;
const kept = new Map<string, Picture>();
const refused = new Set<string>();
export function forgetThumbs(): void { kept.clear(); refused.clear(); }
onAuthPurge(forgetThumbs);
const keep = (key: string, picture: Picture): void => {
  kept.delete(key);
  kept.set(key, picture);
  const oldest = kept.size > KEPT ? kept.keys().next().value : undefined;
  if (oldest !== undefined) kept.delete(oldest);
};

export interface Photo { readonly path: string; readonly size: number | null; readonly modified: number | null }
export interface Thumbs {
  /** The picture that is here already; undefined: none was read. */
  has(p: Photo): Picture | undefined;
  /** Asks for one and hands it on once it is here. The answer takes the ask back: one that has not left is never sent. */
  ask(p: Photo, onPicture: (url: string) => void): () => void;
  stop(): void;
}

/** `folder` names the computer and the folder; `read` answers a picture, null for bytes that are none, or throws. */
export function thumbsOf(folder: string, read: (path: string, signal: AbortSignal) => Promise<Picture>): Thumbs {
  const nameOf = (p: Photo) => `${folder}|${p.path}|${p.modified ?? ''}|${p.size ?? ''}`;
  let waiting = new Map<string, { path: string; hear: Set<(url: string) => void> }>();
  let sent = new Map<string, { hear: Set<(url: string) => void>; stop: AbortController }>();
  const failed = new Set<string>();
  let answered = false;
  const next = (): void => {
    while (!refused.has(folder) && sent.size < (answered ? AT_ONCE : 1)) {
      const first = waiting.entries().next().value;
      if (!first) return;
      const [key, { path, hear }] = first;
      waiting.delete(key);
      const mine = { hear, stop: new AbortController() };
      const round = sent;
      round.set(key, mine);
      const over = (): boolean => { round.delete(key); return mine.stop.signal.aborted; };
      read(path, mine.stop.signal).then((picture) => {
        if (over()) return;
        answered = true;
        keep(key, picture);
        if (picture !== null) for (const f of hear) f(picture);
        next();
      }, (err: unknown) => {
        if (over()) return;
        const e = (err ?? {}) as { kind?: unknown; status?: unknown };
        if (e.status === 403 || e.status === 401) { refused.add(folder); waiting.clear(); return; }
        answered = true;
        if (e.kind === 'too_large' || e.status === 404) keep(key, null); else failed.add(key);
        next();
      });
    }
  };
  return {
    has: (p) => kept.get(nameOf(p)),
    ask: (p, onPicture) => {
      const key = nameOf(p);
      const here = kept.get(key);
      if (typeof here === 'string') { onPicture(here); return () => undefined; }
      if (here === null || refused.has(folder) || failed.has(key)) return () => undefined;
      const hear = sent.get(key)?.hear ?? waiting.get(key)?.hear ?? new Set<(url: string) => void>();
      hear.add(onPicture);
      if (!sent.has(key)) waiting.set(key, { path: p.path, hear });
      next();
      return () => {
        hear.delete(onPicture);
        if (hear.size === 0 && waiting.get(key)?.hear === hear) waiting.delete(key);
      };
    },
    stop: () => {
      const cut = sent;
      sent = new Map();
      waiting = new Map();
      for (const x of cut.values()) x.stop.abort();
    },
  };
}

/** The pictures of the folder shown; null where none are drawn. */
export function useThumbs(c: FilesComputer, folder: string, on: boolean): Thumbs | null {
  const { id, project_id, server_name } = c;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a computer is its id, its project and its server; its other facts change nothing here
  const thumbs = useMemo(() => (on ? thumbsOf(`${id}|${folder}`, (path, signal) => readThumb(c, path, signal)) : null), [on, id, project_id, server_name, folder]);
  useEffect(() => () => thumbs?.stop(), [thumbs]);
  return thumbs;
}
