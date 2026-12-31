// Still pictures of the page that is open in a browser, for the wall and for a browser without a screen. The live picture is the
// whole window with Chrome's own bars, and it gives the real screen the size of its frame; a still shows the page alone and
// changes nothing.
//
//   - The tabs are read right before each picture, and the picture is of the tab that was open then: name and picture belong
//     together. A picture of another page than the one named is never shown as if it were that page (`old`).
//   - Reading tabs and taking a picture count as use in the browser program, so stillDue (logic.ts) ends them where nobody works.
//   - The list of visited pages does not count as use (tried on hoody.com, 12-30). Its newest row says within seconds that
//     another page was opened, whoever opened it.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { alive, api, capture, defineRoute, download, isRecord, onAuthPurge, onBump } from '@core';
import { input, keepTabs, looking, noteUse, ours, routes } from './data';
import { doingOf, generationOf, keyOf, pageOf, stillDue, tabsOf, targetOf, validIndex, type Item } from './logic';

const ROOM = 4 * 1024 * 1024;
export const stillRoute = defineRoute({
  scope: 'kit', kit: 'browser', index: validIndex, secret: true, method: 'GET', framed: false, path: '/api/v1/browser/screenshot',
  query: ['start', 'instanceGeneration', 'tabId', 'format', 'quality', 'scale'], maxBytes: ROOM, codes: ['TAB_PROTECTED'],
  guard: ({ query }) => query.start === 'false' && generationOf(query.instanceGeneration),
});

/** `page`: the tab and site it shows (logic.ts pageOf). */
export interface Still { url: string; at: number; generation: string; bytes: number; page: string }
let stills: ReadonlyMap<string, Still> = new Map();
/** The last try, also one that was refused: a busy tab is not asked again at once. */
const tried = new Map<string, number>();
/** Browsers whose last try gave no picture. */
const failed = new Set<string>();
/** The newest page change known of a browser, and the one known at the last try. In memory only: it holds an address. */
const seen = new Map<string, string>();
const taken = new Map<string, string | undefined>();
/** When a browser is asked again whether its page changed. */
const askAt = new Map<string, number>();
const listeners = new Set<() => void>();
const publish = (next: ReadonlyMap<string, Still>) => { stills = next; for (const listener of listeners) listener(); };
/** Runs whose tab gives no picture since the person had it to themselves. It ends when that tab opens another page. */
const kept = new Set<string>();
const drop = () => {
  for (const still of stills.values()) URL.revokeObjectURL(still.url);
  for (const known of [kept, failed, tried, seen, taken, askAt]) known.clear();
  publish(new Map());
};
onBump(drop);
onAuthPurge(drop);
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** The last still of this run of the browser. `old`: it shows another page than the one open now, and a new one is on its way.
 *  Once that one failed there is none. */
export function useStill(row: Item): (Still & { old: boolean }) | undefined {
  const still = useSyncExternalStore(subscribe, () => stills).get(keyOf(row));
  if (!still || still.generation !== row.entry?.session?.generation) return undefined;
  const old = still.page !== pageOf(row.entry.tabs);
  return old && failed.has(keyOf(row)) ? undefined : { ...still, old };
}

/** No picture for now, because the person had this page to themselves. */
export function useKeptPrivate(row: Item): boolean {
  return useSyncExternalStore(subscribe, () => kept.has(row.entry?.session?.generation ?? ''));
}

/** Its page was opened again (data.ts openAgain): pictures may come back, the next one at once. */
export function openedAgain(row: Item) {
  kept.delete(row.entry?.session?.generation ?? '');
  tried.delete(keyOf(row));
  publish(new Map(stills));
}

async function shoot(row: Item) {
  const key = keyOf(row);
  const generation = row.entry?.session?.generation;
  if (!generation || looking.has(key)) return;
  // The state is not read meanwhile: our own request would show as somebody at work.
  looking.add(key);
  tried.set(key, Date.now());
  taken.set(key, seen.get(key));
  const ctx = capture(targetOf(row));
  try {
    const tabs = tabsOf(await api(routes.tabs, { ...input(row, generation), ctx }));
    if (!alive(ctx)) return;
    keepTabs(row, generation, tabs);
    const open = tabs.find(tab => tab.active);
    const { parts, bytes } = await download(stillRoute, { ctx, target: targetOf(row), index: row.index, maxBytes: ROOM,
      query: { start: false, instanceGeneration: generation, ...(open ? { tabId: open.id } : {}), format: 'webp', quality: 60, scale: 'css' } });
    if (!alive(ctx)) return;
    const last = stills.get(key);
    const next = new Map(stills);
    next.set(key, { url: URL.createObjectURL(new Blob(parts, { type: 'image/webp' })), at: Date.now(), generation, bytes, page: pageOf(tabs) });
    kept.delete(generation);
    failed.delete(key);
    publish(next);
    if (last) URL.revokeObjectURL(last.url);
  } catch (error) {
    if (!alive(ctx)) return;
    failed.add(key);
    const next = new Map(stills);
    if (error && typeof error === 'object' && 'code' in error && error.code === 'TAB_PROTECTED') {
      // The person had this page to themselves: the picture from before says nothing about it any more.
      kept.add(generation);
      const last = next.get(key);
      next.delete(key);
      if (last) URL.revokeObjectURL(last.url);
    }
    publish(next);
  } finally { ours.set(key, Date.now()); looking.delete(key); }
}

