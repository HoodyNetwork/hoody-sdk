// The onReadyTheme consumer. core/lifecycle.ts projects the account's ready-made theme from both boot paths' /auth/me
// answer (and a token session's theme-only re-read); themeSwitch.ts projects its own PUT and GET answers the same way.
// This records the latest projection, draws it at a quiet moment, and turns what is drawn into the shell's theme
// (useReadyShellTheme: SIMPLE's shell, frame, nav and page layout for "simple"; null for Full, so the shell draws FULL as always).
// - Quiet apply: a value that changes what is drawn waits while a pointer is down, an overlay, menu, dialog or panel is
//   open (the lock screen counts: nothing redraws behind it), or text focus is in the nav or the top bar (the regions a
//   ready-made theme moves); a route change counts as
//   quiet. At apply the value is checked again: the account it came for must still be the recorded one and its rev not
//   below the account's seen rev, else it is dropped (the newer value is queued in its place anyway).
// - A page-only choice (a session that cannot write, or the person's "on this page only"), in memory, outranks the
//   account's value; themeSwitch.ts sets and clears it.
// - A reset load (?hub-theme=default, resetLoad.ts) outranks both for this load: the hooks answer null then, while the
//   value is still recorded (a Keep choice switches the account to Full for real). Picking Simple ends the reset.
// - An account ending (any teardown but a realm switch) forgets the value at once, quiet or not.
// - Nothing here calls a preference setter: the theme never writes the person's own settings.
import { useSyncExternalStore } from 'react';
import { onReadyTheme, seenReadyThemeRev, type ReadyTheme, type ReadyThemeEvent } from '@core/hubReadyTheme';
import { onTeardown } from '@core/shell';
import { buildSimple } from '@kit/theme/v3/documents';
import { CURRENT } from '@kit/theme/v3/catalogue';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { useResetLoad } from './resetLoad';
import { shellThemeOf, type ShellTheme } from './shellTheme';

let latest: ReadyThemeEvent | null = null;
let drawn: ReadyThemeEvent | null = null;
let pageOnly: ReadyTheme | null = null;
let off: (() => void) | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of [...listeners]) l();
};

const readyOf = (e: ReadyThemeEvent | null): ReadyTheme | null => (e?.read.kind === 'value' ? e.read.ready : null);

// ---- quiet ----
let pointerDown = false;
const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, [contenteditable]:not([contenteditable=false])';
const OPEN_OVERLAY = '[data-hub-overlay], [role=menu], [role=dialog], [role=alertdialog], [role=listbox]';
// The nav regions and the shell's top bar (the only header directly in the shell's grid).
const MOVED_REGIONS = '[data-hub-sidebar], [data-hub-tabbar], [data-hub-shell] > header';

// Open = in the document, not under [hidden], and drawn when there is layout (an element kept mounted while closed
// has no box); without layout (tests) being there is enough.
// Not open: a toast (keygate.ts's rule: an alertdialog inside the toast region; an error toast stays until it is closed)
// and a form drawn inside the page (an inline Drawer, such as Email's reply): the page keeps both over a redraw.
function open(el: Element, doc: Document): boolean {
  if (el.closest('[hidden]') || el.matches('[data-drawer-inline]')) return false;
  if (el.getAttribute('role') === 'alertdialog' && el.closest('[role=region]')) return false;
  return !(doc.documentElement.clientWidth > 0) || el.getClientRects().length > 0;
}

/** Whether the page is quiet enough to redraw its frame (no pointer down, nothing open, no typing in a moved region). */
export function isQuiet(doc: Document | null = typeof document === 'undefined' ? null : document): boolean {
  if (!doc) return true;
  if (pointerDown) return false;
  for (const el of doc.querySelectorAll(OPEN_OVERLAY)) if (open(el, doc)) return false;
  const a = doc.activeElement;
  return !(a instanceof HTMLElement && a.matches(TEXT_FIELD) && a.closest(MOVED_REGIONS));
}

// While a value waits: the events that end a busy moment, and the page's changes (an overlay closing, `hidden` set).
let unwatch: (() => void) | null = null;
function stopWaiting() {
  unwatch?.();
  unwatch = null;
}
/** Draws the latest value if it is still the account's (the re-check at apply); `force` for a route change. */
function applyLatest(force = false) {
  if (latest === drawn) return stopWaiting();
  if (!force && !isQuiet()) return;
  stopWaiting();
  const e = latest;
  if (e && e.read.kind === 'value') {
    const seen = seenReadyThemeRev(e.account);
    if (seen !== null && e.read.rev < seen) return; // a newer rev was seen since; its own value is (or was) queued
  }
  drawn = e;
  tell();
}
function queue() {
  if (readyOf(latest) === readyOf(drawn) || isQuiet()) return applyLatest(true);
  if (unwatch !== null || typeof document === 'undefined') return;
  // A check after the event's own handlers ran (a menu closes on the click that picked in it).
  const check = () => {
    queueMicrotask(() => applyLatest());
  };
  const evs = ['pointerup', 'pointercancel', 'focusout', 'focusin', 'keyup', 'click'] as const;
  for (const ev of evs) document.addEventListener(ev, check, true);
  const seen = typeof MutationObserver === 'undefined' ? null : new MutationObserver(check);
  seen?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-hub-overlay', 'role'] });
  unwatch = () => {
    for (const ev of evs) document.removeEventListener(ev, check, true);
    seen?.disconnect();
  };
}
/** A route change counts as quiet: the shell calls this when its path changes. */
export function routeChanged(): void {
  if (latest !== drawn) applyLatest(true);
}

