import type { Options, Missing } from './types.js';
import english from './export.strings.en.json';

export function queue(options: Options) {
  const w = options.words ?? english;
  const signal = options.signal ?? new AbortController().signal;
  let active = 0, count = 0, head = 0;
  const waiting: (() => void)[] = [];
  function check() {
    if (signal.aborted) throw signal.reason ?? new Error(w.cancelled);
  }
  // A transport may not support abort. Stop waiting even then, and never start another request.
  async function attempt<T>(request: (signal: AbortSignal) => Promise<T>) {
    let cancel: () => void = () => {};
    const aborted = new Promise<never>((_, reject) => {
      cancel = () => reject(signal.reason ?? new Error(w.cancelled));
      signal.addEventListener('abort', cancel, { once: true });
    });
    try {
      return await Promise.race([aborted, Promise.resolve().then(() => {
        check();
        return request(signal);
      })]);
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  }
  async function read<T>(request: (signal: AbortSignal) => Promise<T>, valid: (x: T) => boolean) {
    check();
    if (active < 3) active++;
    else await new Promise<void>(resolve => waiting.push(resolve));
    try {
      for (let n = 0; n < 2; n++) {
        check();
        try {
          const value = await attempt(request);
          check();
          if (valid(value)) return value;
        } catch (error) {
          check();
          if (options.retry?.(error) === false) break;
        }
      }
      return null;
    } finally {
      const next = waiting[head];
      if (next) {
        head++;
        next();
        if (head === waiting.length) waiting.length = head = 0;
      } else active--;
    }
  }
  function progress(n: number, done = false) {
    check();
    count += n;
    options.progress?.(count, done ? count : null);
  }
  return { read, progress };
}

export async function pages<T extends { has_more: boolean; items: unknown[] }>(
  get: (cursor: number) => Promise<T | null>, cursorOf: (page: T) => number,
  take: (page: T) => number, part: 'log' | 'archive' | 'usage', missing: Missing[],
) {
  let cursor = 0;
  for (;;) {
    const page = await get(cursor);
    if (!page) {
      missing.push({ code: 'failed', part, after: cursor });
      return cursor !== 0;
    }
    const added = take(page);
    if (!page.has_more) return true;
    const next = cursorOf(page);
    if (next <= cursor || !added) {
      missing.push({ code: 'stalled', part, after: cursor });
      return true;
    }
    cursor = next;
  }
}
