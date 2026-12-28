// The small picture of a file in the Files tab: read from the Bot's copy (its `preview`) once its row comes near the screen, a few at a
// time, and let go with the row, on a lock and on leaving. The terminal draws no picture, so nothing is read there.
import { hostEnv } from '@core';
import { useWipeOn } from '@kit';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { readFilePreview } from '../data';
import { canSave, type BotFile } from '../made.logic';

/** Pictures read at once: the agent refuses a client that asks for too many things at a time. */
const AT_ONCE = 3;
/** How near the screen a row comes, in CSS pixels, before its picture is read. */
const NEAR = 300;
let out = 0;
const waiting: (() => void)[] = [];

/** Runs `read` when it is its turn; nothing once `signal` is aborted. */
async function inTurn<T>(read: () => Promise<T>, signal: AbortSignal): Promise<T | null> {
  if (out >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else out++;
  try {
    return signal.aborted ? null : await read();
  } finally {
    // The place goes to the next one that waits, or is free again.
    const next = waiting.shift();
    if (next) next(); else out--;
  }
}

/** The address of a file's picture (null: none, not read yet, or it cannot be drawn), and what to watch for its row. */
export function useFilePicture<E extends HTMLElement>(botKey: string, file: BotFile, botRuns: boolean): { url: string | null; watch: RefObject<E | null> } {
  const watch = useRef<E>(null);
  const [url, setUrl] = useState<string | null>(null);
  const drop = useRef<(() => void) | null>(null);
  const reads = file.picture === undefined && file.kind === 'image' && canSave(file, botRuns) && hostEnv().browserPage === true;
  useWipeOn(useCallback(() => drop.current?.(), []));
  useEffect(() => {
    if (!reads) return undefined;
    const stop = new AbortController();
    let made: string | null = null;
    let near: IntersectionObserver | undefined;
    const load = () => {
      near?.disconnect();
      void inTurn(() => readFilePreview(botKey, file.id, stop.signal), stop.signal).then((blob) => {
        if (!blob || stop.signal.aborted) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      }).catch(() => undefined);
    };
    const end = () => {
      stop.abort();
      near?.disconnect();
      if (made) URL.revokeObjectURL(made);
      made = null;
      setUrl(null);
    };
    drop.current = end;
    if (watch.current && typeof IntersectionObserver !== 'undefined') {
      near = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) load(); }, { rootMargin: `${NEAR}px` });
      near.observe(watch.current);
    } else load();
    return () => { end(); drop.current = null; };
  }, [reads, botKey, file.id]);
  return { url: file.lost ? null : file.picture ?? url, watch };
}
