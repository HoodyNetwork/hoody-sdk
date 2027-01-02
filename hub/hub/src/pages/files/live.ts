// live.ts: the folder shown hears of changes other programs make in it, from the computer's watch program.
//
// Contract:
//   - One watcher for a folder shown, not for what lies in its folders, however many panes of this tab show it. It is made a
//     moment after the folder is opened and deleted when it is left. It also ends by itself (IDLE_MS) when nobody listens, so a
//     closed tab or a lost line leaves nothing behind for long.
//   - A watch program that does not know that option refuses it (400) and makes nothing. A folder that is gone is refused the
//     same way, so only a computer that refused REFUSED_MAX times and never made one is not asked again. One older still makes
//     a watcher that would stay for good, and its answer does not name the option: that watcher is deleted at once, and the
//     computer not asked again. Both until the page is loaded anew.
//   - Its events only say "read again" (`changed`): what is shown always comes from the folder's own read. That is also said once
//     when the stream opens, the first time and after a break, since what happened before is not known.
//   - It takes the last rank of the computer's live streams, so it gives way to every other. Without a slot, without a free place
//     in the watch program, or refused in any other way, nothing is said: the folder is still read when the page is seen again
//     (useFolderShown).
import { api, defineRoute, stream, streamBudget, streamComputer, type Target } from '@core';

const kit = { scope: 'kit', kit: 'watch', index: 1 } as const;
export const watchRoute = defineRoute({
  method: 'POST', path: '/api/v1/watch/watchers', ...kit,
  body: ['paths', 'recursive', 'ignore_dirs', 'coalesce_ms', 'history_size', 'idle_timeout_ms'], timeoutMs: 15_000,
});
export const unwatchRoute = defineRoute({ method: 'DELETE', path: '/api/v1/watch/watchers/:id', ...kit, timeoutMs: 15_000 });
export const watchStreamRoute = defineRoute({
  method: 'GET', path: '/api/v1/watch/watchers/:id/events/sse', ...kit, stream: { id: 65_536, noId: 65_536 }, maxBytes: 64 << 20,
});

/** How long the watcher stays when nobody listens. */
const IDLE_MS = 60_000;
/** A folder only passed through gets no watcher. */
const SETTLED_MS = 800;
/** Changes that come together are one read. */
const TOGETHER_MS = 500;
/** The wait after a break, longer each time. */
const BACK_MS = [2_000, 5_000, 15_000, 30_000] as const;
/** A stream that lived this long was a good one: the next wait is a short one again. */
const STEADY_MS = 30_000;
/** The watch program sends a comment every 10 s. A line silent for this long is dead, and ends. */
const SILENT_MS = 30_000;
/** Answers that say "not now" and not "no". */
const PASSING: ReadonlySet<unknown> = new Set([408, 429, 500, 502, 503, 504]);

/** Refusals (400) after which a watch program counts as one that does not know the option. */
const REFUSED_MAX = 3;

/** Computers whose watch program does not know the option, until the page is loaded anew. */
const old = new Set<string>();
/** How often a computer's watch program refused (400); -1 from its first good watcher on. */
const refused = new Map<string, number>();
/** The folders watched in this tab, each with who wants to hear. */
const watched = new Map<string, { hear: Set<() => void>; stop: () => void }>();
/** Tests only. */
export function forgetOldWatchers(): void { old.clear(); refused.clear(); }

/** The watcher made, and whether it ends by itself. */
const madeOf = (raw: unknown): { id: string; ends: boolean } | null => {
  const { id, config } = (raw ?? {}) as { id?: unknown; config?: { idle_timeout_ms?: unknown } | null };
  return typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) ? { id, ends: typeof config?.idle_timeout_ms === 'number' } : null;
};

function open(target: Target, path: string, changed: () => void): () => void {
  const computer = target.container.id;
  let soon: ReturnType<typeof setTimeout> | undefined;
  const say = () => { soon ??= setTimeout(() => { soon = undefined; changed(); }, TOGETHER_MS); };
  const unmake = (id: string) => api(unwatchRoute as never, { target, params: { id } } as never).catch(() => { /* gone, or the computer is */ });
  const seat = streamBudget().watch({
    computer: streamComputer(target), key: `files|${target.container.server_name ?? ''}|${path}`, kind: 'folder', level: 'stream',
    open(g) {
      const stop = new AbortController();
      let tries = 0, here: string | null = null;
      let steady: ReturnType<typeof setTimeout> | undefined;
      const leave = () => { if (here !== null) void unmake(here); here = null; };
      const back = () => {
        clearTimeout(steady);
        leave();
        g.live(false);
        next = setTimeout(() => void start(), BACK_MS[Math.min(tries++, BACK_MS.length - 1)]);
      };
      const start = async () => {
        if (old.has(computer)) { g.ended(); return; }
        let made: ReturnType<typeof madeOf>;
        try {
          made = madeOf(await api(watchRoute as never, {
            target, body: { paths: [path], recursive: false, ignore_dirs: [], coalesce_ms: 200, history_size: 32, idle_timeout_ms: IDLE_MS },
          } as never));
        } catch (e) {
          if (stop.signal.aborted) return;
          const { status } = e as { status?: unknown };
          const times = refused.get(computer) ?? 0;
          // Below 0: it made one before, so it knows the option.
          if (status === 400 && times >= 0) { refused.set(computer, times + 1); if (times + 1 >= REFUSED_MAX) old.add(computer); }
          if (typeof status === 'number' && status >= 400 && !PASSING.has(status)) g.ended(); else back();
          return;
        }
        if (made) { if (made.ends) refused.set(computer, -1); else old.add(computer); }
        if (made && (!made.ends || stop.signal.aborted)) void unmake(made.id);
        if (stop.signal.aborted) return;
        if (!made?.ends) { g.ended(); return; }
        here = made.id;
        const { refused: no } = stream(watchStreamRoute, {
          target, params: { id: made.id }, signal: stop.signal, idleMs: SILENT_MS,
          onEvent: (name) => { if (name !== 'end') say(); },
          onState: (s) => {
            if (stop.signal.aborted) return;
            if (s.state === 'open') { steady = setTimeout(() => { tries = 0; }, STEADY_MS); g.live(true); }
            if (s.state === 'open' || s.state === 'gap') say();
            else if (s.state === 'closed') { if (s.reason === 'denied') { clearTimeout(steady); leave(); g.ended(); } else back(); }
          },
        });
        // Not sent at all: no state is told for it.
        if (no) { leave(); g.ended(); }
      };
      let next = setTimeout(() => void start(), SETTLED_MS);
      return { close() { clearTimeout(next); clearTimeout(steady); stop.abort(); leave(); } };
    },
  });
  return () => { clearTimeout(soon); seat.release(); };
}

/** Calls `changed` after a change in this folder, until the answer is called. */
export function watchFolder(target: Target, path: string, changed: () => void): () => void {
  // With the server: a computer that moved is asked where it is now.
  const key = `${streamComputer(target)}|${target.container.server_name ?? ''}|${path}`;
  let w = watched.get(key);
  if (!w) {
    const hear = new Set<() => void>();
    w = { hear, stop: open(target, path, () => { for (const h of [...hear]) h(); }) };
    watched.set(key, w);
  }
  const mine = w, say = () => changed();
  mine.hear.add(say);
  return () => {
    if (!mine.hear.delete(say) || mine.hear.size > 0) return;
    watched.delete(key);
    mine.stop();
  };
}
