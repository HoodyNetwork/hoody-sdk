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
// - With __HUB_DESIGNER__ the value can be one of the person's own themes, and the vault's list can hold it
//   (myThemes.ts withKept). An own theme is drawn once its document was read; until then what is drawn stays.
import { useSyncExternalStore } from 'react';
import { hubThemes } from '@core/hubThemes';
import { onReadyTheme, ownIdOf, seenReadyThemeRev, themeWordOf, type ReadyThemeEvent, type ThemeWord } from '@core/hubReadyTheme';
import { onTeardown } from '@core/shell';
import type { ThemeOn } from '@core/themeApply';
import { buildSimple } from '@kit/theme/v3/documents';
import { CURRENT } from '@kit/theme/v3/catalogue';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { followKept, ownTheme, withKept } from './myThemes';
import { useResetLoad } from './resetLoad';
import { shellThemeOf, type ShellTheme } from './shellTheme';

/** What the API said last; `latest` is it with the vault's word where that counts. */
let api: ReadyThemeEvent | null = null;
let latest: ReadyThemeEvent | null = null;
let drawn: ReadyThemeEvent | null = null;
let drawnOwn: ShellTheme | null = null;
let pageOnly: ThemeWord | null = null;
let pageOwn: ShellTheme | null = null;
let off: (() => void) | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of [...listeners]) l();
};

const readyOf = (e: ReadyThemeEvent | null): ThemeWord | null => (e?.read.kind === 'value' ? (themeWordOf(e.read) ?? e.read.ready) : null);
/** The person's own theme behind a word: null for any other word, or when it cannot be drawn (Full then). */
function ownOf(word: ThemeWord | null): ShellTheme | null | 'reading' {
  const id = __HUB_DESIGNER__ ? ownIdOf(word) : null;
  if (id === null) return null;
  const t = ownTheme(id);
  return t.s === 'ready' ? t.theme : t.s === 'reading' ? 'reading' : null;
}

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
  const own = ownOf(readyOf(latest));
  if (latest === drawn && own === drawnOwn) return stopWaiting();
  if (own === 'reading' || (!force && !isQuiet())) return;
  stopWaiting();
  const e = latest;
  if (e && e.read.kind === 'value') {
    const seen = seenReadyThemeRev(e.account);
    if (seen !== null && e.read.rev < seen) return; // a newer rev was seen since; its own value is (or was) queued
  }
  drawn = e;
  drawnOwn = own;
  tell();
}
function queue() {
  const same = readyOf(latest) === readyOf(drawn) && ownOf(readyOf(latest)) === drawnOwn;
  if (same || isQuiet()) return applyLatest(true);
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
    const take = () => {
      latest = __HUB_DESIGNER__ ? withKept(api, hubThemes()) : api;
      readPageOwn();
      tell(); // useRecordedReadyTheme readers (the reset's Keep row) see it now; what is drawn waits for quiet
      queue();
    };
    const offValue = onReadyTheme((e) => {
      api = e;
      take();
    });
    const offKept = __HUB_DESIGNER__ ? followKept(take) : null;
    const offTeardown = onTeardown((reason) => {
      pageOnly = null;
      pageOwn = null;
      if (reason !== 'switch') {
        api = null;
        latest = null;
        drawn = null;
        drawnOwn = null;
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
      offKept?.();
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
    api = null;
    latest = null;
    drawn = null;
    drawnOwn = null;
    pageOnly = null;
    pageOwn = null;
    pointerDown = false;
  };
}

/** The latest recorded projection, whatever this load draws (tests, the reset's Keep, the switch's "from"). */
export const recordedReadyTheme = (): ReadyThemeEvent | null => latest;

/** The page-only choice (memory only; themeSwitch.ts). */
export const pageOnlyReadyTheme = (): ThemeWord | null => pageOnly;
export function setPageOnlyReadyTheme(v: ThemeWord | null): void {
  if (pageOnly === v) return;
  pageOnly = v;
  readPageOwn();
  tell();
}
/** While a page-only own theme is read, the one drawn before it stays. */
function readPageOwn(): void {
  const own = ownOf(pageOnly);
  if (own !== 'reading') pageOwn = own;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The theme that is on, for the pages (core/themeApply.ts useThemeOn). */
let on: ThemeOn = { word: null, why: null };
export function themeOn(): ThemeOn {
  const word = pageOnly ?? readyOf(latest);
  const id = __HUB_DESIGNER__ ? ownIdOf(word) : null;
  const t = id === null ? null : ownTheme(id);
  const why = t?.s === 'no' ? t.why : null;
  return on.word === word && on.why === why ? on : (on = Object.freeze({ word, why }));
}
export { subscribe as onThemeOn };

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
export function usePageOnlyReadyTheme(): ThemeWord | null {
  return useSyncExternalStore(subscribe, () => pageOnly, () => null);
}

/** What this page draws: the page-only choice, else the account's value; null on a reset load or with neither. */
export function useDrawnReadyTheme(): ThemeWord | null {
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
  // Simple is a layout: the Style stays the person's own, whatever look the document names.
  return (simple = shellThemeOf({ ...r.value, look: 'account' }, false));
}

/** What the drawn theme gives the shell: SIMPLE's theme for "simple", an own theme's; null for Full, none or a reset load. */
export function useReadyShellTheme(): ShellTheme | null {
  const word = useDrawnReadyTheme();
  const own = useSyncExternalStore(subscribe, () => (pageOnly === null ? drawnOwn : pageOwn), () => null);
  if (word === 'simple') return simpleOrFull();
  return ownIdOf(word) === null ? null : own;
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
