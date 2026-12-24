// Reset to the default Hub for this load.
// `?hub-theme=default`, in the query before `#` or in the hash route's own query (`#/home?hub-theme=default`), is read by
// app/main.tsx BEFORE any theme or custom preference is read (ahead of startPrefs). Either one sets the in-memory flag
// `resetLoad` for this load; only that field leaves the address (history.replaceState: the path, every other field as
// typed and the rest of the route stay); nothing is stored. keepHubState (hubUrl.ts) carries the flag to sign-in, and the
// first-paint script (public/auth/fouc.js) reads the same field so the first paint is the default look.
// The person picking another ready-made theme on the page ends the reset (endResetLoad): the page then draws their pick.
import { useSyncExternalStore } from 'react';

export const RESET_KEY = 'hub-theme';
export const RESET_VALUE = 'default';

let resetLoad = false;
const listeners = new Set<() => void>();

/** The field is `hub-theme=default`, its key and value read as the browser decodes them. */
function isResetField(x: string): boolean {
  const at = x.indexOf('=');
  if (at < 0) return false;
  const dec = (v: string) => {
    try {
      return decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {
      return v;
    }
  };
  return dec(x.slice(0, at)) === RESET_KEY && dec(x.slice(at + 1)) === RESET_VALUE;
}

/** `query` (no leading "?") without its reset fields, cut as text: every other field keeps its exact characters. */
function cut(query: string): { rest: string; had: boolean } {
  const fields = query.split('&');
  const kept = fields.filter((x) => !isResetField(x));
  return { rest: kept.join('&'), had: kept.length !== fields.length };
}

/** Reads the reset field from `href`; returns the address without it and whether it was there. Pure. */
export function readResetParam(href: string): { reset: boolean; href: string } {
  const hAt = href.indexOf('#');
  const before = hAt < 0 ? href : href.slice(0, hAt);
  let frag = hAt < 0 ? '' : href.slice(hAt);
  let reset = false;
  let out = before;
  const qAt = before.indexOf('?');
  if (qAt >= 0) {
    const c = cut(before.slice(qAt + 1));
    if (c.had) {
      reset = true;
      out = before.slice(0, qAt) + (c.rest ? `?${c.rest}` : '');
    }
  }
  // The route ends at its own anchor (`#/billing?view=plans#plans`): the anchor's text is never read, and it stays.
  const aAt = frag.indexOf('#', 1);
  const anchor = aAt < 0 ? '' : frag.slice(aAt);
  const route = aAt < 0 ? frag : frag.slice(0, aAt);
  const fq = route.indexOf('?');
  if (fq >= 0) {
    // A doubled "?" reads as one, as fouc.js and hub-boot-gate.js read it (URLSearchParams drops a leading one).
    const c = cut(route.slice(fq + 1).replace(/^\?/, ''));
    if (c.had) {
      reset = true;
      frag = route.slice(0, fq) + (c.rest ? `?${c.rest}` : '') + anchor;
    }
  }
  return { reset, href: out + frag };
}

/** app/main.tsx, before startPrefs: sets `resetLoad` from the address and takes the field out of it. Stores nothing. */
export function adoptResetParam(): boolean {
  if (typeof window === 'undefined') return false;
  const { reset, href } = readResetParam(window.location.href);
  if (!reset) return resetLoad;
  resetLoad = true;
  try {
    const url = new URL(href);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    /* the address keeps the field; the flag still holds for this load */
  }
  return true;
}

/** This load is a reset load: no theme, no made `ref`, no preview or page-only choice is drawn (not gated by quiet). */
export const isResetLoad = (): boolean => resetLoad;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
/** isResetLoad() for what is drawn: draws again when the reset ends. */
export const useResetLoad = (): boolean => useSyncExternalStore(subscribe, isResetLoad, () => false);

/** The person picked a theme other than Full on a reset load: from now on the page draws what they hold or pick. */
export function endResetLoad(): void {
  if (!resetLoad) return;
  resetLoad = false;
  for (const l of [...listeners]) l();
}

/** The address that reloads this page as a reset load (the field in the query before `#`, the route kept). */
export function resetHref(href: string = typeof window === 'undefined' ? '/' : window.location.href): string {
  const hAt = href.indexOf('#');
  const before = hAt < 0 ? href : href.slice(0, hAt);
  const frag = hAt < 0 ? '' : href.slice(hAt);
  const qAt = before.indexOf('?');
  const query = qAt < 0 ? '' : before.slice(qAt + 1);
  const kept = query === '' ? [] : query.split('&').filter((x) => !isResetField(x));
  const base = qAt < 0 ? before : before.slice(0, qAt);
  return `${base}?${[...kept, `${RESET_KEY}=${RESET_VALUE}`].join('&')}${frag}`;
}

/** Tests only. */
export const __resetLoadSeams = {
  set(v: boolean): void {
    resetLoad = v;
  },
};
