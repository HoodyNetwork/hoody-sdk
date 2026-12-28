// The v3 Hub's place in the URL across sign-in. The boot gate and the login/2FA pages forward only
// `hub` and a known `view` (the sign-in pages' names, HUB_VIEWS in shared.js: SIGNIN_VIEW), never the hash. So:
// - at boot, before the router reads the location, ?view= naming a page this load serves becomes
//   the v3 route (#/<page>) when no hash names one; any other view stays on the default route. Only
//   `view` is dropped (fixtures mode reads theme and fx* from the query);
// - at boot with no view and no hash, an account session with a website buy link or a payment return waiting (the
//   boot gate stashed it, possibly before a sign-in) opens Billing, which reads and consumes it;
//   the default route (Home) never reads it;
// - the whole route (tab, open window) waits in this browser's storage over a sign-in: see returnRouteOf;
// - leaving for sign-in carries hub=v3, preview=1 when set (so preview pages are served again) and the
//   current page as its sign-in view;
// - "this page again" (a reload after another tab changed the session) keeps the hash, and is a real
//   reload: a replace() to the same URL with a fragment is only a fragment navigation. When the other tab signed in
//   another account, only the page stays of the hash (otherAccount).
import { commerce } from '@core';
import { readPage } from '@core/session';
import type { LifecycleConfig } from '@core/shell';
import type { PageManifest } from '@kit/page';
import { segment, SIGNIN_VIEW, signInViewOf } from './pageLinks';
import { isResetLoad, readResetParam, RESET_KEY, RESET_VALUE } from './resetLoad';

const SIGN_IN = new Set(['/auth/login', '/auth/2fa']);

/** The v3 page id for a view name (a v3 id or its sign-in name), or null. */
function pageForView(view: string): string | null {
  if (Object.hasOwn(SIGNIN_VIEW, view)) return view;
  return Object.keys(SIGNIN_VIEW).find((id) => SIGNIN_VIEW[id] === view) ?? null;
}