/** Asks which page was opened last. */
async function askPage(row: Item) {
  const key = keyOf(row);
  const ctx = capture(targetOf(row));
  try {
    const answer = await api(routes.history, { ...input(row), ctx, query: { start: false, limit: 1 } });
    const newest: unknown = isRecord(answer) && Array.isArray(answer.entries) ? answer.entries[0] : undefined;
    if (!alive(ctx) || !isRecord(newest)) return;
    const page = JSON.stringify([newest.id, newest.timestamp, newest.url]);
    const before = seen.get(key);
    seen.set(key, page);
    // The first answer is where it stood when the page began to ask.
    if (before === undefined) taken.set(key, page);
    else if (before !== page) noteUse(row);
  } catch {
    // An older program, or one that keeps no list: the pictures come at their usual pace.
    if (alive(ctx)) askAt.set(key, Date.now() + 30_000);
  }
}

/** The tiles on the screen now, by the id of their browser. */
const onScreen = new Set<string>();
/** For the tile's element: only what is on the screen gets new pictures. */
export function useOnScreen(id: string) {
  return useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const watch = new IntersectionObserver(rows => { if (rows.at(-1)?.isIntersecting) onScreen.add(id); else onScreen.delete(id); });
    watch.observe(node);
    return () => { watch.disconnect(); onScreen.delete(id); };
  }, [id]);
}

/** Nobody moved for this long: nobody looks. */
const AWAY = 10 * 60_000;
/** A browser is asked for its page this often; with more than six on the screen each one less often. */
const ASK_EVERY = 2000;
const MOVES = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart'] as const;

/** Two at a time. */
const two = async (rows: readonly Item[], work: (row: Item) => Promise<void>) => {
  const queue = rows.values();
  await Promise.all([0, 1].map(async () => { for (const row of queue) await work(row); }));
};

/** Whether this browser can be asked for a picture now. */
function ready({ id, available, entry }: Item): boolean {
  const session = entry?.session;
  return onScreen.has(id) && available && !!entry && !entry.busy && !entry.reading && !entry.hold && !entry.error
    && session?.state === 'running' && !session.attached && !session.handoff;
}

/** Keeps the pictures of these browsers fresh while the page is in sight and the person is there. `pointed`: the one the person looks at.
 *  True once they are paused, because nobody moved for ten minutes; then only a page that changed gets a new one. */
export function useStills(rows: readonly Item[], pointed: string | undefined): boolean {
  const now = useRef({ rows, pointed });
  now.current = { rows, pointed };
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    let running = false, asking = false;
    let moved = Date.now();
    const move = () => { moved = Date.now(); setPaused(false); };
    for (const name of MOVES) window.addEventListener(name, move, { capture: true, passive: true });
    const ask = async () => {
      if (asking || document.visibilityState !== 'visible') return;
      asking = true;
      const here = now.current.rows.filter(ready);
      const every = Date.now() - moved > AWAY ? 10_000 : ASK_EVERY * Math.max(1, Math.ceil(here.length / 6));
      await two(here.filter(row => Date.now() >= (askAt.get(keyOf(row)) ?? 0)), async row => {
        askAt.set(keyOf(row), Date.now() + every);
        await askPage(row);
      });
      asking = false;
    };
    const round = async () => {
      if (running || document.visibilityState !== 'visible') return;
      const away = Date.now() - moved > AWAY;
      if (away) setPaused(true);
      running = true;
      const isPointed = (row: Item) => row.id === now.current.pointed;
      const isChanged = (row: Item) => seen.get(keyOf(row)) !== taken.get(keyOf(row));
      const due = now.current.rows.filter(row => {
        if (!ready(row)) return false;
        const key = keyOf(row), still = stills.get(key), generation = row.entry?.session?.generation ?? '';
        const changed = isChanged(row);
        return (!away || changed) && stillDue({
          doing: doingOf(row), pointed: isPointed(row), changed, used: row.entry?.used, tried: tried.get(key), kept: kept.has(generation),
          // A picture that could not be taken is tried again only as for any browser: asking for ever would keep a forgotten one awake.
          wrong: !failed.has(key) && still?.generation === generation && still.page !== pageOf(row.entry?.tabs),
        }, Date.now());
      }).sort((a, b) => Number(isPointed(b)) - Number(isPointed(a)) || Number(isChanged(b)) - Number(isChanged(a)));
      // Looked at again before each one: the Hub may be hidden by now, or the person has the browser.
      await two(due, async row => {
        const at = now.current.rows.find(other => other.id === row.id);
        if (at && document.visibilityState === 'visible' && ready(at)) await shoot(at);
      });
      running = false;
    };
    const tick = () => { void ask(); void round(); };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      clearInterval(id);
      for (const name of MOVES) window.removeEventListener(name, move, { capture: true });
    };
  }, []);
  return paused;
}
