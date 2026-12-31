// Page views, loaded on a visit or ahead of it. Each page is its own chunk; so that the first switch to a
// page does not wait for the network with a skeleton in place of the page, a left-nav link loads its page's view
// when the pointer rests on it, it takes focus or a press starts. Idle loading fetches files without evaluating the view. Nothing renders until the visit.
// The one exception are the windows and parts of the page that is open (kit/lazyPanel.ahead.ts): their code also runs ahead.
//
// pageView() is the one load of a page's view: app/router renders the view from it (React `use`), and waits on
// pageReady() before it draws the next page, so the page shown stays until the next one can draw at once. The promise carries
// React's thenable fields (status, value, reason), so a view already loaded renders in the same pass, never a fallback.
import type { ComponentType, FulfilledReactPromise, PendingReactPromise, RejectedReactPromise } from 'react';
import { hostEnv } from '@core/host-env';
import { isFramed } from '@core/session';
import { phoneNow } from '@kit/ask.web';
import { hearParts, nextPart, partsWait, resetPartsForTests } from '@kit/lazyPanel.ahead';
import type { PageManifest } from '@kit/page';
import { alreadyLinked, readPageChunks } from '@app/pageChunks';
import { pageOfHash } from '@app/pageOfHash';
import { chunkLoadFailed } from './staleChunk';

type Load = PageManifest['load'];
type V = ComponentType;
export type ViewPromise = Promise<V> & (PendingReactPromise<V> | FulfilledReactPromise<V> | RejectedReactPromise<V>);
type Tracked = Promise<V> & { status: ViewPromise['status']; value?: V; reason?: unknown };

/**
 * The framed lock on pages: a page whose manifest says `sensitive: true` (secret, payment, key or 2FA UI) is refused in
 * a framed Hub (isFramed, the same check api() refuses framed requests by). Its view is never loaded there: no visit,
 * hover, idle load or render evaluates its chunk, so nothing of it runs; app/pageRouter.tsx draws the refusal instead.
 */
export function framedRefused(page: { readonly sensitive?: boolean }): boolean {
  return page.sensitive === true && isFramed();
}

// Keyed by the load function, so two manifests with one id (tests) never share a view.
const views = new WeakMap<Load, ViewPromise>();
// The loads a render has read: a failure stays (the page shows its error, as React.lazy kept it). A failure no render
// read (a load ahead of a visit) is forgotten, so the visit loads again.
const read = new WeakSet<Load>();

function start(load: Load): ViewPromise {
  const had = views.get(load);
  if (had) return had;
  const p = load().then((m) => m.default) as Tracked;
  p.status = 'pending';
  p.then(
    (value) => {
      p.status = 'fulfilled';
      p.value = value;
    },
    (reason: unknown) => {
      p.status = 'rejected';
      p.reason = reason;
      // A view a render needs that cannot load: "Hub was updated" after a deploy, else a neutral notice.
      if (read.has(load)) void chunkLoadFailed(reason);
      else if (views.get(load) === p) views.delete(load);
    },
  );
  views.set(load, p as ViewPromise);
  return p as ViewPromise;
}

/** The page's view, for a render: loads it once and keeps the outcome, a failure included. */
export function pageView(page: Pick<PageManifest, 'load'>): ViewPromise {
  read.add(page.load);
  return start(page.load);
}

/** A view that could not load is asked for again at its next render; one that stands or still loads stays. */
export function forgetFailedView(page: Pick<PageManifest, 'load'>): void {
  if (views.get(page.load)?.status === 'rejected') views.delete(page.load);
}

type Ready = Promise<void> & (PendingReactPromise<void> | FulfilledReactPromise<void>);
const readies = new WeakMap<ViewPromise, Ready>();

/**
 * When the page's view has loaded or failed, for a render to wait on (React `use`): it never rejects, so a failure does
 * not escape here and the page draws and shows its error from pageView inside its own boundary. One promise per view,
 * settled already when the view is, so a render always calls `use` on it, waiting or not.
 */
export function pageReady(page: Pick<PageManifest, 'load'>): Ready {
  const v = pageView(page);
  const had = readies.get(v);
  if (had) return had;
  const r = v.then(
    () => undefined,
    () => undefined,
  ) as Promise<void> & { status: Ready['status']; value?: void };
  if (v.status === 'pending') {
    r.status = 'pending';
    r.then(() => {
      r.status = 'fulfilled';
    });
  } else {
    r.status = 'fulfilled';
  }
  readies.set(v, r as Ready);
  return r as Ready;
}

/** Load a page's view ahead of a visit; a failure no render has read is forgotten, so the visit tries again. */
export function preloadPage(page: Pick<PageManifest, 'load'> & { readonly sensitive?: boolean; readonly id?: string }): void {
  if (framedRefused(page)) return;
  // The terminal calls this too: it has no document, so no file map to read.
  if (page.id === 'home' && hostEnv().browserPage === true && !isFramed()) {
    const map = readPageChunks();
    if (map) for (const n of map.pages.home ?? []) fetchAhead(map.base + map.files[n]!);
  }
  start(page.load).catch(() => undefined);
}