const hashPath = (hash: string) => hash.replace(/^#/, '');

/**
 * A stashed buy link or payment return Billing should open for: an account session only (a token session never
 * buys), and only a stash Billing would still act on (commerce's own readers, which drop a stale or malformed one).
 */
export function billingStashFor(kind: string | undefined, stash: { readTopupReturn(): unknown; readIntent(): unknown }): boolean {
  if (kind !== 'account') return false;
  return stash.readTopupReturn() !== null || stash.readIntent() !== null;
}

/** billingStashFor for this page's stored session (shared.js); never in fixtures mode, false when it cannot read.
 *  The parameters are for tests; the boot passes none. */
export function billingStashWaiting(
  fixtures: boolean = __HUB_FIXTURES__,
  session: () => { kind?: string } | null = readPage,
  stash: { readTopupReturn(): unknown; readIntent(): unknown } = commerce,
): boolean {
  if (fixtures) return false;
  try {
    return billingStashFor(session()?.kind, stash);
  } catch {
    return false;
  }
}

// ---- the route a sign-in interrupted ----
// Only the page travels in the address (?view=); the route itself (tab, open window, filters) waits in sessionStorage,
// so names and paths in it never reach a server's log. hub-boot-gate.js writes it for a signed-out visitor who opened a
// link, hubLifecycle for an account whose session expired, and an email sign-up shares it with the tab its mail opens
// (shareHubReturn in shared.js, localStorage). It is read once and only ever becomes this page's own hash.
// A route names the account it belongs to: at an expiry the one shown, at the boot gate the one this tab showed last
// (TAB_ACCOUNT_KEY, noted at every boot). Only that account gets it. A tab that never showed one has nobody to name.
const RETURN_KEY = 'hub_return_v1';
const TAB_ACCOUNT_KEY = 'hub_tab_account_v1';
const RETURN_TTL_MS = 60 * 60 * 1000;
const RETURN_MAX = 1024;

/** The route in a stored record: fresh, of this account (or of nobody yet), on a page this load serves; else null. */
export function returnRouteOf(raw: string | null, pages: readonly PageManifest[], uid: string | null, now: number): string | null {
  if (!raw) return null;
  let r: { route?: unknown; at?: unknown; uid?: unknown } | null;
  try {
    r = JSON.parse(raw) as typeof r;
  } catch {
    return null;
  }
  if (!r || typeof r.route !== 'string' || typeof r.at !== 'number' || !(now - r.at >= 0) || now - r.at > RETURN_TTL_MS) return null;
  if (r.uid !== undefined && r.uid !== uid) return null;
  // One slash, then a page; no control character.
  if (r.route.length > RETURN_MAX || !/^\/[a-z]/.test(r.route) || /\p{Cc}/u.test(r.route)) return null;
  // A reset load was asked for once, by the link; the flag itself travels in the query (resetLoad.ts).
  const route = readResetParam(`/#${r.route}`).href.slice(2);
  return pages.some((p) => segment(p.path) === segment(route)) ? route : null;
}

/** When a stored record was written (`at`); 0 for none, or one that cannot be read. */
function writtenAt(raw: string | null): number {
  try {
    const at = (JSON.parse(raw ?? 'null') as { at?: unknown } | null)?.at;
    return typeof at === 'number' ? at : 0;
  } catch {
    return 0;
  }
}

/** Whether an email sign-up gave this record to the tab its mail opens (shareHubReturn in shared.js). */
function wasShared(raw: string): boolean {
  try {
    return (JSON.parse(raw) as { shared?: unknown } | null)?.shared === true;
  } catch {
    return false;
  }
}

/** Reads the waiting route, this tab's copy first, and removes both. A copy that was shared counts only while the shared
 *  one still waits: without it, the tab of the mail has opened the route already. */
function takeReturnRoute(pages: readonly PageManifest[]): { route: string; at: number } | null {
  let found: { route: string; at: number } | null = null;
  let used = false;
  try {
    used = window.localStorage.getItem(RETURN_KEY) === null;
  } catch {
    /* storage refused: this tab's copy alone decides */
  }
  for (const area of ['sessionStorage', 'localStorage'] as const) {
    try {
      const raw = window[area].getItem(RETURN_KEY);
      if (raw === null) continue;
      window[area].removeItem(RETURN_KEY);
      const route: string | null = found || (used && wasShared(raw)) ? null : returnRouteOf(raw, pages, readPage()?.uid ?? null, Date.now());
      if (route) found = { route, at: writtenAt(raw) };
    } catch {
      /* storage refused: the page's view alone decides */
    }
  }
  return found;
}

/** When the newest buy link or payment return was stored, in this tab or for all tabs; 0 for none. */
function billingStashAt(): number {
  let at = 0;
  for (const area of ['sessionStorage', 'localStorage'] as const) {
    try {
      for (const key of ['hub_buy_intent', 'hub_topup_return']) at = Math.max(at, writtenAt(window[area].getItem(key)));
    } catch {
      /* storage refused: nothing waits there */
    }
  }
  return at;
}

/** Keeps this page's route for the next sign-in of `uid` in this tab. */
function keepReturnRoute(uid: string): void {
  const route = hashPath(window.location.hash);
  try {
    if (/^\/[a-z]/.test(route) && route.length <= RETURN_MAX) window.sessionStorage.setItem(RETURN_KEY, JSON.stringify({ route, at: Date.now(), uid }));
    else window.sessionStorage.removeItem(RETURN_KEY);
  } catch {
    /* storage refused: the page's view alone travels */
  }
}

/** A page that showed an account goes away without the note: "Forget this browser" or "Remove all local data" took it
 *  out, but the tab's Back still holds this account's addresses. A note that fits nobody keeps them from the next one. */
function noteNobody(): void {
  try {
    if (window.sessionStorage.getItem(TAB_ACCOUNT_KEY) === null) window.sessionStorage.setItem(TAB_ACCOUNT_KEY, '-');
  } catch {
    /* storage refused: no route waits there either */
  }
}

/** Notes the account this tab shows, for the route its next sign-in may find (keepRoute in hub-boot-gate.js). */
function noteTabAccount(): void {
  try {
    const uid = readPage()?.uid;
    if (!uid) return;
    window.addEventListener('pagehide', noteNobody);
    window.sessionStorage.setItem(TAB_ACCOUNT_KEY, uid);
  } catch {
    /* storage refused: no route waits there either */
  }
}

/** Boot, before buildRouter: turn ?view= into the v3 route and drop it, or into the whole route that waited for this
 *  sign-in; with neither a view nor a hash, a waiting buy link or payment return opens Billing (when this load serves
 *  it), unless the waiting route is newer. */
export function adoptViewParam(pages: readonly PageManifest[], billingWaits: () => boolean = billingStashWaiting): void {
  // The boot gate is taking this page to sign-in, and a cached Hub can start before it is gone: the route it has just kept
  // is for the page after the sign-in.
  if (document.documentElement.classList.contains('hub-boot-away')) return;
  noteTabAccount();
  const url = new URL(window.location.href);
  const view = url.searchParams.get('view');
  const path = hashPath(url.hash);
  const atRoot = path === '' || path === '/';
  const billing = pages.find((p) => p.id === 'billing');
  let waiting = takeReturnRoute(pages);
  // The newest wish wins. Without a view, that is a buy link or a payment return stored after the route (a Hub link, an
  // email sign-up, "buy" on the website in another tab, then the mail): Billing opens below.
  if (waiting && atRoot && view === null && billing && billingStashAt() > waiting.at && billingWaits()) waiting = null;
  // A view that names another page is a newer wish than the waiting route.
  const viewId = view === null ? null : pageForView(view);
  if (waiting && atRoot && (viewId === null || segment(pages.find((p) => p.id === viewId)?.path ?? '') === segment(waiting.route))) {
    url.searchParams.delete('view');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}#${waiting.route}`);
    return;
  }
  if (view === null) {
    if (!atRoot || !billing || !billingWaits()) return;
    url.hash = `#${billing.path}`;
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    return;
  }
  url.searchParams.delete('view');
  const page = viewId ? pages.find((p) => p.id === viewId) : undefined;
  if (page && atRoot) url.hash = `#${page.path}`;
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}