const onDown = () => {
  pointerDown = true;
};
const onUp = () => {
  pointerDown = false;
};

/** Starts recording (app/main.tsx, before the boot that projects the first value). Once; returns the stop. */
export function recordReadyThemes(): () => void {
  if (!off) {
    const offValue = onReadyTheme((e) => {
      latest = e;
      tell(); // useRecordedReadyTheme readers (the reset's Keep row) see it now; what is drawn waits for quiet
      queue();
    });
    const offTeardown = onTeardown((reason) => {
      pageOnly = null;
      if (reason !== 'switch') {
        latest = null;
        drawn = null;
        stopWaiting();
      }
      tell();
    });
    const hasDoc = typeof document !== 'undefined';
    if (hasDoc) {
      document.addEventListener('pointerdown', onDown, true);
      document.addEventListener('pointerup', onUp, true);
      document.addEventListener('pointercancel', onUp, true);
    }
    off = () => {
      offValue();
      offTeardown();
      if (hasDoc) {
        document.removeEventListener('pointerdown', onDown, true);
        document.removeEventListener('pointerup', onUp, true);
        document.removeEventListener('pointercancel', onUp, true);
      }
    };
  }
  return () => {
    off?.();
    off = null;
    stopWaiting();
    latest = null;
    drawn = null;
    pageOnly = null;
    pointerDown = false;
  };
}

/** The latest recorded projection, whatever this load draws (tests, the reset's Keep, the switch's "from"). */
export const recordedReadyTheme = (): ReadyThemeEvent | null => latest;

/** The page-only choice (memory only; themeSwitch.ts). */
export const pageOnlyReadyTheme = (): ReadyTheme | null => pageOnly;
export function setPageOnlyReadyTheme(v: ReadyTheme | null): void {
  if (pageOnly === v) return;
  pageOnly = v;
  tell();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The account's ready-made theme as drawn on this load: null before any projection and on a reset load. */
export function useReadyTheme(): ReadyThemeEvent | null {
  const e = useSyncExternalStore(subscribe, () => drawn, () => null);
  return useResetLoad() ? null : e;
}

/** The account's latest recorded value, whatever this load draws: a reset load's hooks answer null, yet the account
 *  still holds its theme, and the account menu's "Default Hub for this visit · Keep it" row is about that value. */
export function useRecordedReadyTheme(): ReadyThemeEvent | null {
  return useSyncExternalStore(subscribe, () => latest, () => null);
}

/** The page-only choice (null: none). */
export function usePageOnlyReadyTheme(): ReadyTheme | null {
  return useSyncExternalStore(subscribe, () => pageOnly, () => null);
}

/** What this page draws: the page-only choice, else the account's value; null on a reset load or with neither. */
export function useDrawnReadyTheme(): ReadyTheme | null {
  const e = useReadyTheme();
  const p = usePageOnlyReadyTheme();
  return useResetLoad() ? null : (p ?? readyOf(e));
}

let simple: ShellTheme | null = null;
/** SIMPLE, through the same reader every theme goes through, as the shell draws it. */
export function simpleShellTheme(): ShellTheme {
  if (simple) return simple;
  const r = readReadyMade(canonicalText(buildSimple(CURRENT)));
  if (!r.ok) throw new Error(`SIMPLE refused by the v3 reader: ${r.code} at ${r.path}`);
  return (simple = shellThemeOf(r.value, false));
}

/** What the drawn ready-made theme gives the shell: SIMPLE's theme for "simple"; null for Full, none or a reset load. */
export function useReadyShellTheme(): ShellTheme | null {
  return useDrawnReadyTheme() === 'simple' ? simpleOrFull() : null;
}
// The shell asks for the theme above its own boundaries (AppShell), so a Simple that cannot be read draws Full here.
let refused = false;
function simpleOrFull(): ShellTheme | null {
  if (refused) return null;
  try {
    return simpleShellTheme();
  } catch {
    refused = true; // asked once: every later render would refuse it again
    return null;
  }
}