/** The view a load ahead brings (preloadPage), without a render having read it; undefined when it cannot load. */
export function loadedView(page: Pick<PageManifest, 'load'>): Promise<ComponentType | undefined> {
  return start(page.load).then((v) => v, () => undefined);
}

interface IdleDeadline {
  timeRemaining: () => number;
}
export interface IdleScheduler {
  request: (run: (d: IdleDeadline) => void) => number;
  cancel: (id: number) => void;
}

export function browserIdle(): IdleScheduler | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { requestIdleCallback?: (cb: (d: IdleDeadline) => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (w.requestIdleCallback && w.cancelIdleCallback) {
    const ric = w.requestIdleCallback.bind(w);
    const cic = w.cancelIdleCallback.bind(w);
    return { request: (run) => ric(run, { timeout: 4000 }), cancel: cic };
  }
  // No idle callback (Safari): a later timer, so the page the person opened draws first.
  return { request: (run) => window.setTimeout(() => run({ timeRemaining: () => 50 }), 1500), cancel: (id) => window.clearTimeout(id) };
}

/** Whether the person asked to save data, or the connection is very slow: then only intent loads a page, and the shell
 *  draws no picture behind it (regions.tsx MainRegion). */
export function saveData(): boolean {
  const c = typeof navigator !== 'undefined' ? (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection : undefined;
  return !!c && (c.saveData === true || c.effectiveType === 'slow-2g' || c.effectiveType === '2g');
}

const mobileData = (): boolean => (navigator as Navigator & { connection?: { type?: string } }).connection?.type === 'cellular';

/** On a phone (the width that draws the tab bar, BottomNav.module.css) or on mobile data: the pages of the bar's links,
 *  the only ones loaded ahead there. Null elsewhere: every page of the menu. The width is asked, not whether the bar shows:
 *  open Ask hides it. */
function barPages(pages: readonly PageManifest[]): readonly PageManifest[] | null {
  if (!mobileData() && !phoneNow()) return null;
  const links = [...document.querySelectorAll('[data-hub-tabbar] a[href]')];
  return links.flatMap((a) => pageOfHash(pages, a.getAttribute('href')!) ?? []);
}

function canWarm() {
  return !saveData() && !isFramed() && document.visibilityState !== 'hidden';
}

const BUSY_PAUSE_MS = 1000;
/** How long the page has been quiet, and the person has pressed nothing, before files are fetched ahead. */
const QUIET_MS = 2000;
/** The same for the windows of the page that is open. */
const PART_QUIET_MS = 400;

/** Wait for a visible idle period after the foreground reads finish. A busy page is asked again after a pause, not at
 *  every idle moment: a read that hangs or an address without a page can keep it busy for good. */
function whenIdle(idle: IdleScheduler, busy: () => boolean, run: () => void, pauseMs = BUSY_PAUSE_MS) {
  let id: number | null = null;
  let pause: number | undefined;
  let stopped = false;
  const next = () => {
    if (stopped || saveData() || isFramed()) return;
    if (document.visibilityState === 'hidden') {
      document.addEventListener('visibilitychange', next, { once: true });
      return;
    }
    id = idle.request((d) => {
      id = null;
      if (stopped) return;
      if (!canWarm() || d.timeRemaining() <= 8) next();
      else if (busy()) pause = window.setTimeout(next, pauseMs);
      else run();
    });
  };
  next();
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', next);
    window.clearTimeout(pause);
    if (id !== null) idle.cancel(id);
  };
}

const IDLE_FILES = 3;

// A reload supplies a new file map. Until then, remember failures across locks and sign-outs.
let failures = 0;
let stopped = false;
let partsLost = false;
let controller = new AbortController();
const asked = new Set<string>();
const pending = new Set<string>();

export function resetAheadForTests() {
  failures = 0;
  stopped = false;
  partsLost = false;
  resetPartsForTests();
  asked.clear();
  pending.clear();
  controller = new AbortController();
}

// Resource errors from links reach the boot rescue, even for pages nobody has opened.
function fetchAhead(href: string) {
  const { signal } = controller;
  if (signal.aborted || asked.has(href) || alreadyLinked(document, href)) return;
  asked.add(href);
  pending.add(href);
  return readFile(href, signal);
}

async function readFile(href: string, signal: AbortSignal) {
  let missing = false;
  let ok = false;
  try {
    const r = await fetch(href, { credentials: 'same-origin', priority: 'low', signal });
    missing = r.status === 404;
    if (r.ok) {
      await r.arrayBuffer();
      ok = true;
    }
  } catch {
    // Network and body errors count alike. A cancelled read can resume on unlock.
  }
  if (signal.aborted) return;
  pending.delete(href);
  failures = ok ? 0 : failures + 1;
  if (missing || failures >= 3) {
    stopped = true;
    controller.abort();
  }
}

export function preloadOnIdle(
  pages: readonly PageManifest[],
  idle: IdleScheduler | null = browserIdle(),
  warmDock?: () => void,
  current: () => string | undefined = () => undefined,
  busy: () => boolean = () => false,
): () => void {
  if (!stopped && controller.signal.aborted) controller = new AbortController();
  let session = controller;
  const drop = () => {
    session.abort();
    for (const href of pending) asked.delete(href);
    pending.clear();
  };
  let partsEnd = false;
  const stop = () => {
    partsEnd = true; // a window still on its way brings no other after it
    cancel?.();
    cancelPart?.();
    deafen?.();
    drop();
    document.removeEventListener('pointerdown', pressed, true);
    document.removeEventListener('keydown', pressed, true);
  };
  let quietFrom = 0;
  // What the person asks for goes first: files still on their way are given up, and asked for again once it is quiet.
  const pressed = () => {
    quietFrom = Date.now() + QUIET_MS;
    if (stopped || session.signal.aborted || pending.size === 0) return;
    drop();
    session = controller = new AbortController();
    section = undefined;
    cursor = 0;
  };
  const loud = () => {
    if (busy()) quietFrom = Date.now() + QUIET_MS;
    return Date.now() < quietFrom;
  };
  let cancel: (() => void) | undefined;
  let cancelPart: (() => void) | undefined;
  let deafen: (() => void) | undefined;
  if (!idle || saveData() || isFramed()) return stop;
  const map = readPageChunks();
  const all = pages.filter((p) => p.nav && map?.pages[p.id]).sort((a, b) => a.nav!.order - b.nav!.order);
  const visited = new Set<string>();
  let running = 0;
  let section: PageManifest | undefined;
  let cursor = 0;

  function neighbour() {
    const id = current();
    const menu = barPages(all) ?? all;
    // Home first: it is where most ways lead back to.
    const home = menu.find((p) => p.id === 'home' && p.id !== id && !visited.has(p.id));
    if (home) return home;
    const open = menu.findIndex((p) => p.id === id);
    for (let distance = 1; distance <= menu.length; distance++) {
      for (const page of [menu[open + distance], menu[open - distance]]) {
        if (page && !visited.has(page.id)) return page;
      }
    }
  }

  function schedule() {
    if (!cancel && (warmDock || section || neighbour())) cancel = whenIdle(idle!, loud, run);
  }

  function run() {
    cancel = undefined;
    if (warmDock) {
      warmDock();
      warmDock = undefined;
      schedule();
      return;
    }
    if (!map || session.signal.aborted) return;
    section ??= neighbour();
    if (!section) return;
    const list = map.pages[section.id]!;
    while (running < IDLE_FILES && cursor < list.length && section.id !== current()) {
      if (!canWarm() || loud()) return schedule();
      const href = map.base + map.files[list[cursor++]!]!;
      const file = fetchAhead(href);
      if (!file) continue;
      running++;
      void file.then(() => {
        running--;
        if (!cancel && !session.signal.aborted) run();
      });
    }
    if (running === 0) {
      visited.add(section.id);
      section = undefined;
      cursor = 0;
      schedule();
    }
  }

  // The windows of the page that is open come before the files of other pages, and wait only for its first reads and for a
  // moment without a press: most first presses on a page come within its first seconds. One at a time, since each one's code runs.
  function scheduleParts() {
    if (!cancelPart && !partsLost && !partsEnd && partsWait()) cancelPart = whenIdle(idle!, () => busy() || Date.now() < quietFrom - QUIET_MS + PART_QUIET_MS, runPart, PART_QUIET_MS);
  }
  function runPart() {
    const go = () => { cancelPart = undefined; scheduleParts(); };
    // On mobile data a window comes with its own open. Asked at each part: the connection may change while the Hub is open, and the
    // next page that names its windows asks again.
    if (mobileData()) {
      cancelPart = undefined;
      return;
    }
    // A style file that fails is lost until the page is loaded anew (kit/lazyPanel.tsx styleLost): without a connection nothing is
    // tried until there is one again.
    if (navigator.onLine === false) {
      window.addEventListener('online', go, { once: true });
      cancelPart = () => window.removeEventListener('online', go);
      return;
    }
    const part = nextPart();
    if (part) void part().then(go, () => { partsLost = true; });
    else cancelPart = undefined;
  }

  document.addEventListener('pointerdown', pressed, true);
  document.addEventListener('keydown', pressed, true);
  deafen = hearParts(scheduleParts);
  scheduleParts();
  schedule();
  return stop;
}