/** A navigation away from the Hub: sign-in keeps hub=v3 and the current page's sign-in view. */
export function keepHubState(to: string): string {
  const url = new URL(to, window.location.origin);
  if (url.origin !== window.location.origin || !SIGN_IN.has(url.pathname)) return to;
  url.searchParams.set('hub', 'v3');
  if (new URLSearchParams(window.location.search).get('preview') === '1') url.searchParams.set('preview', '1');
  // A reset load (?hub-theme=default) survives the sign-in round trip. The address no longer carries the field
  // (main.tsx took it out), so the in-memory flag is read.
  if (isResetLoad()) url.searchParams.set(RESET_KEY, RESET_VALUE);
  const id = hashPath(window.location.hash).replace(/^\/+/, '').split(/[/?#]/)[0] ?? '';
  const view = signInViewOf(id);
  if (view && view !== 'home' && !url.searchParams.has('view')) url.searchParams.set('view', view);
  return url.pathname + url.search + url.hash;
}

/** Sign-in says why it is there when the session ended by itself (login.js reads this one value; the way on to the next
 *  page drops it). A shared access names its own reason already. */
function sayEnded(to: string): string {
  const url = new URL(to, window.location.origin);
  if (url.origin !== window.location.origin || !SIGN_IN.has(url.pathname) || url.searchParams.has('error')) return to;
  url.searchParams.set('error', 'session_ended');
  return url.pathname + url.search + url.hash;
}

/** This page again, hash included. */
export function herePath(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

/** core's lifecycle exits for this page (app/core-boot.ts configures them before the live boot). */
export const hubLifecycle: Pick<LifecycleConfig, 'navigate' | 'herePath' | 'otherAccount'> = {
  // What was open (a file, a Bot, a computer) belongs to the account that is gone; the page itself is the same for all.
  otherAccount: () => {
    const { pathname, search, hash } = window.location;
    const id = hashPath(hash).replace(/^\/+/, '').split(/[/?#]/)[0] ?? '';
    window.history.replaceState(null, '', pathname + search + (id ? `#/${id}` : ''));
  },
  navigate: (to, expired) => {
    if (to === herePath()) window.location.reload();
    else {
      if (expired) keepReturnRoute(expired);
      window.location.replace(keepHubState(expired ? sayEnded(to) : to));
    }
  },
  herePath,
};
